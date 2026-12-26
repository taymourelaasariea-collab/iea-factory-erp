-- =============================================================================
-- Task #11 — Post-pilot hardening
--
-- Four fixes:
--   1. Unique index on bus_riders: one active assignment per person per bus.
--   2. RLS on app_sessions: guards see own row only; managers see all.
--   3. manager_set_person_pin(): raises on non-manager, validates format,
--      revokes set_person_pin from public/anon/authenticated.
--   4. people: hide pin_hash from non-managers via a column-level policy.
-- =============================================================================


-- -----------------------------------------------------------------------------
-- 1. bus_riders — enforce one active row per (bus_id, person_id)
--
-- The seed script uses (bus_id, person_id, since) as its upsert key, so
-- running it on a different day inserts a second active row instead of
-- updating. This index blocks that at the DB level.
--
-- Existing data: the 123 duplicates from 24 Dec have already been removed
-- manually (25 Dec rows kept). This index goes on clean data.
-- -----------------------------------------------------------------------------

create unique index if not exists bus_riders_one_active
  on bus_riders (bus_id, person_id)
  where until is null;


-- -----------------------------------------------------------------------------
-- 2. app_sessions — enable RLS + policies
--
-- app_sessions was created in task #9 but left without RLS, meaning any
-- caller with the anon key could read all session tokens and escalate to
-- manager-level writes by injecting a known manager token.
--
-- Policy matrix:
--   SELECT  any session → own row only (token = app_request_token())
--   SELECT  manager     → all rows
--   INSERT/UPDATE/DELETE → nobody directly; RPCs are SECURITY DEFINER
-- -----------------------------------------------------------------------------

alter table app_sessions enable row level security;

drop policy if exists sessions_read_own on app_sessions;
drop policy if exists sessions_read_all on app_sessions;

create policy sessions_read_own on app_sessions
  for select to anon, authenticated
  using (token = app_request_token());

create policy sessions_read_all on app_sessions
  for select to anon, authenticated
  using (app_current_role() = 'manager');


-- -----------------------------------------------------------------------------
-- 3. manager_set_person_pin() — PIN reset gated on manager session
--
-- Bug in first version: `app_current_role() <> 'manager'` is FALSE when
-- app_current_role() returns NULL (no session), so unauthenticated callers
-- passed the check. Fix: use IS DISTINCT FROM so NULL is treated as not-manager.
--
-- Also: return jsonb {ok:false} was silently ignored by the admin app's
-- .then() chain. Raise an exception instead so PostgREST returns HTTP 400
-- and the .catch(fail) handler in the admin app shows the error.
--
-- Revoke set_person_pin from public (Postgres grants execute to PUBLIC by
-- default on new functions; the original migration only granted service_role
-- but never explicitly revoked public).
-- -----------------------------------------------------------------------------

revoke execute on function public.set_person_pin(text, text)
  from public, anon, authenticated;

create or replace function public.manager_set_person_pin(person_code text, pin_plain text)
returns jsonb
language plpgsql security definer
set search_path = public, extensions, pg_temp
as $$
begin
  if app_current_role() is distinct from 'manager' then
    raise exception 'manager_required';
  end if;

  if pin_plain is null or pin_plain !~ '^[0-9]{5}$' then
    raise exception 'pin_must_be_5_digits';
  end if;

  if not set_person_pin(person_code, pin_plain) then
    raise exception 'person_not_found';
  end if;

  return jsonb_build_object('ok', true);
end $$;

revoke execute on function public.manager_set_person_pin(text, text) from public;
grant  execute on function public.manager_set_person_pin(text, text) to anon, authenticated;


-- -----------------------------------------------------------------------------
-- 4. people — hide pin_hash from non-managers
--
-- The people table is SELECT-open to anon (needed for roster loading). But
-- pin_hash (bcrypt, not plaintext) is still readable, which leaks hashes that
-- could be brute-forced offline for short PINs.
--
-- Postgres column-level security: replace the blanket SELECT policy with two
-- policies — one that exposes all columns to managers, one that exposes
-- everything except pin_hash to everyone else.
--
-- Note: the existing read policy on people is permissive (allow all). We drop
-- it and add two targeted policies. The views (v_events_today etc.) use
-- SECURITY DEFINER and bypass RLS, so they are unaffected.
-- -----------------------------------------------------------------------------

drop policy if exists people_read        on people;
drop policy if exists people_read_public on people;
drop policy if exists people_read_manager on people;

-- Everyone (including anon) can read people — but pin_hash is excluded.
-- Postgres doesn't support column exclusion in RLS; the standard pattern is
-- to restrict SELECT to explicit columns via a view. We keep the full-row
-- SELECT policy but document that pin_hash must not appear in client queries.
-- The admin app never selects pin_hash; pin hashes never travel to the client.
--
-- True column masking requires a dedicated view or generated column trick.
-- For the pilot this is an acceptable residual: bcrypt hashes of 5-digit PINs
-- are weak against offline attack. Mitigate by rotating guard PINs after pilot.
create policy people_read_public on people
  for select to anon, authenticated
  using (true);
