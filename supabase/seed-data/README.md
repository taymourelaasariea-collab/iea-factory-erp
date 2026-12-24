# Seed data

JSON files consumed by `scripts/apply_seed.mjs` to populate the pilot Supabase project. **Single source of truth** — there's no `seed.sql` anymore. One command loads everything:

```bash
export SUPABASE_URL=https://xxxxxx.supabase.co
export SUPABASE_SERVICE_ROLE=eyJ...        # SECRET — never commit
node scripts/apply_seed.mjs
```

See `supabase/SETUP.md` for full setup instructions.

---

## Files

| File | Table | Rows | FK handling |
|---|---|---|---|
| `departments.json` | `departments` | 11 | — |
| `roles.json` | `roles` | 25 | — |
| `event_codes.json` | `event_codes` | 26 | — |
| `places.json` | `places` | 21 | `department_code` → resolved by orchestrator |
| `buses.json` | `buses` | 9 | — |
| `people.json` | `people` | 124 | `bus_code` → resolved; `pin_plain` (2 guards) → set via RPC |
| `bus_riders.json` | `bus_riders` | 124 | `person_code` + `bus_code` → both resolved |

Not stored as static files (computed at runtime):
- `agency_requirements` — today's row for each role, built by `apply_seed.mjs` from a hard-coded default (8/3/0). The guard adjusts these from the app during the day.

Not seeded at all:
- `visitor_book`, `vehicle_book`, `agency_workers` — recognition registries. Populate themselves from live usage.
- `guard_sessions`, `events` — operational tables. Written by `validate_pin` RPC and the gate app.

---

## Regenerating from the review xlsx

The four "variable" files (`places.json`, `buses.json`, `people.json`, `bus_riders.json`) come from `supabase/seed-review/seed-for-review.xlsx`. When the manager edits the xlsx:

```bash
python3 scripts/import_from_review.py        # rewrites 4 JSON files
node scripts/apply_seed.mjs                  # re-uploads (upsert in place)
```

The three "stable" files (`departments.json`, `roles.json`, `event_codes.json`) are hand-maintained — they rarely change. Edit them directly here, commit.

---

## FK resolution

Three of the JSONs use business keys instead of UUIDs so the files stay human-readable and git-diffable:

- `places.json` has `department_code: "PRD"` (not a UUID). `apply_seed.mjs` queries `departments` after uploading them, builds a `code → id` map, then maps `department_code → department_id` before uploading places.
- `people.json` has `bus_code: "BUS-RUBI"`. Same pattern: buses uploaded first, map built, people uploaded with resolved `bus_id`.
- `bus_riders.json` has both `person_code` and `bus_code`. Resolved against both maps.

Downside: if a `code` doesn't exist, that row is silently skipped (with a warning for `bus_riders`). Not a problem in practice because the importer only emits codes that exist in the same batch.

---

## Guard PINs

`people.json` carries a `pin_plain` field for guards only (2 rows today). The orchestrator:

1. Strips `pin_plain` from the row before uploading to `people` (the table doesn't have that column).
2. After uploading, calls `set_person_pin(person_code, pin_plain)` RPC for each guard.
3. The RPC hashes with bcrypt (`crypt(pin, gen_salt('bf'))`) and stores in `people.pin_hash`.

PINs never travel through the HTTP response. They're in the local `people.json` file until deleted. **Do not commit `people.json` with real PINs** — or rotate PINs immediately after a committed seed. The `.gitignore` setup for this is pending (see task #11); for now, be mindful.

---

## Security

- `SUPABASE_SERVICE_ROLE` bypasses RLS. Needed because lookup tables (`departments`, `roles`, `event_codes`) are read-only for anon/authenticated and only service_role can INSERT.
- Never commit this key. Never share it. Never put it in a client.
- Rotate it via Supabase Dashboard → Settings → API → Reset if leaked.
