# Authentication — how people log in

**Audience:** owner, HR, operations. Non-technical.
**Companion:** `docs/auth/implementation.md` (for developers).
**Status:** pilot. Task #9 is complete — PIN-based login + RLS enforcement is shipped. Hardening roadmap in §5.

---

## 1. The three kinds of users

| User | Example | Where they log in |
|---|---|---|
| **Guard** | رجب حامد (and his substitute رجب خليفة) | The gate phone, with a 5-digit PIN |
| **Manager** | تيمور (pilot admin), and anyone HR adds with `kind='manager'` | The admin and attendance apps, same 5-digit PIN mechanism |
| **Everyone else** | Workers, agency labour, visitors, truck drivers | **Do not log in.** They're subjects of what the guard records, not users of the system |

---

## 2. What we have today — the pilot

### For the guard

- Gate phone opens the app. First screen is a 5-digit PIN pad.
- Each guard has their own PIN (seeded: رجب حامد = `45678`, رجب خليفة = `56789`).
- PIN is bcrypt-hashed in `people.pin_hash` — the plain text never lives in app code or localStorage.
- Login goes through the `app_login(pin)` RPC, which looks up the hash + inserts a session row into `app_sessions` + returns a token.
- The gate app sends that token in the `x-app-session-token` header on every subsequent request. RLS policies check it to decide what the guard can do (INSERT on `events`, `agency_workers`, `visitor_book`, `vehicle_book` — nothing else).
- Session TTL for guards: **12 hours** (one full shift + buffer). Session renews on every action.
- Each event the guard logs carries `by_person_id = guard.id` — forensic trail is intact.
- Substitute-guard flow: when the sub-guard logs in, an `EVT-SEC-SUB` event is emitted so GM/HR are notified. (Note: in the current post-task-#9 code the auto-emit from the server is a known gap — see §5.)

### For managers

- Attendance and admin apps both have the same PIN pad as the gate.
- Any `people` row with `kind='manager'` and a `pin_hash` can log in.
- Guards typing their PIN into the admin/attendance screens are rejected (`appRole !== 'manager'`) — the orphan server session is cleaned up automatically.
- Session TTL for managers: **8 hours**, rolling (renews on every edit).
- Session is shared across apps: one PIN entry logs you into admin + attendance (and gate too, if the role fits). The token lives in `localStorage` under `iea_sink_session_v2`.
- Logout button in the header clears the local token and fires `app_logout` to delete the server row.

### For workers, agency, visitors, trucks

They never log in. They appear in the system because the guard records their arrivals, departures, movements. None of them has a PIN or account.

---

## 3. What the current setup protects against

| Threat | Protection |
|---|---|
| Random person on the street guessing a PIN | 100,000 combinations; wrong PIN rejected server-side with no retry help |
| Reading the PIN out of the app's code | PINs only exist as bcrypt hashes in `people.pin_hash` |
| Anon trying to insert an event without login | RLS denies (`events_insert` policy requires `app_current_role() IN ('guard','manager')`) |
| Anon trying to edit/delete anything | RLS denies — anon has SELECT only |
| Guard trying to edit `people`, `buses`, `app_settings` etc. | RLS denies — guard app_role has INSERT on events + the three books only |
| Someone editing the past to cover tracks (gate side) | Gate can't UPDATE or DELETE events. Corrections appear as new rows or via admin. |
| Expired session reused | `app_sessions.expires_at` check in every RLS lookup returns NULL for expired tokens → policy fails |
| Soft-deleted person logging in | `app_login` filters `deleted_at is null` — their PIN is instantly dead |

---

## 4. What the current setup does NOT protect against — and why

1. **Manager hard-deletes.** By design, managers can DELETE rows from `events` (and other tables). There's no audit log of who did what through admin. Acceptable because pilot has one manager (تيمور); the admin v2 roadmap adds an audit table.
2. **Session-token theft via XSS.** Tokens live in `localStorage`. An XSS vulnerability would let an attacker steal them. The pilot has no user-generated content, a trusted network, and no public exposure — threat ruled minor. Real apps would use httpOnly cookies.
3. **One manager tier.** The `manager` app-role is binary: you're either a manager (full CRUD) or you're not. No separation between "HR manager can edit people" and "operations manager can edit buses." Fine for pilot (one manager); admin v2 adds role granularity.
4. **No rate-limiting on PIN attempts.** Wrong PIN just returns `{ok: false, error: 'pin_invalid'}`. Someone could script 100,000 guesses. Acceptable for the pilot's threat model (factory LAN, no internet exposure); admin v2 adds throttling.
5. **Clock skew.** `expires_at` is server-side time; client-side `expiresAt` display is approximate. A browser with a wildly wrong clock could believe it's still logged in briefly after expiry. The actual RLS check still rejects writes server-side.

---

## 5. Hardening roadmap (task #11)

Deferred until post-pilot:

- **Audit table for admin writes.** Every UPDATE/DELETE on admin-accessible tables gets a row in `admin_audit` with `{who, when, table, row_id, action, diff}`.
- **Role granularity.** New table `app_role_grants` mapping `person_id → table → actions`. Admin UI exposes it.
- **Rate-limiting + lockout.** 3 wrong PINs in 5 minutes → 10-minute lockout per person.
- **Substitute-guard auto-event.** Re-add `EVT-SEC-SUB` emission inside `app_login` for guards with `role_code = 'SEC-5-GRD-SUB'`.
- **Session cleanup cron.** Nightly delete of expired `app_sessions` rows. Currently they're never purged (not a security issue, just bloat).
- **httpOnly session cookies.** Replace localStorage with secure-cookie-based session management.

---

## 6. What to do if…

| Situation | What to do |
|---|---|
| **Guard forgot PIN** | Manager opens admin → People → guard's row → "غيّر الـ PIN" → type new 5 digits → save. Old PIN dies instantly. Guard logs in with the new one. |
| **Substitute hasn't been added** | Same flow: admin → People → "+ ضيف شخص" → fill fields with `kind='guard'` and `role_code='SEC-5-GRD-SUB'` → set PIN. Gate picks up the new guard on next refresh. |
| **Suspicion the anon key has leaked** | Rotate the key in Supabase Dashboard → update `.env` + each app's `apps/shared/env.js` → redeploy. Anon-level damage is bounded to SELECT on views anyway. |
| **A manager says "I didn't do that"** | Check the event's `by_person_id`. For events created via admin, `by_person_id = manager.id` (taymour). No further granularity until the audit table ships (§5). |
| **Guard disputes an event they just logged** | 3-minute undo on the gate handles it. After that, admin opens the event and either adds a narrative correction or hard-deletes. |
| **Lost admin session after 8h** | Manager types their PIN again on `/admin/` or `/attendance/`. No password recovery needed. |

---

## 7. Quick reference

| Question | Answer |
|---|---|
| How do guards log in? | 5-digit PIN on the gate phone → `app_login` RPC → token in `app_sessions` → 12h TTL |
| How do managers log in? | Same PIN flow, different TTL (8h), different RLS permissions |
| Are PINs stored safely? | Yes, one-way bcrypt in `people.pin_hash`; set via `set_person_pin(code, plain)` RPC |
| Can two people share one PIN? | No. Each PIN maps to one `people` row. (Technically the hash lookup returns the first match, but code enforces uniqueness in practice.) |
| What stops anon from writing? | Every write policy requires `app_current_role() IN ('guard','manager')` — anon's lookup returns NULL |
| Can we tell who did what? | Yes — `events.by_person_id` is required; admin app writes as the logged-in manager |
| What does "EVT-SEC-SUB" mean? | Substitute guard logged in. Emission is currently manual/absent; §5 restores it. |

---

## 8. Where things live

- **PIN hashes** — `people.pin_hash` (bcrypt).
- **Login RPC** — `app_login(pin)` in `supabase/migrations/20261226120000_pilot_auth.sql`.
- **Session rows** — `app_sessions` table.
- **Role check used by RLS** — `app_current_role()` function.
- **Token transport** — `x-app-session-token` HTTP header, forwarded by PostgREST into Postgres GUC `request.headers`.
- **Client session storage** — `localStorage` key `iea_sink_session_v2`.
- **This document** — stakeholder-facing. Developer reference lives at `docs/auth/implementation.md`.
