# Authentication — implementation

**Audience:** developers.
**Companion:** `docs/auth/README.md` (stakeholder-facing).
**Status:** pilot profile. Shipped in task #9; hardening tracked in task #11.

Pairs with:
- `supabase/migrations/20261224120000_init.sql` — base schema + guard_sessions (legacy)
- `supabase/migrations/20261226120000_pilot_auth.sql` — current auth (app_sessions + RPCs + RLS)
- `supabase/migrations/20261226130000_dynamic_data.sql` — `guard_add_worker` RPC
- `apps/shared/sink.js` — client-side session + HTTP

---

## 1. Component inventory

| Piece | Where | Responsibility |
|---|---|---|
| `app_sessions` table | `20261226120000_pilot_auth.sql` | One row per active login. Columns: `token` (PK), `person_id`, `app_role` ('guard' or 'manager'), `expires_at`, `created_at`, `last_seen_at`. |
| `app_login(pin)` | Postgres function, `SECURITY DEFINER` | Bcrypt-check PIN against `people.pin_hash`. Filters `deleted_at is null`. Maps `people.kind` → `app_role`. Generates token = `gen_random_uuid()::text`. Inserts into `app_sessions` with TTL (8h for manager, 12h for guard). Returns `{ok, token, app_role, person_id, name_ar, expires_at}`. |
| `app_current_session()` | Postgres function, `SECURITY DEFINER`, `STABLE` | Reads `x-app-session-token` from `current_setting('request.headers')`. Returns the session's `{person_id, app_role, name_ar, expires_at}` or `{ok: false}`. |
| `app_current_role()` | Postgres function, `SECURITY DEFINER`, `STABLE` | Convenience: returns `'guard'` / `'manager'` / `null`. Called by every write-policy. |
| `app_logout()` | Postgres function, `SECURITY DEFINER` | Deletes the session row matching the request header's token. |
| `app_extend()` | Postgres function, `SECURITY DEFINER` | Bumps `expires_at` + `last_seen_at` on the current session. Returns new `expires_at`. |
| `app_session_ttl(role)` | Postgres function, `IMMUTABLE` | Returns `interval '8 hours'` for manager, `interval '12 hours'` for guard. |
| `set_person_pin(code, plain)` | Postgres function, `SECURITY DEFINER` | Called from admin's PIN-change flow. Updates `people.pin_hash = crypt(plain, gen_salt('bf'))`. Granted to service_role only on insert; admin UI reaches it via the RLS-enforced manager flow. |
| `guard_add_worker(payload)` | Postgres function, `SECURITY DEFINER` | Lets the gate's "+ new worker" flow insert a `people` row + optional `bus_riders` row without granting guards direct INSERT on those tables. |
| `Sink.validatePin(pin)` | `apps/shared/sink.js` | Wrapper around `app_login` RPC. Returns `{ok, sessionId=token, personId, nameAr, appRole, expiresAt, isSubstitute:false}`. |
| `Sink.setSession(r)` / `Sink.currentSession()` / `Sink.clearSession()` | `apps/shared/sink.js` | Stores the full result in `localStorage['iea_sink_session_v2']`. |
| `headers()` (internal) | `apps/shared/sink.js` | Adds `x-app-session-token: <token>` to every outgoing request if a session exists. |

---

## 2. Login flow

```
┌──────────────┐                                              ┌─────────────────────┐
│ Gate / Admin │                                              │      Supabase       │
│  Attendance  │                                              │   (PostgREST + DB)  │
└──────┬───────┘                                              └──────────┬──────────┘
       │                                                                 │
       │  Guard/manager types PIN "12345" on the pad                     │
       │                                                                 │
       │  Sink.validatePin('12345')                                      │
       │  → POST /rest/v1/rpc/app_login                                  │
       │    headers: apikey=ANON, Authorization=Bearer ANON              │
       │    body: { pin: '12345' }                                       │
       ├────────────────────────────────────────────────────────────────▶│
       │                                                                 │
       │                     app_login() executes:                       │
       │                     1. SELECT * FROM people                     │
       │                        WHERE pin_hash IS NOT NULL               │
       │                          AND deleted_at IS NULL                 │
       │                          AND pin_hash = crypt($1, pin_hash)     │
       │                     2. derive app_role from .kind               │
       │                     3. INSERT INTO app_sessions                 │
       │                     4. RETURN JSONB                             │
       │                                                                 │
       │  200 OK { ok:true, token, app_role, person_id, name_ar, ... }   │
       │◀────────────────────────────────────────────────────────────────┤
       │                                                                 │
       │  Sink.setSession(result)                                        │
       │  → localStorage['iea_sink_session_v2'] = JSON                   │
       │                                                                 │
```

---

## 3. Authenticated write flow

```
┌──────────────┐                                              ┌─────────────────────┐
│ Gate / Admin │                                              │      Supabase       │
└──────┬───────┘                                              └──────────┬──────────┘
       │                                                                 │
       │  User action: tap "+ ضيف شخص" and save                          │
       │                                                                 │
       │  Sink.insert('people', row)                                     │
       │  → POST /rest/v1/people                                         │
       │    headers: x-app-session-token = <token>                       │
       │    body: {...}                                                  │
       ├────────────────────────────────────────────────────────────────▶│
       │                                                                 │
       │   PostgREST forwards the header to the DB request context.      │
       │   RLS policy `people_manager_write` fires:                      │
       │     USING (app_current_role() = 'manager')                      │
       │     WITH CHECK (app_current_role() = 'manager')                 │
       │                                                                 │
       │   app_current_role() internally:                                │
       │     SELECT app_role FROM app_sessions                           │
       │     WHERE token = <header token>                                │
       │       AND expires_at > now()                                    │
       │                                                                 │
       │   If returns 'manager' → policy passes → row inserts.           │
       │   If NULL or 'guard' → policy denies → 403.                     │
       │                                                                 │
       │  201 Created [row]                                              │
       │◀────────────────────────────────────────────────────────────────┤
```

---

## 4. RLS matrix (pilot state)

Policies live in:
- `20261224120000_init.sql` — base SELECT policies for lookup tables (anon read)
- `20261226120000_pilot_auth.sql` — the task #9 rewrite: write policies gated on `app_current_role()`
- `20261226130000_dynamic_data.sql` — RLS for the 7 new reference tables

### 4.1 Read access

**Anon** (no token) can SELECT:
- All lookup tables: `departments`, `places`, `roles`, `event_codes`, `buses`, `people` (excluding `pin_hash` — the column grant blocks it), `bus_riders`, `people_departments`, `people_places`, `agency_requirements`, `agency_workers`, `visitor_book`, `vehicle_book`.
- All views defined in `20261225120000_attendance_views.sql` (they inherit SELECT via SECURITY INVOKER).
- All reference tables added in task #12: `agency_roles`, `visit_orgs`, `vehicle_kinds`, `material_kinds`, `gates`, `enum_options`, `app_settings`.

**Authenticated** (same as anon, kept for forward-compat with real Supabase Auth): identical read access.

### 4.2 Write access

Every write policy follows one of these three shapes:

**Guard + manager can INSERT:**
```sql
create policy events_insert on events for insert to anon, authenticated
  with check (app_current_role() in ('guard', 'manager'));
```
Tables: `events`, `agency_workers`, `visitor_book`, `vehicle_book`.

**Manager only, full CRUD:**
```sql
create policy xxx_manager_write on <table> for all to anon, authenticated
  using (app_current_role() = 'manager')
  with check (app_current_role() = 'manager');
```
Tables: `people`, `buses`, `bus_riders`, `departments`, `places`, `roles`, `event_codes`, `people_departments`, `people_places`, `agency_requirements`, `agency_roles`, `visit_orgs`, `vehicle_kinds`, `material_kinds`, `gates`, `enum_options`, `app_settings`.

**Manager only, event UPDATE + DELETE** (separate from the insert policy):
```sql
create policy events_manager_update on events for update to anon, authenticated
  using (app_current_role() = 'manager')
  with check (app_current_role() = 'manager');
create policy events_manager_delete on events for delete to anon, authenticated
  using (app_current_role() = 'manager');
```

**Session table** (`app_sessions`): no direct CRUD granted to anon or authenticated. Only touched via the SECURITY DEFINER RPCs (`app_login`, `app_logout`, `app_extend`).

### 4.3 What anon can NOT do

- INSERT anything (every INSERT policy demands `app_current_role() IN ('guard','manager')`).
- UPDATE anything.
- DELETE anything.
- SELECT from `app_sessions` or `guard_sessions` directly.

If someone pastes the anon key into a `fetch` and tries to write, they get 403.

---

## 5. Session TTL + rolling expiry

| Role | TTL | Set in | Renewed by |
|---|---|---|---|
| guard | 12h | `app_session_ttl('guard')` | `Sink.rpc('app_extend')` after every gate event |
| manager | 8h | `app_session_ttl('manager')` | Admin app fires `app_extend` on every save/delete/create; attendance doesn't call it (reads don't need extension) |

The client-side countdown shown in the header (`XXس YYد`) ticks every 60 seconds based on `expiresAt` from state. Not authoritative — the real check runs server-side in `app_current_role()` on every policy evaluation.

Expired sessions linger in `app_sessions` forever (no cleanup cron). Inconsequential for pilot scale; task #11 adds a nightly `DELETE FROM app_sessions WHERE expires_at < now()`.

---

## 6. Trust model

| Assumption | Reality | If violated |
|---|---|---|
| Anon key is known publicly | It's in client JS — treat it as public | OK — anon has no write access |
| Session token is kept secret per client | Lives in `localStorage` — vulnerable to XSS | Attacker can impersonate that one user until session expires |
| Guard device fingerprint is stable | Not used in current auth flow (vestigial from pre-task-#9 flow) | Irrelevant — token is the sole auth artifact |
| `expires_at` can't be forged | True — stamped by `app_session_ttl(role) + now()` server-side | — |
| `people.pin_hash` stays inside the DB | Column is readable to anon via PostgREST unless explicitly revoked — **see §9 action item** | PIN hashes leak → offline bcrypt attack on short PINs becomes feasible |
| Two people can't share a PIN | Hash is unique per salt; `SELECT ... WHERE pin_hash = crypt($1, pin_hash) LIMIT 1` would match the first. In practice admin UI enforces uniqueness but DB doesn't. | Rare collision would log in whoever's row comes first |

---

## 7. Known gaps vs. production-grade auth

Catalogued here for task #11 scoping:

1. **No httpOnly session cookies.** Tokens in localStorage are XSS-vulnerable.
2. **No rate-limiting.** `app_login` happily accepts 100k attempts.
3. **No audit of admin writes.** UPDATE and DELETE on admin-accessible tables leave no trail beyond `events` itself.
4. **Substitute-guard auto-emit removed.** The old `validate_pin` RPC emitted `EVT-SEC-SUB` on sub-guard login; `app_login` does not. Needs re-adding inside the RPC.
5. **Session cleanup cron missing.** Expired rows accumulate.
6. **`people.pin_hash` SELECT grant.** Anon's SELECT on `people` currently includes `pin_hash` — need `REVOKE SELECT (pin_hash) ON people FROM anon` or a view-based access pattern.
7. **Role granularity.** Manager is binary. Real deployment needs HR vs. Ops vs. Owner tiers.
8. **No clock-skew protection.** Client reports expiry based on its own clock.

---

## 8. Migration order

The current auth stack was built on top of an earlier `guard_sessions` flow. Both coexist in the database:

- `guard_sessions` (table) + `validate_pin` (function) — created in `20261224120000_init.sql`. **Dead code post task #9** — no app uses them. Kept so dropping doesn't break any analytics running on the pilot's legacy data. Task #11 drops them.
- `app_sessions` + `app_login` / `app_logout` / `app_current_session` / `app_current_role` / `app_extend` — created in `20261226120000_pilot_auth.sql`. The active path.

The transition happened in task #9 batches:
- Batch 1: new table + seeds (taymour row + PIN).
- Batch 2: 4 RPCs.
- Batch 3: RLS rewrite + client migration in `sink.js`.

Idempotency: every DDL in the pilot_auth migration is `CREATE IF NOT EXISTS` / `CREATE OR REPLACE` / `DROP POLICY IF EXISTS … CREATE POLICY …`. Safe to re-paste.

---

## 9. Client surfaces

### 9.1 `sink.js` API summary (post task #9)

```js
Sink.configure({ url, anonKey, timeoutMs })
Sink.validatePin(pin)           // → { ok, token, appRole, personId, nameAr, expiresAt, ... }
Sink.setSession(result)         // persist to localStorage
Sink.currentSession()           // read from localStorage
Sink.clearSession()
Sink.log(code, payload, narrativeAr)   // POST /rest/v1/events, auto-fills by_person_id
Sink.upsert(table, row, onConflict)    // POST + Prefer: resolution=merge-duplicates
Sink.insert(table, row)                // POST (no merge semantics)
Sink.update(table, filter, patch, opts) // PATCH /rest/v1/<table>?<filter>; rejects (err.noRows) if 0 rows, unless opts.allowEmpty
Sink.remove(table, filter)             // DELETE /rest/v1/<table>?<filter>; rejects (err.noRows) if 0 rows
Sink.get(path)                         // GET /rest/v1/<path>
Sink.rpc(name, args)                   // POST /rest/v1/rpc/<name>
Sink.onStatus(cb)                      // subscribe to 'online'|'trying'|'offline'
```

All writes auto-attach `x-app-session-token` if `Sink.currentSession()` is set.

### 9.2 App-side state

Each client app keeps its own session-shaped state (`mgrSession` in admin/attendance; `screen` + implicit session in gate). All are populated from `Sink.currentSession()` on mount and updated on `setSession`/`clearSession` events.

---

## 10. Testing checklist

Smoke tests exercised by the 9G / 12H flows:

- Guard PIN logs in → event writes succeed → logout clears session.
- Manager PIN → admin CRUD succeeds.
- Anon fetch POST to `/rest/v1/events` → 403.
- Anon fetch SELECT from any view → 200.
- Soft-delete a person → their PIN rejects.
- Change a person's PIN → old PIN rejects, new PIN works.
- Session expiry after TTL → next write → 403; gate shows the offline overlay briefly then permits re-login.
- Cross-app session sharing: log in on admin → attendance shows logged in.
