-- =============================================================================
-- Task #9 — Pilot auth (PIN login for guard + manager)
--
-- Lands in 3 batches to keep the system working between steps:
--   Batch 1 (this file so far): schema (app_sessions) + seed (taymour).
--   Batch 2: RPCs (app_login, app_logout, app_current_session, app_extend).
--   Batch 3: RLS policies (anon read-only, guard insert-events-only,
--            manager full CRUD).
--
-- Running Batch 1 by itself is safe: nothing changes for gate or dashboard
-- apps. Taymour exists but can't yet log in (no RPC).
-- =============================================================================

-- -----------------------------------------------------------------------------
-- app_sessions — one row per active login (guard or manager)
--
-- Design notes:
--   * `token` is the opaque identifier the client sends in the
--     x-app-session-token HTTP header on every request. PostgREST forwards
--     the header to Postgres; RLS policies look the token up here to decide
--     what the request is allowed to do.
--   * `app_role` is 'guard' or 'manager' — decoupled from people.role_code
--     so RLS rules stay short and we can later map many role_codes
--     ('PRD-2-MGR', 'HR-2-MGR' etc.) to the same 'manager' app_role.
--   * `expires_at` is a hard wall. A session past expires_at is dead even
--     if the client keeps sending the token.
--   * `last_seen_at` lets Batch 2's app_extend() do rolling expiry.
-- -----------------------------------------------------------------------------

create table if not exists app_sessions (
  token        text primary key,                                     -- long random string from gen_random_uuid()::text
  person_id    uuid not null references people(id) on delete cascade,
  app_role     text not null check (app_role in ('guard', 'manager')),
  expires_at   timestamptz not null,
  created_at   timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);

comment on table app_sessions is
  'Pilot auth sessions. One row per active login. Token lives in the x-app-session-token header and is looked up here by every RLS policy. Replaces guard_sessions once task #9 lands in full.';

create index if not exists app_sessions_person_idx  on app_sessions(person_id);
create index if not exists app_sessions_expires_idx on app_sessions(expires_at);


-- -----------------------------------------------------------------------------
-- Seed: taymour as the pilot's manager.
--
-- Two steps:
--   1. Insert the person row (pin_hash left NULL).
--   2. Call set_person_pin() to bcrypt-hash '12345' into pin_hash.
--
-- set_person_pin() already exists in init.sql (SECURITY DEFINER, bcrypt).
-- Running this file more than once is safe: the insert is upsert-style via
-- on conflict, and set_person_pin() just re-hashes idempotently.
-- -----------------------------------------------------------------------------

insert into people (code, name_ar, kind, role_code)
values ('MGR-PILOT-01', 'تيمور', 'manager', 'GM-1-GM')
on conflict (code) do update
  set name_ar   = excluded.name_ar,
      kind      = excluded.kind,
      role_code = excluded.role_code;

select set_person_pin('MGR-PILOT-01', '12345');


-- =============================================================================
-- Batch 2 — Auth RPCs
--
-- Four SECURITY DEFINER functions. They run with the migration-owner's
-- privileges, so anon callers can touch app_sessions through them even
-- though anon has no direct INSERT/UPDATE/DELETE on that table.
--
-- Session token transport: the client puts the token in the HTTP header
-- `x-app-session-token`. PostgREST forwards every header into Postgres via
-- the GUC `request.headers` (JSON object). We read it inside the functions.
--
-- After Batch 2 lands the gate + dashboard still behave identically; only
-- new behavior is that `select app_login('12345')` returns a session token.
-- =============================================================================

-- Session durations, kept as named constants via a tiny helper so Batch 3
-- (RLS) and future admin tools stay consistent. Not a table — just functions
-- so we can tune without a migration.
create or replace function app_session_ttl(role text)
returns interval
language sql immutable as $$
  select case when role = 'manager' then interval '8 hours'
              when role = 'guard'   then interval '12 hours'
              else                       interval '1 hour'
         end;
$$;


-- -----------------------------------------------------------------------------
-- Internal helper: read the session token the client sent in headers.
-- Returns null if no header present or unparseable.
-- -----------------------------------------------------------------------------
create or replace function app_request_token()
returns text
language plpgsql stable as $$
declare
  hdrs jsonb;
begin
  begin
    hdrs := current_setting('request.headers', true)::jsonb;
  exception when others then
    return null;
  end;
  if hdrs is null then return null; end if;
  return nullif(hdrs ->> 'x-app-session-token', '');
end $$;


-- -----------------------------------------------------------------------------
-- app_login(pin) — exchange a PIN for a session token.
--
-- Matches the PIN against every people.pin_hash using bcrypt compare, picks
-- an app_role from people.kind, generates a token, inserts into app_sessions,
-- returns everything the client needs.
--
-- Errors returned (always jsonb {ok:false, error:'...'}, never raised):
--   pin_invalid  — no matching hash
--   not_allowed  — person exists but their kind is neither guard nor manager
-- -----------------------------------------------------------------------------
create or replace function app_login(pin text)
returns jsonb
language plpgsql security definer as $$
declare
  p people%rowtype;
  v_role text;
  v_token text;
  v_expires timestamptz;
begin
  -- bcrypt match: crypt(pin, pin_hash) re-hashes pin with the same salt the
  -- stored hash uses, yielding the stored hash iff the pin is correct.
  -- deleted_at filter: soft-deleted people can't log in even with a valid PIN.
  select * into p from people
   where pin_hash is not null
     and deleted_at is null
     and pin_hash = crypt(pin, pin_hash)
   limit 1;

  if p.id is null then
    return jsonb_build_object('ok', false, 'error', 'pin_invalid');
  end if;

  v_role := case p.kind
              when 'guard'   then 'guard'
              when 'manager' then 'manager'
              else null
            end;

  if v_role is null then
    return jsonb_build_object('ok', false, 'error', 'not_allowed');
  end if;

  v_token   := gen_random_uuid()::text;
  v_expires := now() + app_session_ttl(v_role);

  insert into app_sessions (token, person_id, app_role, expires_at)
  values (v_token, p.id, v_role, v_expires);

  return jsonb_build_object(
    'ok',         true,
    'token',      v_token,
    'app_role',   v_role,
    'person_id',  p.id,
    'name_ar',    p.name_ar,
    'expires_at', v_expires
  );
end $$;


-- -----------------------------------------------------------------------------
-- app_current_session() — look up the session referenced by the request's
-- x-app-session-token header. Returns {ok:false} silently on any failure
-- (no header, unknown token, expired). Never raises.
--
-- Also used by Batch 3's RLS policies to decide what the current caller
-- is allowed to do.
-- -----------------------------------------------------------------------------
create or replace function app_current_session()
returns jsonb
language plpgsql stable security definer as $$
declare
  v_token text;
  s app_sessions%rowtype;
  v_name text;
begin
  v_token := app_request_token();
  if v_token is null then
    return jsonb_build_object('ok', false);
  end if;

  select * into s from app_sessions
   where token = v_token
     and expires_at > now()
   limit 1;

  if s.token is null then
    return jsonb_build_object('ok', false);
  end if;

  select name_ar into v_name from people where id = s.person_id;

  return jsonb_build_object(
    'ok',         true,
    'person_id',  s.person_id,
    'app_role',   s.app_role,
    'name_ar',    v_name,
    'expires_at', s.expires_at
  );
end $$;


-- -----------------------------------------------------------------------------
-- app_logout() — delete the current session row. Idempotent.
-- -----------------------------------------------------------------------------
create or replace function app_logout()
returns jsonb
language plpgsql security definer as $$
declare
  v_token text;
begin
  v_token := app_request_token();
  if v_token is not null then
    delete from app_sessions where token = v_token;
  end if;
  return jsonb_build_object('ok', true);
end $$;


-- -----------------------------------------------------------------------------
-- app_extend() — rolling expiry. Bumps expires_at and last_seen_at if the
-- session is still alive. Returns the new expires_at, or {ok:false} if
-- the session is dead/missing.
--
-- Called on every user action from the client so active users never get
-- kicked out mid-flow.
-- -----------------------------------------------------------------------------
create or replace function app_extend()
returns jsonb
language plpgsql security definer as $$
declare
  v_token text;
  s app_sessions%rowtype;
  v_new_expires timestamptz;
begin
  v_token := app_request_token();
  if v_token is null then
    return jsonb_build_object('ok', false);
  end if;

  select * into s from app_sessions
   where token = v_token
     and expires_at > now()
   limit 1;

  if s.token is null then
    return jsonb_build_object('ok', false);
  end if;

  v_new_expires := now() + app_session_ttl(s.app_role);

  update app_sessions
     set expires_at   = v_new_expires,
         last_seen_at = now()
   where token = v_token;

  return jsonb_build_object('ok', true, 'expires_at', v_new_expires);
end $$;


-- -----------------------------------------------------------------------------
-- Grants. anon needs app_login + app_current_session (pre-login lookups).
-- Both roles need logout + extend. app_session_ttl + app_request_token are
-- internal helpers, no grants needed (SECURITY DEFINER callers invoke them).
-- -----------------------------------------------------------------------------
grant execute on function app_login(text)        to anon, authenticated;
grant execute on function app_current_session()  to anon, authenticated;
grant execute on function app_logout()           to anon, authenticated;
grant execute on function app_extend()           to anon, authenticated;


-- =============================================================================
-- Batch 3 — RLS policies
--
-- Replaces the permissive "anyone with the URL can write" posture with
-- session-gated writes:
--   * anon (no token)                  → read views + reference tables (as before), no writes.
--   * guard session                    → INSERT events + upsert visitor/vehicle/agency books.
--   * manager session                  → full CRUD everywhere.
--
-- Mechanism: every write policy calls app_current_role(), which looks up
-- the session token in the x-app-session-token header against app_sessions.
-- Returns 'guard' | 'manager' | null. Supabase connects to Postgres as the
-- anon role regardless of whether the user is "logged in" in our app sense;
-- RLS does the real gating via the header.
-- =============================================================================

create or replace function app_current_role()
returns text
language plpgsql stable security definer as $$
declare
  v_token text;
  v_role text;
begin
  v_token := app_request_token();
  if v_token is null then return null; end if;

  select app_role into v_role
    from app_sessions
   where token = v_token
     and expires_at > now()
   limit 1;

  return v_role;
end $$;

grant execute on function app_current_role() to anon, authenticated;


-- -----------------------------------------------------------------------------
-- Tighten existing permissive write policies. Each was `with check (true)`;
-- now gated on app_current_role().
-- -----------------------------------------------------------------------------

drop policy if exists events_insert on events;
create policy events_insert on events for insert to anon, authenticated
  with check (app_current_role() in ('guard', 'manager'));

drop policy if exists agency_workers_write on agency_workers;
create policy agency_workers_write on agency_workers for all to anon, authenticated
  using (app_current_role() in ('guard', 'manager'))
  with check (app_current_role() in ('guard', 'manager'));

drop policy if exists vbook_write on visitor_book;
create policy vbook_write on visitor_book for all to anon, authenticated
  using (app_current_role() in ('guard', 'manager'))
  with check (app_current_role() in ('guard', 'manager'));

drop policy if exists vhbook_write on vehicle_book;
create policy vhbook_write on vehicle_book for all to anon, authenticated
  using (app_current_role() in ('guard', 'manager'))
  with check (app_current_role() in ('guard', 'manager'));


-- -----------------------------------------------------------------------------
-- Manager-only writes. One policy per target action per table.
-- events already has events_insert (which allows manager too); add UPDATE + DELETE here.
-- -----------------------------------------------------------------------------

drop policy if exists events_manager_update on events;
create policy events_manager_update on events for update to anon, authenticated
  using (app_current_role() = 'manager')
  with check (app_current_role() = 'manager');

drop policy if exists events_manager_delete on events;
create policy events_manager_delete on events for delete to anon, authenticated
  using (app_current_role() = 'manager');

drop policy if exists people_manager_write on people;
create policy people_manager_write on people for all to anon, authenticated
  using (app_current_role() = 'manager')
  with check (app_current_role() = 'manager');

drop policy if exists buses_manager_write on buses;
create policy buses_manager_write on buses for all to anon, authenticated
  using (app_current_role() = 'manager')
  with check (app_current_role() = 'manager');

drop policy if exists bus_riders_manager_write on bus_riders;
create policy bus_riders_manager_write on bus_riders for all to anon, authenticated
  using (app_current_role() = 'manager')
  with check (app_current_role() = 'manager');

drop policy if exists departments_manager_write on departments;
create policy departments_manager_write on departments for all to anon, authenticated
  using (app_current_role() = 'manager')
  with check (app_current_role() = 'manager');

drop policy if exists places_manager_write on places;
create policy places_manager_write on places for all to anon, authenticated
  using (app_current_role() = 'manager')
  with check (app_current_role() = 'manager');

drop policy if exists roles_manager_write on roles;
create policy roles_manager_write on roles for all to anon, authenticated
  using (app_current_role() = 'manager')
  with check (app_current_role() = 'manager');

drop policy if exists event_codes_manager_write on event_codes;
create policy event_codes_manager_write on event_codes for all to anon, authenticated
  using (app_current_role() = 'manager')
  with check (app_current_role() = 'manager');

drop policy if exists people_departments_manager_write on people_departments;
create policy people_departments_manager_write on people_departments for all to anon, authenticated
  using (app_current_role() = 'manager')
  with check (app_current_role() = 'manager');

drop policy if exists people_places_manager_write on people_places;
create policy people_places_manager_write on people_places for all to anon, authenticated
  using (app_current_role() = 'manager')
  with check (app_current_role() = 'manager');

drop policy if exists agency_requirements_manager_write on agency_requirements;
create policy agency_requirements_manager_write on agency_requirements for all to anon, authenticated
  using (app_current_role() = 'manager')
  with check (app_current_role() = 'manager');
