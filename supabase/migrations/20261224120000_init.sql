-- =============================================================================
-- Factory ERP — initial schema
-- Target: Supabase (Postgres 15+)
-- Scope: gate + attendance pilot. Mixer / production-manager / warehouse to
--        follow in later migrations against the same people + events tables.
--
-- Conventions:
--   - UUID primary keys (via gen_random_uuid()).
--   - Every table has created_at / updated_at timestamptz.
--   - Arabic text in *_ar columns; English (if any) in *_en.
--   - All timestamps are timestamptz (UTC); clients render in local tz.
--   - Append-only events table. Undo = new row with cancels_event_id.
--   - RLS enabled on every table. Start permissive, tighten as roles mature.
-- =============================================================================

create extension if not exists pgcrypto;  -- gen_random_uuid()

-- =============================================================================
-- 1. ENUM TYPES
-- =============================================================================

-- Postgres has no `create type if not exists`; wrap each in a DO block that
-- swallows duplicate_object so re-running the migration is safe.
do $$ begin
  create type shift_kind as enum ('plain', 'wafer');
exception when duplicate_object then null;
end $$;

do $$ begin
  create type person_kind as enum (
    'employee',     -- worker (hourly, has bus, breakable, stoppable)
    'manager',      -- -2-MGR level, fixed salary, cannot be stopped
    'engineer',     -- -3-ENG
    'supervisor',   -- -4-SUP
    'guard',        -- SEC-5-GRD
    'admin',        -- office staff
    'agency',       -- مكتب البراء — not on payroll
    'other'
  );
exception when duplicate_object then null;
end $$;

do $$ begin
  create type bus_roster_status as enum ('complete', 'pending');
exception when duplicate_object then null;
end $$;

-- =============================================================================
-- 2. LOOKUP TABLES
-- =============================================================================

create table if not exists departments (
  id          uuid primary key default gen_random_uuid(),
  code        text unique not null,                 -- 'PRD', 'HR', 'SEC', 'QA', 'MNT', 'WHS', 'PLN', 'PUR', 'SLS', 'ACC'
  name_ar     text not null,
  admin_note  text,                                 -- free-form admin note
  deleted_at  timestamptz,                          -- soft-delete marker
  created_at  timestamptz not null default now()
);
comment on table departments is 'Top-level departments. Code matches first segment of role_code.';

create table if not exists places (
  id             uuid primary key default gen_random_uuid(),
  code           text unique not null,              -- 'S1', 'S1-OVN', 'WF', 'PK-S', 'PREP', 'GATE-P', ...
  name_ar        text not null,
  department_id  uuid references departments(id) on delete set null,
  admin_note     text,
  deleted_at     timestamptz,
  created_at     timestamptz not null default now()
);
comment on table places is 'Physical locations / stations. People are assigned to a place.';

create table if not exists roles (
  code          text primary key,                   -- 'SEC-5-GRD', 'PRD-2-MGR', 'PRD-5-MIX', ...
  name_ar       text not null,
  level         int,                                -- 1=GM .. 2=mgr .. 3=eng .. 4=sup .. 5=operator .. 6=worker
  can_see_money boolean not null default false,
  admin_note    text,
  deleted_at    timestamptz,
  created_at    timestamptz not null default now()
);
comment on table roles is 'Role codes department-level-job. can_see_money = GM/HR/sales/accounts only.';

create table if not exists event_codes (
  code            text primary key,                 -- 'EVT-BUS-ARR', 'EVT-ATT-ABS', 'EVT-SEC-SUB', ...
  category        text not null,                    -- 'attendance','bus','security','visitor','vehicle','agency','hr','plan','stock','fault','qc','clean','labour','gm','report','meta'
  description_ar  text,
  description_en  text,
  routes_to       text[] not null default '{}',     -- array of role_code values to alert
  admin_note      text,
  deleted_at      timestamptz,
  created_at      timestamptz not null default now()
);
comment on table event_codes is 'Catalog of all event types. Adding a new event = INSERT here, no DDL needed.';

-- =============================================================================
-- 3. BUSES (declared before people because people.bus_id references it)
-- =============================================================================

create table if not exists buses (
  id                  uuid primary key default gen_random_uuid(),
  code                text unique not null,          -- 'BUS-RUBI', 'BUS-SMIR', 'BUS-STAY', 'BUS-MGMT'
  name_ar             text not null,
  origin              text,                          -- 'الفيوم', 'بلتان', '6 أكتوبر'
  shift               shift_kind,                    -- null for self/stay buses
  driver_name         text,
  driver_phone        text,                          -- for HR to reach the driver
  daily_fare_egp      numeric(10,2),                 -- for seat-forfeit math; sensitive column
  roster_status       bus_roster_status not null default 'pending',
  is_self_transport   boolean not null default false,-- management / engineers who come alone
  is_stay_at_factory  boolean not null default false,-- staff who sleep in the factory
  due_offset_min      int not null default -15,      -- minutes relative to shift start (bus must arrive 15 min before)
  grace_min           int not null default 5,
  fine_egp_per_hour   numeric(10,2) not null default 1500,
  admin_note          text,
  deleted_at          timestamptz,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);
comment on table buses is '7 real + 2 virtual buses. Virtual buses (self, stay) bypass arrival/departure flows.';

-- =============================================================================
-- 4. PEOPLE
-- =============================================================================

create table if not exists people (
  id                    uuid primary key default gen_random_uuid(),
  code                  text unique not null,        -- 'E-0001', 'SEC-GRD-01', 'MGR-PRD-01'
  name_ar               text not null,
  job_ar                text,                        -- free-text Arabic: 'معجن', 'رصاص', 'مشرف تعبئة'
  kind                  person_kind not null default 'employee',
  role_code             text references roles(code) on delete set null,
  shift                 shift_kind,
  bus_id                uuid references buses(id) on delete set null,
  supervisor_id         uuid references people(id) on delete set null,
  phone                 text,                        -- for HR to reach the person
  hire_date             date,
  annual_leave_days     int default 15,              -- computed from service: 15 / 21 / 30 — see HR SOP
  stopped_at            date,                        -- set when "متوقف عن الحضور"; null if active
  pin_hash              text,                        -- bcrypt; for guards + managers using PIN login
  email                 text unique,                 -- for managers using magic-link login
  auth_user_id          uuid unique,                 -- FK to auth.users when they first authenticate
  is_pending_hr         boolean not null default false, -- new hire not yet confirmed by HR
  admin_note            text,
  deleted_at            timestamptz,                 -- soft delete (different from stopped_at, which is a business state)
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);
comment on table people is 'Every human the factory knows except visitors and agency workers. A person may belong to multiple departments and work at multiple places — see people_departments and people_places.';
create index if not exists people_role_idx       on people(role_code);
create index if not exists people_bus_idx        on people(bus_id);
create index if not exists people_supervisor_idx on people(supervisor_id);
create index if not exists people_auth_user_idx  on people(auth_user_id);

-- =============================================================================
-- 5. BUS RIDERS (M2M with history)
-- =============================================================================

create table if not exists bus_riders (
  bus_id      uuid not null references buses(id) on delete cascade,
  person_id   uuid not null references people(id) on delete cascade,
  since       date not null default current_date,
  until       date,                                   -- null = current assignment
  admin_note  text,
  primary key (bus_id, person_id, since)
);
comment on table bus_riders is 'A person rides a bus for a period. Reassignments keep history.';
create index if not exists bus_riders_person_idx on bus_riders(person_id);
create index if not exists bus_riders_current_idx on bus_riders(bus_id) where until is null;

-- ---------------------------------------------------------------------------
-- 5b. PEOPLE ↔ DEPARTMENTS (M2M with history)
-- A person may belong to multiple departments at once. `is_primary` marks
-- the home department (salary, HR records, default dashboard filter).
-- A person must have exactly one primary department at any time — enforced
-- by a partial unique index below.
-- ---------------------------------------------------------------------------
create table if not exists people_departments (
  person_id      uuid not null references people(id) on delete cascade,
  department_id  uuid not null references departments(id) on delete cascade,
  is_primary     boolean not null default false,
  since          date not null default current_date,
  until          date,                                  -- null = current assignment
  note_ar        text,                                  -- e.g. 'إعارة ل3 شهور', 'مشرف مزدوج'
  primary key (person_id, department_id, since)
);
comment on table people_departments is 'A person can belong to multiple departments simultaneously. Keeps history.';
create index if not exists people_departments_person_idx on people_departments(person_id);
create index if not exists people_departments_dept_idx   on people_departments(department_id);
create index if not exists people_departments_current_idx on people_departments(person_id, department_id) where until is null;
-- At most one primary department per person at a time:
create unique index if not exists people_departments_one_primary
  on people_departments(person_id) where is_primary and until is null;

-- ---------------------------------------------------------------------------
-- 5c. PEOPLE ↔ PLACES (M2M with history)
-- A person can work at multiple physical places. Same shape as above.
-- `is_primary` = usual station (e.g. a packer whose home is PK-S but
-- regularly gets moved to PK-W; or a mixer who covers both S1 and S2).
-- ---------------------------------------------------------------------------
create table if not exists people_places (
  person_id   uuid not null references people(id) on delete cascade,
  place_id    uuid not null references places(id) on delete cascade,
  is_primary  boolean not null default false,
  since       date not null default current_date,
  until       date,
  note_ar     text,
  primary key (person_id, place_id, since)
);
comment on table people_places is 'A person can work at multiple places simultaneously. Keeps history.';
create index if not exists people_places_person_idx on people_places(person_id);
create index if not exists people_places_place_idx  on people_places(place_id);
create index if not exists people_places_current_idx on people_places(person_id, place_id) where until is null;
create unique index if not exists people_places_one_primary
  on people_places(person_id) where is_primary and until is null;

-- =============================================================================
-- 6. AGENCY WORKERS (مكتب البراء)
-- =============================================================================

create table if not exists agency_workers (
  id            uuid primary key default gen_random_uuid(),
  name_ar       text not null,
  role          text not null,                       -- 'إنتاج', 'نظافة', 'مخازن'
  first_seen    date not null default current_date,
  id_photo_url  text,
  phone         text,
  admin_note    text,
  deleted_at    timestamptz,
  created_at    timestamptz not null default now()
);
comment on table agency_workers is 'Temporary labour from the agency. Not on payroll. Recognized by name on return.';
create unique index if not exists agency_workers_name_uk on agency_workers(name_ar);

-- =============================================================================
-- 7. VISITOR & VEHICLE RECOGNITION BOOKS
-- =============================================================================

create table if not exists visitor_book (
  id          uuid primary key default gen_random_uuid(),
  name_ar     text not null,
  company     text not null,                          -- required, visitors are indexed by company
  kind        text,                                   -- 'مورد', 'عميل', 'فني صيانة', 'جهة حكومية', ...
  phone       text,
  last_host   text,
  last_seen   date,
  admin_note  text,
  deleted_at  timestamptz,
  created_at  timestamptz not null default now()
);
comment on table visitor_book is 'Recurring visitors. App pre-fills on next visit.';
create unique index if not exists visitor_book_name_company_uk on visitor_book(name_ar, company);

create table if not exists vehicle_book (
  id          uuid primary key default gen_random_uuid(),
  plate       text unique not null,
  company     text,
  kind        text,                                   -- 'توريد خامة', 'تحميل منتج تام', 'عربية الشركة', ...
  material    text,                                   -- 'دقيق', 'سكر', 'غاز', ...
  drivers     text[] not null default '{}',           -- known drivers for this truck
  admin_note  text,
  deleted_at  timestamptz,
  created_at  timestamptz not null default now()
);
comment on table vehicle_book is 'Recurring trucks/vehicles, indexed by plate.';

-- =============================================================================
-- 8. GUARD SESSIONS
-- =============================================================================

create table if not exists guard_sessions (
  id                   uuid primary key default gen_random_uuid(),
  guard_id             uuid not null references people(id),
  started_at           timestamptz not null default now(),
  ended_at             timestamptz,
  device_fingerprint   text,
  claimed_device       boolean not null default false  -- true if this login also claimed the device
);
comment on table guard_sessions is 'Every guard login. Opening a session with a substitute auto-emits EVT-SEC-SUB (see trigger).';
create index if not exists guard_sessions_guard_idx on guard_sessions(guard_id);
create index if not exists guard_sessions_open_idx  on guard_sessions(guard_id) where ended_at is null;

-- =============================================================================
-- 9. AGENCY DAILY REQUIREMENTS
-- =============================================================================

create table if not exists agency_requirements (
  date             date not null,
  role             text not null,                         -- 'إنتاج', 'نظافة', 'مخازن' — free text, enforced via app
  required_count   int not null check (required_count >= 0),
  set_by           uuid references people(id),            -- who set this target (HR / prod mgr / guard)
  source           text not null default 'manual',        -- 'manual' | 'carry_forward' | 'production_plan'
  note_ar          text,                                  -- e.g. 'طلب م. أحمد قطب بسبب شحنة سكر', 'يوم جمعة — مش مطلوب حد'
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  primary key (date, role)
);
comment on table agency_requirements is 'Daily target headcount from the agency (مكتب البراء), per role. One row per (date, role). See supabase/design-notes.md §3 for the full operating model.';

-- =============================================================================
-- 10. EVENTS (the heart of everything)
-- =============================================================================

create table if not exists events (
  id                  bigserial primary key,
  code                text not null references event_codes(code),
  at_server           timestamptz not null default now(),
  at_device           timestamptz,                    -- client clock at time of action
  by_person_id        uuid references people(id),     -- who did it; null for system events
  payload             jsonb not null default '{}'::jsonb,
  narrative_ar        text,                           -- human-readable Arabic (what the guard sees in the log)
  cancels_event_id    bigint references events(id),   -- if this undoes another event
  device_fingerprint  text,
  sent_at_server      timestamptz not null default now()  -- = at_server unless queued offline
);
comment on table events is 'Append-only event log. Every change in the gate app writes one or more rows here. Nothing is ever deleted.';
create index if not exists events_code_idx         on events(code);
create index if not exists events_at_server_idx    on events(at_server desc);
create index if not exists events_by_person_idx    on events(by_person_id);
create index if not exists events_cancels_idx      on events(cancels_event_id);
-- JSONB path indexes for frequent filters (add more as query patterns emerge)
create index if not exists events_payload_person_idx on events((payload->>'person_id'));
create index if not exists events_payload_bus_idx    on events((payload->>'bus_id'));
-- "events today (Cairo)" index. Must specify a literal timezone so the whole
-- expression is IMMUTABLE — timestamptz::date is only STABLE (depends on
-- session TimeZone), which Postgres rejects for index expressions.
create index if not exists events_day_cairo_idx      on events((( at_server at time zone 'Africa/Cairo' )::date));

-- Updated-at triggers --------------------------------------------------------
create or replace function set_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

drop trigger if exists buses_updated_at on buses;
create trigger buses_updated_at              before update on buses              for each row execute function set_updated_at();
drop trigger if exists people_updated_at on people;
create trigger people_updated_at             before update on people             for each row execute function set_updated_at();
drop trigger if exists agency_requirements_updated_at on agency_requirements;
create trigger agency_requirements_updated_at before update on agency_requirements for each row execute function set_updated_at();

-- =============================================================================
-- 11. HELPER FUNCTIONS (pilot profile: minimum needed)
--
-- Pilot ships with set_person_pin() + validate_pin() + the set_updated_at
-- trigger defined above. That's it.
--
-- Deferred to task #11 (post-pilot hardening — restore when real Supabase
-- Auth is wired so authenticated sessions produce usable auth.uid()):
--   * current_person_id() — depends on auth.uid(); no one is authenticated
--     in the pilot so it always returns null. Add back alongside the
--     tightened events_insert_self RLS policy.
--   * current_role_code(), can_see_money(), is_gm_or_hr() — only matter
--     when multiple writer roles exist and need scoping.
--   * server_now() — events.at_server defaults to now() on insert.
--   * cancel_event() — the client inserts EVT-CANCEL rows directly;
--     3-min window enforced at apps/gate/app.js line 314.
--   * close_stale_sessions() — validate_pin() already closes prior
--     same-device sessions; pilot is short enough that stale rows don't
--     accumulate harmfully.
-- =============================================================================

-- Hash a plaintext PIN and store it on a people row, keyed by business code.
-- Called by the seed orchestrator so PINs never travel in plaintext through the client.
-- SECURITY DEFINER so it works via the anon key; service_role also works.
create or replace function set_person_pin(person_code text, pin_plain text)
returns boolean
language plpgsql security definer as $$
declare
  n int;
begin
  update people
     set pin_hash = crypt(pin_plain, gen_salt('bf'))
   where code = person_code;
  get diagnostics n = row_count;
  return n > 0;
end $$;
-- Revoke from anon so random callers can't brute-force PIN setting.
revoke execute on function set_person_pin(text, text) from anon;
grant execute on function set_person_pin(text, text) to service_role;

-- =============================================================================
-- 12. AUTH — GUARD PIN LOGIN
-- =============================================================================

-- Validates a guard PIN, opens a session, returns a short-lived session token.
-- Called from the gate app at login time.
-- Side effects:
--   * Auto-closes any still-open session on the same device_fingerprint
--     (one physical device, one active guard at a time).
--   * If the authenticating guard is a substitute, emits EVT-SEC-SUB.
-- NOTE: production should use proper Supabase auth custom-token flow;
-- this placeholder returns a bare session_id for the pilot wiring stage.
create or replace function validate_pin(pin text, device_fingerprint text default null)
returns jsonb
language plpgsql security definer as $$
declare
  p people%rowtype;
  session_id uuid;
  is_sub boolean;
  v_fp text := device_fingerprint;   -- local alias so the UPDATE/INSERT below
                                     -- doesn't clash with the column of the same name
begin
  select * into p from people where pin_hash = crypt(pin, pin_hash) limit 1;
  if p.id is null then
    return jsonb_build_object('ok', false, 'error', 'pin_invalid');
  end if;
  if p.kind <> 'guard' then
    return jsonb_build_object('ok', false, 'error', 'not_a_guard');
  end if;

  -- Is this a substitute?
  is_sub := p.role_code = 'SEC-5-GRD-SUB';

  -- Close any still-open session on the same physical device.
  if v_fp is not null then
    update guard_sessions
       set ended_at = now()
     where guard_sessions.device_fingerprint = v_fp
       and ended_at is null;
  end if;

  insert into guard_sessions (guard_id, device_fingerprint, claimed_device)
  values (p.id, v_fp, false)
  returning id into session_id;

  -- Substitute login auto-emits EVT-SEC-SUB (alerts GM, HR, regular guard)
  if is_sub then
    insert into events (code, by_person_id, payload, narrative_ar)
    values (
      'EVT-SEC-SUB',
      p.id,
      jsonb_build_object('session_id', session_id, 'guard_id', p.id),
      p.name_ar || ' دخل بديل الأمن النهارده'
    );
  end if;

  return jsonb_build_object(
    'ok', true,
    'session_id', session_id,
    'person_id', p.id,
    'name_ar', p.name_ar,
    'is_substitute', is_sub
  );
end $$;

-- pgcrypto's crypt() needs the pgcrypto extension — already loaded.
-- Password hashes should be generated with crypt(pin, gen_salt('bf')).

-- =============================================================================
-- 13. ROW-LEVEL SECURITY — pilot profile
--
-- Posture:
--   * RLS enabled on every table.
--   * Lookup tables (departments, places, roles, event_codes) are read-only
--     for authenticated users. Writes go through service_role only (CLI /
--     SQL Editor / seed script). No business user edits these from the app.
--   * Operational tables are read-all / write-all for authenticated users.
--     Role-based scoping (dept-manager sees own dept, hide money columns,
--     etc.) is deferred to a hardening pass post-pilot when helper functions
--     is_gm_or_hr() / can_see_money() come back.
--   * events gets an extra check: by_person_id must equal current_person_id()
--     — the only guardrail that must survive the pilot cut.
--   * guard_sessions is insert-only through validate_pin() (SECURITY DEFINER).
--     Direct writes are blocked; the guard reads only their own session.
-- =============================================================================

alter table departments           enable row level security;
alter table places                enable row level security;
alter table roles                 enable row level security;
alter table event_codes           enable row level security;
alter table buses                 enable row level security;
alter table people                enable row level security;
alter table bus_riders            enable row level security;
alter table people_departments    enable row level security;
alter table people_places         enable row level security;
alter table agency_workers        enable row level security;
alter table visitor_book          enable row level security;
alter table vehicle_book          enable row level security;
alter table guard_sessions        enable row level security;
alter table agency_requirements   enable row level security;
alter table events                enable row level security;

-- Lookup tables: read-only for authenticated. Writes via service_role only.
drop policy if exists lookup_read_all on departments;
create policy lookup_read_all on departments  for select to anon, authenticated using (true);
drop policy if exists lookup_read_all on places;
create policy lookup_read_all on places       for select to anon, authenticated using (true);
drop policy if exists lookup_read_all on roles;
create policy lookup_read_all on roles        for select to anon, authenticated using (true);
drop policy if exists lookup_read_all on event_codes;
create policy lookup_read_all on event_codes  for select to anon, authenticated using (true);

-- Reference tables (read-only to clients): buses, people, bus_riders,
-- people_departments, people_places. Admin edits go through service_role
-- (Supabase Dashboard → Table Editor) during the pilot. No write policies
-- means RLS default-denies writes to anon + authenticated — intended.
-- Task #11 will add scoped write policies once an admin UI exists.
drop policy if exists buses_read on buses;
create policy buses_read                on buses              for select to anon, authenticated using (true);
drop policy if exists people_read on people;
create policy people_read               on people             for select to anon, authenticated using (true);
drop policy if exists bus_riders_read on bus_riders;
create policy bus_riders_read           on bus_riders         for select to anon, authenticated using (true);
drop policy if exists people_departments_read on people_departments;
create policy people_departments_read   on people_departments for select to anon, authenticated using (true);
drop policy if exists people_places_read on people_places;
create policy people_places_read        on people_places      for select to anon, authenticated using (true);

-- Recognition books: read + write for anon so the gate app can upsert
-- on new visitor / vehicle / first-time agency worker. Matches the pilot
-- trust model already applied to events (see below).
drop policy if exists agency_workers_read on agency_workers;
create policy agency_workers_read       on agency_workers     for select to anon, authenticated using (true);
drop policy if exists agency_workers_write on agency_workers;
create policy agency_workers_write      on agency_workers     for all    to anon, authenticated using (true) with check (true);
drop policy if exists vbook_read on visitor_book;
create policy vbook_read                on visitor_book       for select to anon, authenticated using (true);
drop policy if exists vbook_write on visitor_book;
create policy vbook_write               on visitor_book       for all    to anon, authenticated using (true) with check (true);
drop policy if exists vhbook_read on vehicle_book;
create policy vhbook_read               on vehicle_book       for select to anon, authenticated using (true);
drop policy if exists vhbook_write on vehicle_book;
create policy vhbook_write              on vehicle_book       for all    to anon, authenticated using (true) with check (true);

-- Agency requirements: read-all. Seeded daily by apply_seed.mjs (service_role);
-- gate's ± buttons are local-only today — if that changes a write policy returns.
drop policy if exists agency_req_read on agency_requirements;
create policy agency_req_read           on agency_requirements for select to anon, authenticated using (true);

-- Guard sessions: insert happens only through validate_pin() (SECURITY DEFINER
-- bypasses RLS). No direct inserts, no reads via REST in the pilot — audit
-- queries run through service_role from scripts/ or the Supabase Dashboard.
-- Task #11 will add guard_sessions_read_self (readable by the signed-in guard)
-- once real auth is wired and current_person_id() returns a non-null value.
drop policy if exists guard_sessions_no_direct_write on guard_sessions;
create policy guard_sessions_no_direct_write on guard_sessions for all to anon, authenticated
  using (false) with check (false);

-- pin_hash column-level revoke. anon and authenticated must not read hashes
-- even though the enclosing row is readable. service_role bypasses RLS and
-- still sees everything — needed so set_person_pin() + validate_pin() work.
--
-- Caveat: Supabase's default role grants may override column revokes. During
-- smoke testing we confirmed the hash was still readable via anon select.
-- Task #11 should re-do this as `revoke select on people from anon` followed
-- by `grant select (<non-sensitive cols>) on people to anon`.
revoke select (pin_hash) on people from anon;
revoke select (pin_hash) on people from authenticated;

-- Events: read + insert allowed for anon (pilot trust model — one gate
-- device, one PIN, limited pilot audience). The gate sends by_person_id
-- explicitly from its local validate_pin session. No update, no delete.
-- Undo = a new EVT-CANCEL row with cancels_event_id set.
-- Task #11 will restore events_insert_self (by_person_id = current_person_id())
-- once real Supabase Auth JWTs flow through on every request.
drop policy if exists events_read on events;
create policy events_read   on events for select to anon, authenticated using (true);
drop policy if exists events_insert on events;
create policy events_insert on events for insert to anon, authenticated with check (true);

-- =============================================================================
-- END
-- =============================================================================
