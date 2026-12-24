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

create type shift_kind as enum ('plain', 'wafer');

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

create type bus_roster_status as enum ('complete', 'pending');

-- =============================================================================
-- 2. LOOKUP TABLES
-- =============================================================================

create table departments (
  id          uuid primary key default gen_random_uuid(),
  code        text unique not null,                 -- 'PRD', 'HR', 'SEC', 'QA', 'MNT', 'WHS', 'PLN', 'PUR', 'SLS', 'ACC'
  name_ar     text not null,
  created_at  timestamptz not null default now()
);
comment on table departments is 'Top-level departments. Code matches first segment of role_code.';

create table places (
  id             uuid primary key default gen_random_uuid(),
  code           text unique not null,              -- 'S1', 'S1-OVN', 'WF', 'PK-S', 'PREP', 'GATE-P', ...
  name_ar        text not null,
  department_id  uuid references departments(id) on delete set null,
  created_at     timestamptz not null default now()
);
comment on table places is 'Physical locations / stations. People are assigned to a place.';

create table roles (
  code          text primary key,                   -- 'SEC-5-GRD', 'PRD-2-MGR', 'PRD-5-MIX', ...
  name_ar       text not null,
  level         int,                                -- 1=GM .. 2=mgr .. 3=eng .. 4=sup .. 5=operator .. 6=worker
  can_see_money boolean not null default false,
  created_at    timestamptz not null default now()
);
comment on table roles is 'Role codes department-level-job. can_see_money = GM/HR/sales/accounts only.';

create table event_codes (
  code            text primary key,                 -- 'EVT-BUS-ARR', 'EVT-ATT-ABS', 'EVT-SEC-SUB', ...
  category        text not null,                    -- 'attendance','bus','security','visitor','vehicle','agency','hr','plan','stock','fault','qc','clean','labour','gm','report','meta'
  description_ar  text,
  description_en  text,
  routes_to       text[] not null default '{}',     -- array of role_code values to alert
  created_at      timestamptz not null default now()
);
comment on table event_codes is 'Catalog of all event types. Adding a new event = INSERT here, no DDL needed.';

-- =============================================================================
-- 3. BUSES (declared before people because people.bus_id references it)
-- =============================================================================

create table buses (
  id                  uuid primary key default gen_random_uuid(),
  code                text unique not null,          -- 'BUS-RUBI', 'BUS-SMIR', 'BUS-STAY', 'BUS-MGMT'
  name_ar             text not null,
  origin              text,                          -- 'الفيوم', 'بلتان', '6 أكتوبر'
  shift               shift_kind,                    -- null for self/stay buses
  driver_name         text,
  daily_fare_egp      numeric(10,2),                 -- for seat-forfeit math; sensitive column
  roster_status       bus_roster_status not null default 'pending',
  is_self_transport   boolean not null default false,-- management / engineers who come alone
  is_stay_at_factory  boolean not null default false,-- staff who sleep in the factory
  due_offset_min      int not null default -15,      -- minutes relative to shift start (bus must arrive 15 min before)
  grace_min           int not null default 5,
  fine_egp_per_hour   numeric(10,2) not null default 1500,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);
comment on table buses is '7 real + 2 virtual buses. Virtual buses (self, stay) bypass arrival/departure flows.';

-- =============================================================================
-- 4. PEOPLE
-- =============================================================================

create table people (
  id                    uuid primary key default gen_random_uuid(),
  code                  text unique not null,        -- 'E-0001', 'SEC-GRD-01', 'MGR-PRD-01'
  name_ar               text not null,
  job_ar                text,                        -- free-text Arabic: 'معجن', 'رصاص', 'مشرف تعبئة'
  kind                  person_kind not null default 'employee',
  role_code             text references roles(code) on delete set null,
  shift                 shift_kind,
  bus_id                uuid references buses(id) on delete set null,
  supervisor_id         uuid references people(id) on delete set null,
  hire_date             date,
  annual_leave_days     int default 15,              -- computed from service: 15 / 21 / 30 — see HR SOP
  stopped_at            date,                        -- set when "متوقف عن الحضور"; null if active
  pin_hash              text,                        -- bcrypt; for guards + managers using PIN login
  email                 text unique,                 -- for managers using magic-link login
  auth_user_id          uuid unique,                 -- FK to auth.users when they first authenticate
  is_pending_hr         boolean not null default false, -- new hire not yet confirmed by HR
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);
comment on table people is 'Every human the factory knows except visitors and agency workers. A person may belong to multiple departments and work at multiple places — see people_departments and people_places.';
create index people_role_idx       on people(role_code);
create index people_bus_idx        on people(bus_id);
create index people_supervisor_idx on people(supervisor_id);
create index people_auth_user_idx  on people(auth_user_id);

-- =============================================================================
-- 5. BUS RIDERS (M2M with history)
-- =============================================================================

create table bus_riders (
  bus_id      uuid not null references buses(id) on delete cascade,
  person_id   uuid not null references people(id) on delete cascade,
  since       date not null default current_date,
  until       date,                                   -- null = current assignment
  primary key (bus_id, person_id, since)
);
comment on table bus_riders is 'A person rides a bus for a period. Reassignments keep history.';
create index bus_riders_person_idx on bus_riders(person_id);
create index bus_riders_current_idx on bus_riders(bus_id) where until is null;

-- ---------------------------------------------------------------------------
-- 5b. PEOPLE ↔ DEPARTMENTS (M2M with history)
-- A person may belong to multiple departments at once. `is_primary` marks
-- the home department (salary, HR records, default dashboard filter).
-- A person must have exactly one primary department at any time — enforced
-- by a partial unique index below.
-- ---------------------------------------------------------------------------
create table people_departments (
  person_id      uuid not null references people(id) on delete cascade,
  department_id  uuid not null references departments(id) on delete cascade,
  is_primary     boolean not null default false,
  since          date not null default current_date,
  until          date,                                  -- null = current assignment
  note_ar        text,                                  -- e.g. 'إعارة ل3 شهور', 'مشرف مزدوج'
  primary key (person_id, department_id, since)
);
comment on table people_departments is 'A person can belong to multiple departments simultaneously. Keeps history.';
create index people_departments_person_idx on people_departments(person_id);
create index people_departments_dept_idx   on people_departments(department_id);
create index people_departments_current_idx on people_departments(person_id, department_id) where until is null;
-- At most one primary department per person at a time:
create unique index people_departments_one_primary
  on people_departments(person_id) where is_primary and until is null;

-- ---------------------------------------------------------------------------
-- 5c. PEOPLE ↔ PLACES (M2M with history)
-- A person can work at multiple physical places. Same shape as above.
-- `is_primary` = usual station (e.g. a packer whose home is PK-S but
-- regularly gets moved to PK-W; or a mixer who covers both S1 and S2).
-- ---------------------------------------------------------------------------
create table people_places (
  person_id   uuid not null references people(id) on delete cascade,
  place_id    uuid not null references places(id) on delete cascade,
  is_primary  boolean not null default false,
  since       date not null default current_date,
  until       date,
  note_ar     text,
  primary key (person_id, place_id, since)
);
comment on table people_places is 'A person can work at multiple places simultaneously. Keeps history.';
create index people_places_person_idx on people_places(person_id);
create index people_places_place_idx  on people_places(place_id);
create index people_places_current_idx on people_places(person_id, place_id) where until is null;
create unique index people_places_one_primary
  on people_places(person_id) where is_primary and until is null;

-- =============================================================================
-- 6. AGENCY WORKERS (مكتب البراء)
-- =============================================================================

create table agency_workers (
  id            uuid primary key default gen_random_uuid(),
  name_ar       text not null,
  role          text not null,                       -- 'إنتاج', 'نظافة', 'مخازن'
  first_seen    date not null default current_date,
  id_photo_url  text,
  created_at    timestamptz not null default now()
);
comment on table agency_workers is 'Temporary labour from the agency. Not on payroll. Recognized by name on return.';
create unique index agency_workers_name_uk on agency_workers(name_ar);

-- =============================================================================
-- 7. VISITOR & VEHICLE RECOGNITION BOOKS
-- =============================================================================

create table visitor_book (
  id          uuid primary key default gen_random_uuid(),
  name_ar     text not null,
  company     text not null,                          -- required, visitors are indexed by company
  kind        text,                                   -- 'مورد', 'عميل', 'فني صيانة', 'جهة حكومية', ...
  last_host   text,
  last_seen   date,
  created_at  timestamptz not null default now()
);
comment on table visitor_book is 'Recurring visitors. App pre-fills on next visit.';
create unique index visitor_book_name_company_uk on visitor_book(name_ar, company);

create table vehicle_book (
  id          uuid primary key default gen_random_uuid(),
  plate       text unique not null,
  company     text,
  kind        text,                                   -- 'توريد خامة', 'تحميل منتج تام', 'عربية الشركة', ...
  material    text,                                   -- 'دقيق', 'سكر', 'غاز', ...
  drivers     text[] not null default '{}',           -- known drivers for this truck
  created_at  timestamptz not null default now()
);
comment on table vehicle_book is 'Recurring trucks/vehicles, indexed by plate.';

-- =============================================================================
-- 8. GUARD SESSIONS
-- =============================================================================

create table guard_sessions (
  id                   uuid primary key default gen_random_uuid(),
  guard_id             uuid not null references people(id),
  started_at           timestamptz not null default now(),
  ended_at             timestamptz,
  device_fingerprint   text,
  claimed_device       boolean not null default false  -- true if this login also claimed the device
);
comment on table guard_sessions is 'Every guard login. Opening a session with a substitute auto-emits EVT-SEC-SUB (see trigger).';
create index guard_sessions_guard_idx on guard_sessions(guard_id);
create index guard_sessions_open_idx  on guard_sessions(guard_id) where ended_at is null;

-- =============================================================================
-- 9. AGENCY DAILY REQUIREMENTS
-- =============================================================================

create table agency_requirements (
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

create table events (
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
create index events_code_idx         on events(code);
create index events_at_server_idx    on events(at_server desc);
create index events_by_person_idx    on events(by_person_id);
create index events_cancels_idx      on events(cancels_event_id);
-- JSONB path indexes for frequent filters (add more as query patterns emerge)
create index events_payload_person_idx on events((payload->>'person_id'));
create index events_payload_bus_idx    on events((payload->>'bus_id'));
create index events_payload_day_idx    on events((at_server::date));

-- Updated-at triggers --------------------------------------------------------
create or replace function set_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

create trigger buses_updated_at              before update on buses              for each row execute function set_updated_at();
create trigger people_updated_at             before update on people             for each row execute function set_updated_at();
create trigger agency_requirements_updated_at before update on agency_requirements for each row execute function set_updated_at();

-- =============================================================================
-- 11. HELPER FUNCTIONS (used by RLS + apps)
-- =============================================================================

-- Returns the people row id for the current authenticated user, or null.
create or replace function current_person_id() returns uuid
language sql stable as $$
  select id from people where auth_user_id = auth.uid() limit 1
$$;

-- Returns the role_code for the current authenticated user, or null.
create or replace function current_role_code() returns text
language sql stable as $$
  select role_code from people where auth_user_id = auth.uid() limit 1
$$;

-- Returns true iff the current user is allowed to see money columns.
create or replace function can_see_money() returns boolean
language sql stable as $$
  select coalesce((
    select r.can_see_money
    from people p join roles r on r.code = p.role_code
    where p.auth_user_id = auth.uid()
    limit 1
  ), false)
$$;

-- Returns true iff the current user is GM or HR (see-everything roles).
create or replace function is_gm_or_hr() returns boolean
language sql stable as $$
  select current_role_code() in ('GM-1-GM', 'HR-2-MGR')
$$;

-- Server-authoritative "now" — called by clients for clock sync.
create or replace function server_now() returns timestamptz
language sql stable as $$
  select now()
$$;

-- Cancel an event (3-min undo window). Emits a new EVT-CANCEL row.
-- Payload of the cancel row carries the cancelled event's code + payload for audit.
create or replace function cancel_event(event_id bigint) returns bigint
language plpgsql security definer as $$
declare
  orig        events%rowtype;
  new_id      bigint;
  undo_window interval := interval '3 minutes';
begin
  select * into orig from events where id = event_id;
  if orig.id is null then raise exception 'event % not found', event_id; end if;
  if now() - orig.at_server > undo_window then
    raise exception 'undo window expired (event was % ago)', now() - orig.at_server;
  end if;
  if orig.cancels_event_id is not null then
    raise exception 'event % is itself a cancellation and cannot be cancelled', event_id;
  end if;
  insert into events (code, by_person_id, payload, narrative_ar, cancels_event_id, at_device)
  values (
    'EVT-CANCEL',
    current_person_id(),
    jsonb_build_object('original_code', orig.code, 'original_payload', orig.payload),
    'اتلغت: ' || coalesce(orig.narrative_ar, orig.code),
    orig.id,
    now()
  )
  returning id into new_id;
  return new_id;
end $$;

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
  if device_fingerprint is not null then
    update guard_sessions
       set ended_at = now()
     where device_fingerprint = validate_pin.device_fingerprint
       and ended_at is null;
  end if;

  insert into guard_sessions (guard_id, device_fingerprint, claimed_device)
  values (p.id, device_fingerprint, false)
  returning id into session_id;

  -- Substitute login auto-emits EVT-SEC-SUB (alerts GM, HR, regular guard)
  if is_sub then
    insert into events (code, by_person_id, payload, narrative_ar, at_device)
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

-- ---------------------------------------------------------------------------
-- close_stale_sessions(reason) — called by pg_cron twice a day at shift ends.
-- Closes every still-open guard session; stamps the reason in payload so we
-- can audit why.
--
-- Suggested cron (set via Supabase SQL Editor once pg_cron is enabled):
--   -- end of day shift (plain shift ends 19:30):
--   select cron.schedule('close-day-sessions', '35 19 * * *',
--     $$ select close_stale_sessions('day_shift_end'); $$);
--   -- end of night shift (plain shift ends 07:30):
--   select cron.schedule('close-night-sessions', '35 7 * * *',
--     $$ select close_stale_sessions('night_shift_end'); $$);
-- ---------------------------------------------------------------------------
create or replace function close_stale_sessions(reason text default 'shift_end')
returns int
language plpgsql security definer as $$
declare
  n int;
begin
  update guard_sessions
     set ended_at = now()
   where ended_at is null;
  get diagnostics n = row_count;
  -- Audit trail: one event per automatic close
  insert into events (code, by_person_id, payload, narrative_ar)
  select 'EVT-SEC-SUB',          -- reuse the security category; narrative clarifies
         guard_id,
         jsonb_build_object('auto_close', true, 'reason', reason, 'session_id', id),
         'انتهت جلسة فرد الأمن تلقائي ساعة ' || to_char(now() at time zone 'Africa/Cairo', 'HH24:MI') || ' (' || reason || ')'
    from guard_sessions
   where ended_at >= now() - interval '5 seconds';  -- the rows we just closed
  return n;
end $$;

-- =============================================================================
-- 13. ROW-LEVEL SECURITY
-- =============================================================================
-- Starting posture: enable RLS on everything; permissive read for authenticated;
-- writes restricted. Tighten per-table as the pilot surfaces real access patterns.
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

-- Lookup tables: any authenticated user can read; only GM/HR can write.
create policy lookup_read_all on departments  for select to authenticated using (true);
create policy lookup_read_all on places       for select to authenticated using (true);
create policy lookup_read_all on roles        for select to authenticated using (true);
create policy lookup_read_all on event_codes  for select to authenticated using (true);
create policy lookup_write_gmhr on departments for all to authenticated using (is_gm_or_hr()) with check (is_gm_or_hr());
create policy lookup_write_gmhr on places      for all to authenticated using (is_gm_or_hr()) with check (is_gm_or_hr());
create policy lookup_write_gmhr on roles       for all to authenticated using (is_gm_or_hr()) with check (is_gm_or_hr());
create policy lookup_write_gmhr on event_codes for all to authenticated using (is_gm_or_hr()) with check (is_gm_or_hr());

-- Buses, agency_workers, visitor/vehicle books: read-all authenticated; write by HR/GM.
-- (Guard adds to visitor_book / vehicle_book implicitly via events; the books themselves are reference data.)
create policy buses_read            on buses          for select to authenticated using (true);
create policy buses_write_gmhr      on buses          for all to authenticated using (is_gm_or_hr()) with check (is_gm_or_hr());
create policy agency_read           on agency_workers for select to authenticated using (true);
create policy agency_write_gmhr     on agency_workers for all to authenticated using (is_gm_or_hr()) with check (is_gm_or_hr());
create policy vbook_read            on visitor_book   for select to authenticated using (true);
create policy vbook_write_gmhr      on visitor_book   for all to authenticated using (is_gm_or_hr()) with check (is_gm_or_hr());
create policy vhbook_read           on vehicle_book   for select to authenticated using (true);
create policy vhbook_write_gmhr     on vehicle_book   for all to authenticated using (is_gm_or_hr()) with check (is_gm_or_hr());

-- People: authenticated can read; only HR/GM can update.
-- Money-sensitive columns (none on this table today but may be added) should be hidden via views, not table policies.
create policy people_read      on people for select to authenticated using (true);
create policy people_write_hr  on people for all to authenticated using (is_gm_or_hr()) with check (is_gm_or_hr());

-- Bus riders: read-all; write by HR/GM.
create policy bus_riders_read  on bus_riders for select to authenticated using (true);
create policy bus_riders_write on bus_riders for all to authenticated using (is_gm_or_hr()) with check (is_gm_or_hr());

-- People ↔ departments / places: read-all; write by HR/GM.
create policy people_departments_read  on people_departments for select to authenticated using (true);
create policy people_departments_write on people_departments for all to authenticated using (is_gm_or_hr()) with check (is_gm_or_hr());
create policy people_places_read       on people_places      for select to authenticated using (true);
create policy people_places_write      on people_places      for all to authenticated using (is_gm_or_hr()) with check (is_gm_or_hr());

-- Guard sessions: readable by GM/HR; the guard reads their own; insert only via RPC.
create policy guard_sessions_read_gmhr on guard_sessions for select to authenticated using (is_gm_or_hr() or guard_id = current_person_id());
create policy guard_sessions_no_direct_write on guard_sessions for all to authenticated using (false) with check (false);
-- validate_pin runs SECURITY DEFINER, bypassing this policy, which is intended.

-- Agency requirements: read by authenticated; write by the guard on duty or HR/GM.
create policy agency_req_read on agency_requirements for select to authenticated using (true);
create policy agency_req_write on agency_requirements for all to authenticated
  using (is_gm_or_hr() or current_role_code() = 'SEC-5-GRD')
  with check (is_gm_or_hr() or current_role_code() = 'SEC-5-GRD');

-- Events: read by authenticated (filter downstream by dept/visibility); insert by authenticated self.
-- No update, no delete. Cancel is a NEW row via cancel_event() RPC.
create policy events_read on events for select to authenticated using (true);
create policy events_insert_self on events for insert to authenticated
  with check (by_person_id = current_person_id());
-- No update/delete policies ⇒ denied by default.

-- =============================================================================
-- END
-- =============================================================================
