-- =============================================================================
-- Task #12 sub-batch 12B — DB-first reference tables
--
-- Moves all previously-JS-hardcoded reference data into Supabase so admin can
-- CRUD it and every app reads one live source of truth. Seeded by the
-- matching JSON files under supabase/seed-data/ (uploaded via apply_seed.mjs).
--
-- Tables:
--   agency_roles        — 3 rows (إنتاج/نظافة/مخازن)
--   visit_orgs          — 7 rows (مورد/عميل/...)
--   vehicle_kinds       — 5 rows (توريد خامة/تحميل منتج/...)
--   material_kinds      — 8 rows (دقيق/سكر/زيت/...)
--   gates               — 2 rows (بوابة العربيات 1/2)
--   enum_options        — multi-category table for smaller enums
--                         (break_kind, rest_reason, tout_reason,
--                          fm_reason, self_reason)
--   app_settings        — key/value table for business constants
--                         (fines, grace, break totals, shift windows etc.)
--
-- RLS:
--   anon             → SELECT all (gate + dashboard need to read)
--   authenticated    → SELECT all
--   manager session  → full CRUD on all (via existing app_current_role())
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Simple lookup tables (same shape, just different content)
-- -----------------------------------------------------------------------------

create table if not exists agency_roles (
  code        text primary key,                    -- 'PROD','CLEAN','WHS'
  name_ar     text not null,                       -- display label
  sort_order  int not null default 0,
  admin_note  text,
  deleted_at  timestamptz,
  created_at  timestamptz not null default now()
);
comment on table agency_roles is 'Agency worker role options shown in the gate agency flow.';

create table if not exists visit_orgs (
  code        text primary key,
  name_ar     text not null,
  sort_order  int not null default 0,
  admin_note  text,
  deleted_at  timestamptz,
  created_at  timestamptz not null default now()
);
comment on table visit_orgs is 'Visitor category options (supplier, client, government, ...).';

create table if not exists vehicle_kinds (
  code        text primary key,
  name_ar     text not null,
  sort_order  int not null default 0,
  admin_note  text,
  deleted_at  timestamptz,
  created_at  timestamptz not null default now()
);
comment on table vehicle_kinds is 'Vehicle purpose options at the gate (raw-material inbound, finished-goods outbound, ...).';

create table if not exists material_kinds (
  code        text primary key,
  name_ar     text not null,
  sort_order  int not null default 0,
  admin_note  text,
  deleted_at  timestamptz,
  created_at  timestamptz not null default now()
);
comment on table material_kinds is 'Materials a truck might carry (flour, sugar, oil, gas, ...). Used when vehicle kind = raw-material inbound.';

create table if not exists gates (
  code        text primary key,                    -- 'GATE-T1','GATE-T2'
  name_ar     text not null,
  sort_order  int not null default 0,
  admin_note  text,
  deleted_at  timestamptz,
  created_at  timestamptz not null default now()
);
comment on table gates is 'Physical gates where vehicles enter/exit. Each event log carries which gate.';


-- -----------------------------------------------------------------------------
-- enum_options — one table for multiple small enum lists.
-- Keeps the schema from exploding with one table per 3-5 row list.
-- Query with `where category = '...'`.
--
-- Categories used:
--   break_kind    — بريك / صلاة / راحة استثنائية
--   rest_reason   — reasons a worker needs rest
--   tout_reason   — reasons for stepping out with permission
--   fm_reason     — force-majeure reasons (bus arrival exemption)
--   self_reason   — reasons a worker came alone (missed bus etc.)
-- -----------------------------------------------------------------------------

create table if not exists enum_options (
  category    text not null,                       -- one of the categories above
  code        text not null,                       -- stable key within category
  name_ar     text not null,                       -- display label
  sort_order  int not null default 0,
  admin_note  text,
  deleted_at  timestamptz,
  created_at  timestamptz not null default now(),
  primary key (category, code)
);
comment on table enum_options is
  'Multi-category reference enums. Query with `where category = ''<name>''`. Keeps small lookup lists in one table instead of one table per list.';
create index if not exists enum_options_category_idx on enum_options(category) where deleted_at is null;


-- -----------------------------------------------------------------------------
-- app_settings — key/value for business constants.
--
-- `kind` tells readers how to parse `value`:
--   'int'   — parse as integer
--   'numeric' — parse as decimal (e.g. fines with EGP)
--   'text'  — use as-is
--
-- Admin app's Settings tab (sub-batch 12F) will render typed editors per kind.
-- -----------------------------------------------------------------------------

create table if not exists app_settings (
  key            text primary key,
  value          text not null,                    -- stringified; parsed per `kind`
  kind           text not null check (kind in ('int','numeric','text')),
  description_ar text,
  admin_note     text,
  updated_at     timestamptz not null default now()
);
comment on table app_settings is
  'Business constants (fines, grace minutes, shift windows). Manager can edit via admin app. Replaces hardcoded JS constants in the gate.';


-- -----------------------------------------------------------------------------
-- updated_at trigger for app_settings (bust the HTTP cache on edits)
-- -----------------------------------------------------------------------------
drop trigger if exists app_settings_updated_at on app_settings;
create trigger app_settings_updated_at before update on app_settings
  for each row execute function set_updated_at();


-- =============================================================================
-- RLS: anon + authenticated read; manager session (via app_current_role())
-- does write. Mirrors Batch 3's pattern.
-- =============================================================================

alter table agency_roles    enable row level security;
alter table visit_orgs      enable row level security;
alter table vehicle_kinds   enable row level security;
alter table material_kinds  enable row level security;
alter table gates           enable row level security;
alter table enum_options    enable row level security;
alter table app_settings    enable row level security;

-- Read policies: everyone (anon + authenticated) sees non-deleted rows.
-- For admin convenience we don't filter deleted_at in the policy itself —
-- the admin UI can show soft-deleted rows if it wants to restore. Gate +
-- attendance views filter deleted_at in their own queries.

drop policy if exists agency_roles_read on agency_roles;
create policy agency_roles_read on agency_roles for select to anon, authenticated using (true);

drop policy if exists visit_orgs_read on visit_orgs;
create policy visit_orgs_read on visit_orgs for select to anon, authenticated using (true);

drop policy if exists vehicle_kinds_read on vehicle_kinds;
create policy vehicle_kinds_read on vehicle_kinds for select to anon, authenticated using (true);

drop policy if exists material_kinds_read on material_kinds;
create policy material_kinds_read on material_kinds for select to anon, authenticated using (true);

drop policy if exists gates_read on gates;
create policy gates_read on gates for select to anon, authenticated using (true);

drop policy if exists enum_options_read on enum_options;
create policy enum_options_read on enum_options for select to anon, authenticated using (true);

drop policy if exists app_settings_read on app_settings;
create policy app_settings_read on app_settings for select to anon, authenticated using (true);


-- Manager-only CRUD policies (one per table). Same shape as existing
-- *_manager_write policies from the pilot_auth migration.

drop policy if exists agency_roles_manager_write on agency_roles;
create policy agency_roles_manager_write on agency_roles for all to anon, authenticated
  using (app_current_role() = 'manager') with check (app_current_role() = 'manager');

drop policy if exists visit_orgs_manager_write on visit_orgs;
create policy visit_orgs_manager_write on visit_orgs for all to anon, authenticated
  using (app_current_role() = 'manager') with check (app_current_role() = 'manager');

drop policy if exists vehicle_kinds_manager_write on vehicle_kinds;
create policy vehicle_kinds_manager_write on vehicle_kinds for all to anon, authenticated
  using (app_current_role() = 'manager') with check (app_current_role() = 'manager');

drop policy if exists material_kinds_manager_write on material_kinds;
create policy material_kinds_manager_write on material_kinds for all to anon, authenticated
  using (app_current_role() = 'manager') with check (app_current_role() = 'manager');

drop policy if exists gates_manager_write on gates;
create policy gates_manager_write on gates for all to anon, authenticated
  using (app_current_role() = 'manager') with check (app_current_role() = 'manager');

drop policy if exists enum_options_manager_write on enum_options;
create policy enum_options_manager_write on enum_options for all to anon, authenticated
  using (app_current_role() = 'manager') with check (app_current_role() = 'manager');

drop policy if exists app_settings_manager_write on app_settings;
create policy app_settings_manager_write on app_settings for all to anon, authenticated
  using (app_current_role() = 'manager') with check (app_current_role() = 'manager');


-- =============================================================================
-- guard_add_worker(payload) — SECURITY DEFINER
--
-- Lets a logged-in guard (or manager) create a new person row via the gate's
-- "+ عامل جديد" flow without granting direct INSERT on `people` through RLS.
-- The new row lands with `is_pending_hr = true` so admin can finalize fields
-- later (phone, hire_date, role_code, etc.). If bus_id is provided, also
-- inserts the matching bus_riders row (since = today, until = null).
--
-- Returns jsonb {ok: bool, id?: uuid, code?: text, error?: text}. Never raises.
-- =============================================================================

create or replace function guard_add_worker(p_payload jsonb)
returns jsonb
language plpgsql security definer as $$
declare
  v_role  text;
  v_name  text;
  v_kind  person_kind;
  v_bus   uuid;
  v_shift shift_kind;
  v_job   text;
  v_code  text;
  v_id    uuid;
begin
  v_role := app_current_role();
  if v_role is null or v_role not in ('guard', 'manager') then
    return jsonb_build_object('ok', false, 'error', 'unauthorized');
  end if;

  v_name := nullif(trim(p_payload->>'name_ar'), '');
  if v_name is null then
    return jsonb_build_object('ok', false, 'error', 'name_required');
  end if;

  -- Safe cast kind + shift; fall back to defaults on invalid input.
  begin v_kind := coalesce((p_payload->>'kind')::person_kind, 'employee'); exception when others then v_kind := 'employee'; end;
  begin v_shift := nullif(p_payload->>'shift','')::shift_kind; exception when others then v_shift := null; end;

  v_bus := nullif(p_payload->>'bus_id','')::uuid;
  v_job := nullif(trim(p_payload->>'job_ar'), '');

  v_code := 'E-NEW-' || substr(gen_random_uuid()::text, 1, 8);

  insert into people (code, name_ar, kind, job_ar, shift, bus_id, is_pending_hr)
  values (v_code, v_name, v_kind, v_job, v_shift, v_bus, true)
  returning id into v_id;

  if v_bus is not null then
    insert into bus_riders (bus_id, person_id, since, until)
    values (v_bus, v_id, current_date, null)
    on conflict (bus_id, person_id, since) do nothing;
  end if;

  return jsonb_build_object('ok', true, 'id', v_id, 'code', v_code);
exception when others then
  return jsonb_build_object('ok', false, 'error', sqlerrm);
end $$;

grant execute on function guard_add_worker(jsonb) to anon, authenticated;
