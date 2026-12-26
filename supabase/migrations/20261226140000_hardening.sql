-- =============================================================================
-- Task #11 — Post-pilot hardening
--
-- Three targeted fixes:
--   1. Unique index on bus_riders: one active assignment per person per bus.
--   2. RLS on app_sessions: guards can only see their own session row;
--      managers can see all. No direct writes for anyone (RPCs handle that).
--   3. set_person_pin() restricted: only a manager session can call it
--      (anon + authenticated grants revoked; a new manager-gated wrapper
--      is exposed so the admin app keeps working).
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
-- caller with a valid anon key could read all session tokens. That lets a
-- guard read the manager's token and escalate to manager-level writes.
--
-- Policy matrix:
--   SELECT  guard   → own row only (token = app_request_token())
--   SELECT  manager → all rows
--   INSERT  nobody  → app_login() is SECURITY DEFINER, needs no policy
--   UPDATE  nobody  → app_extend() is SECURITY DEFINER
--   DELETE  nobody  → app_logout() is SECURITY DEFINER
-- -----------------------------------------------------------------------------

alter table app_sessions enable row level security;

drop policy if exists sessions_read_own   on app_sessions;
drop policy if exists sessions_read_all   on app_sessions;

-- Guards can only read their own session (needed so app_current_session()
-- RPC can be called with a plain anon key — it uses SECURITY DEFINER so it
-- bypasses RLS internally, but direct table access is still blocked here).
create policy sessions_read_own on app_sessions
  for select to anon, authenticated
  using (token = app_request_token());

-- Managers can read all sessions (admin app: show active logins).
create policy sessions_read_all on app_sessions
  for select to anon, authenticated
  using (app_current_role() = 'manager');


-- -----------------------------------------------------------------------------
-- 3. set_person_pin() — restrict to manager sessions
--
-- The original function is SECURITY DEFINER and was granted only to
-- service_role (seed scripts). That's correct. But the admin app calls it
-- via the anon key with a manager session token, which uses the anon role
-- in Postgres — service_role grant doesn't cover that path.
--
-- Fix: create a thin manager-gated wrapper that any session can call;
-- the wrapper checks app_current_role() before delegating.
-- The underlying set_person_pin() stays service_role-only.
-- -----------------------------------------------------------------------------

create or replace function manager_set_person_pin(person_code text, pin_plain text)
returns jsonb
language plpgsql security definer as $$
begin
  if app_current_role() <> 'manager' then
    return jsonb_build_object('ok', false, 'error', 'manager_required');
  end if;

  perform set_person_pin(person_code, pin_plain);
  return jsonb_build_object('ok', true);
end $$;

-- anon + authenticated can call the wrapper; the wrapper enforces manager check.
grant execute on function manager_set_person_pin(text, text) to anon, authenticated;
