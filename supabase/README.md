# Supabase

Schema and migrations for the Factory ERP database.

**Same schema runs test and production.** Only the data differs (empty vs. seeded vs. live).

## Layout

```
supabase/
├── README.md                              This file
├── SETUP.md                               Step-by-step first-run walkthrough
├── design-notes.md                        Rationale for non-obvious schema choices
├── migrations/
│   ├── 20261224120000_init.sql            Initial schema: types, tables, indexes, legacy guard_sessions, baseline RLS
│   ├── 20261225120000_attendance_views.sql  11 views + person_card() RPC for attendance dashboard (task #8)
│   ├── 20261226120000_pilot_auth.sql      app_sessions + app_login/logout/current/extend RPCs + rewritten RLS (task #9)
│   ├── 20261226130000_dynamic_data.sql    7 reference tables (gates, agency_roles, enum_options, app_settings, …) + guard_add_worker RPC (task #12)
│   ├── 20261226140000_hardening.sql      bus_riders one-active index; app_sessions RLS; manager_set_person_pin with raise+revoke; pin_hash note (task #11)
│   ├── 20261226150000_gate_batch_a_data.sql  4 new event codes (yard/visa) — gate Batch A
│   └── 20261226160000_visa_exemptions.sql   visa_exemptions table + RLS + migrate from app_settings string
├── seed-data/                             JSON seed files (single source of truth for pilot data)
│   ├── README.md
│   ├── departments.json                   11 rows (hand-maintained)
│   ├── roles.json                         25 rows (hand-maintained)
│   ├── event_codes.json                   26 rows (hand-maintained)
│   ├── places.json                        21 rows (from xlsx importer)
│   ├── buses.json                         9 rows  (from xlsx importer)
│   ├── people.json                        124 rows (from xlsx importer; guards + manager carry pin_plain)
│   ├── bus_riders.json                    124 rows (from xlsx importer)
│   ├── agency_workers.json                11 rows (gate's historical AG_KNOWN list)
│   ├── visitor_book.json                  5 rows  (gate's historical V_BOOK)
│   ├── vehicle_book.json                  6 rows  (gate's historical VH_BOOK)
│   ├── agency_roles.json                  3 rows  (task #12)
│   ├── visit_orgs.json                    7 rows  (task #12)
│   ├── vehicle_kinds.json                 5 rows  (task #12)
│   ├── material_kinds.json                8 rows  (task #12)
│   ├── gates.json                         2 rows  (task #12)
│   ├── enum_options.json                  23 rows across 5 categories (task #12)
│   └── app_settings.json                  15 business constants (fines, grace, break, shift) (task #12)
├── seed-review/
│   └── seed-for-review.xlsx               Manager-facing review workbook
├── erd.md                                 ERD as Mermaid (renders on GitHub)
└── erd.dbml                               Same ERD in DBML (paste into dbdiagram.io)
```

Seeding scripts live under `scripts/` at the repo root:
- `scripts/export_seed_for_review.py` — generate the review xlsx from hand-typed arrays
- `scripts/import_from_review.py` — read the (possibly edited) xlsx, emit JSON seed files
- `scripts/apply_seed.mjs` — upload all JSON seeds to Supabase, resolve FKs by code, hash guard PINs
- `scripts/apply_data.mjs` — generic one-off uploader for any table + JSON file

## How to apply

**First time:** follow `supabase/SETUP.md` — step-by-step walkthrough from zero to a working project (~15 min).

Two-step setup:
1. Apply the migration once via Supabase SQL Editor (DDL — tables, functions, RLS).
2. Run `node scripts/apply_seed.mjs` with service_role env vars (all data).

**Day-to-day:**
- Edit a JSON in `seed-data/`, run `node scripts/apply_seed.mjs` → upsert in place.
- Edit the migration SQL, paste the new migration into SQL Editor.

**Once we have ≥2 migrations** we switch to the Supabase CLI (`supabase link` + `supabase db push`). Not needed yet.

## Environments

| Env | Supabase project | How to deploy |
|---|---|---|
| **test** | separate Supabase project with same schema | apply migrations + seed; data is throwaway |
| **production** | separate Supabase project | apply migrations + seed; real data flows in via the apps |

The app reads `SUPABASE_URL` + `SUPABASE_ANON_KEY` from environment. Netlify wires these per-deploy (preview vs. prod).

**Never run `supabase db reset` against production.**

## Design notes

- **Append-only events table.** Guards can only INSERT; UPDATE + DELETE require a manager session. "Undo" from the gate is a new `EVT-CANCEL` row with `cancels_event_id`. Manager hard-delete leaves no trace (accepted pilot trade-off; audit table in task #11).
- **Server time is authoritative on insert.** `events.at_server` defaults to DB `now()`; the client stamps `at_device` so clock drift is auditable.
- **RLS gates writes by session token** (task #9). Every write policy calls `app_current_role()` which looks up `x-app-session-token` in `app_sessions`. Anon has SELECT only; guards can INSERT events + reference books; managers have full CRUD across everything.
- **DB-first reference data** (task #12). All gate pickers, business constants, and lookup lists live in Supabase tables, not JS. Admin edits propagate on gate's next refresh.
- **Postgres functions in the live schema:**
  - Auth: `app_login`, `app_logout`, `app_current_session`, `app_current_role`, `app_extend`, `app_session_ttl`, `app_request_token`, `set_person_pin`.
  - Gate ops: `guard_add_worker` (SECURITY DEFINER create-person for the "+ new worker" flow).
  - Dashboard: `person_card` (RPC returning jsonb drill-in).
  - Legacy: `validate_pin` + `current_person_id` — retained but unused by apps post-task-#9. Scheduled for removal in task #11.
  - Trigger: `set_updated_at()` on tables with `updated_at`.
- **Events have a FK to `event_codes`.** Adding a new event type = INSERT into `event_codes`, no schema migration. Routing (who gets alerted) is a column on that table.

## What's NOT in here yet

- Mixer / production-manager / warehouse tables. This pilot is gate + attendance + admin. Those come in a later migration keyed off the same `people` and `events` tables.
- Materialized views for monthly KPIs — premature until we have a month of real data.
- Admin-write audit table (task #11).
- Session cleanup cron for expired `app_sessions` rows (task #11).

## Mapping back to the audit

- Table-by-table rationale lives in `docs/gate-explained-2026-12-24.md` §6.
- Event-code source-of-truth lives in `docs/gate-audit-2026-12-24.md` §4 — every code in `event_codes` seed must correspond to a call site in the gate app.
