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
│   └── 20261224120000_init.sql            Initial schema: types, tables, indexes, functions, RLS
├── seed-data/                             JSON seed files (single source of truth for pilot data)
│   ├── README.md
│   ├── departments.json                   11 rows (hand-maintained)
│   ├── roles.json                         25 rows (hand-maintained)
│   ├── event_codes.json                   26 rows (hand-maintained)
│   ├── places.json                        21 rows (from xlsx importer)
│   ├── buses.json                         9 rows  (from xlsx importer)
│   ├── people.json                        124 rows (from xlsx importer; guards carry pin_plain)
│   └── bus_riders.json                    124 rows (from xlsx importer)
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

- **Append-only events table.** Nothing is ever deleted. "Undo" is a new row with `cancels_event_id` pointing at the original — the client inserts both rows. Both remain forever.
- **Server time is authoritative on insert.** `events.at_server` defaults to DB `now()`; the client also stamps `at_device` so clock drift is auditable.
- **Pilot RLS is light.** Two guardrails: lookup tables are read-only through authenticated access (seeds go through service_role), and `events.by_person_id` must equal `current_person_id()` on insert. Dept-level scoping and money-column hiding come back in a post-pilot hardening pass — see `design-notes.md §5` for which helper functions are deferred and why.
- **Only 2 Postgres functions in the pilot schema**: `current_person_id()` (used by RLS on events) and `validate_pin()` (guard login). Trigger `set_updated_at()` for the `updated_at` columns. Everything else lives in the client for now.
- **People, buses, lookups** are maintained via the Supabase service_role (SQL Editor / CLI / seed script). They are NOT seeded from the hand-typed arrays in `apps/gate/app.js` yet — that migration happens next (see task #4).
- **Events have a FK to `event_codes`.** Adding a new event type = INSERT into `event_codes`, no schema migration. Routing (who gets alerted) is a column on that table.

## What's NOT in here yet

- Views that compute `attendance_today`, `late_this_shift`, `inside_now` from the events stream. Added in a follow-up migration after the attendance dashboard wiring (task #8) clarifies what shapes are needed.
- Mixer / production-manager / warehouse tables. This pilot is gate + attendance only. Those come in a later migration keyed off the same `people` and `events` tables.
- Materialized views for monthly KPIs — premature until we have a month of real data.

## Mapping back to the audit

- Table-by-table rationale lives in `docs/gate-explained-2026-12-24.md` §6.
- Event-code source-of-truth lives in `docs/gate-audit-2026-12-24.md` §4 — every code in `event_codes` seed must correspond to a call site in the gate app.
