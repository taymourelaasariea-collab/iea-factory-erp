# Supabase

Schema and migrations for the Factory ERP database.

**Same schema runs test and production.** Only the data differs (empty vs. seeded vs. live).

## Layout

```
supabase/
├── README.md                              This file
├── migrations/
│   └── 20261224120000_init.sql            Initial schema: types, tables, indexes, functions, RLS
├── seed.sql                               Seed data: lookup tables + reference event codes
├── erd.md                                 ERD as Mermaid (renders on GitHub)
└── erd.dbml                               Same ERD in DBML (paste into dbdiagram.io)
```

## How to apply

### Option A — Supabase Dashboard (fastest, one env at a time)

1. Open the Supabase project → **SQL Editor** → **New query**.
2. Paste the contents of `migrations/20261224120000_init.sql`. Run.
3. Paste the contents of `seed.sql`. Run.
4. Verify tables exist in **Table Editor**.

Repeat for each environment (dev project, staging project, prod project).

### Option B — Supabase CLI (preferred once there's more than one migration)

```bash
# one-time: link local repo to a Supabase project
supabase link --project-ref <your-project-ref>

# apply all migrations + seed
supabase db push

# or reset the remote DB to match migrations + seed (DESTRUCTIVE)
supabase db reset --linked
```

Requires `supabase` CLI installed locally. Not needed for the first setup; Option A is fine.

## Environments

| Env | Supabase project | How to deploy |
|---|---|---|
| **test** | separate Supabase project with same schema | apply migrations + seed; data is throwaway |
| **production** | separate Supabase project | apply migrations + seed; real data flows in via the apps |

The app reads `SUPABASE_URL` + `SUPABASE_ANON_KEY` from environment. Netlify wires these per-deploy (preview vs. prod).

**Never run `supabase db reset` against production.**

## Design notes

- **Append-only events table.** Nothing is ever deleted. "Undo" is a new row with `cancels_event_id` pointing at the original. Both rows remain.
- **Server time is authoritative.** Events store both `at_server` (DB `now()`) and `at_device` (client clock) so clock drift is auditable.
- **Row-Level Security** is on for every table. Read scoping follows the visibility rules: GM/HR see all, dept managers see their dept, guard sees what they need to perform the job, nobody but GM/HR/sales/accounts sees money columns.
- **People, buses, lookups** are maintained via HR/GM write access. They are NOT seeded from the hand-typed arrays in `apps/gate/app.js` yet — that migration happens next (see task #4).
- **Events have a FK to `event_codes`.** Adding a new event type = INSERT into `event_codes`, no schema migration. Routing (who gets alerted) is a column on that table.

## What's NOT in here yet

- Views that compute `attendance_today`, `late_this_shift`, `inside_now` from the events stream. Added in a follow-up migration after the attendance dashboard wiring (task #8) clarifies what shapes are needed.
- Mixer / production-manager / warehouse tables. This pilot is gate + attendance only. Those come in a later migration keyed off the same `people` and `events` tables.
- Materialized views for monthly KPIs — premature until we have a month of real data.

## Mapping back to the audit

- Table-by-table rationale lives in `docs/gate-explained-2026-12-24.md` §6.
- Event-code source-of-truth lives in `docs/gate-audit-2026-12-24.md` §4 — every code in `event_codes` seed must correspond to a call site in the gate app.
