# Authentication — implementation

**Audience:** developers.
**Companion:** `docs/auth/README.md` (stakeholder-facing).
**Status:** pilot profile. Hardening tracked in task #11.

Pairs with:
- `supabase/migrations/20261224120000_init.sql` — schema + RPC + RLS
- `supabase/design-notes.md` §4 — pilot RLS profile rationale
- `apps/shared/sink.js` — client-side session + HTTP

---

## 1. Current state — pilot

### 1.1 Components

| Piece | Where | Responsibility |
|---|---|---|
| `validate_pin(pin, device_fingerprint)` | Postgres function, `SECURITY DEFINER` | Bcrypt-check PIN against `people.pin_hash`, close prior session on same device, open new `guard_sessions` row, auto-emit `EVT-SEC-SUB` for substitutes, return `{ok, session_id, person_id, name_ar, is_substitute}` |
| `guard_sessions` table | Postgres | One row per login. `started_at = now()`, `ended_at = null` while open. Insert-only via `validate_pin` (SECURITY DEFINER bypasses RLS). |
| `people.pin_hash` column | Postgres | `crypt(pin, gen_salt('bf'))`. Never leaves the DB. |
| `Sink.validatePin(pin, fingerprint)` | `apps/shared/sink.js` | Thin wrapper that POSTs to `/rest/v1/rpc/validate_pin` using the anon key |
| `Sink.setSession(result)` | `apps/shared/sink.js` | Stores `{sessionId, personId, nameAr, isSubstitute}` in `localStorage['iea_sink_session_v1']` |
| `Sink.deviceFingerprint()` | `apps/shared/sink.js` | Returns `localStorage['iea_sink_device_v1']` (generates + stores a random UUID on first call) |

### 1.2 Flow — guard login

```
┌────────────┐                                                    ┌─────────────────┐
│  Gate app  │                                                    │    Supabase     │
└─────┬──────┘                                                    └────────┬────────┘
      │                                                                    │
      │  Guard types PIN "45678" on the pad                                │
      │                                                                    │
      │  Sink.validatePin('45678', Sink.deviceFingerprint())               │
      │  → POST /rest/v1/rpc/validate_pin                                  │
      │    headers: apikey = ANON_KEY, auth = Bearer ANON_KEY              │
      │    body: { pin: '45678', device_fingerprint: 'dev-abc123' }        │
      ├───────────────────────────────────────────────────────────────────▶│
      │                                                                    │
      │                     validate_pin() executes as SECURITY DEFINER:   │
      │                     1. crypt(pin, pin_hash) check                  │
      │                     2. UPDATE guard_sessions SET ended_at = now()  │
      │                        WHERE device_fingerprint = 'dev-abc123'     │
      │                        AND ended_at IS NULL                        │
      │                     3. INSERT guard_sessions (guard_id, ...)       │
      │                     4. if substitute → INSERT events (EVT-SEC-SUB) │
      │                                                                    │
      │  200 OK { ok: true, session_id, person_id, name_ar, is_substitute }│
      │◀───────────────────────────────────────────────────────────────────┤
      │                                                                    │
      │  Sink.setSession({ sessionId, personId, nameAr, isSubstitute })    │
      │  → localStorage['iea_sink_session_v1'] = JSON                      │
      │                                                                    │
```

### 1.3 Flow — guard logs an event

```
┌────────────┐                                                    ┌─────────────────┐
│  Gate app  │                                                    │    Supabase     │
└─────┬──────┘                                                    └────────┬────────┘
      │                                                                    │
      │  Guard taps "عربية الروبي وصلت"                                   │
      │                                                                    │
      │  Sink.log('EVT-BUS-ARR',                                           │
      │           { bus_id: 'BUS-RUBI', lateness_min: 2 },                 │
      │           'عربية الروبي وصلت متأخرة 2 د')                          │
      │  → POST /rest/v1/events                                            │
      │    body: {                                                         │
      │      code: 'EVT-BUS-ARR',                                          │
      │      by_person_id: <session.personId>,  ← client-trusted           │
      │      at_device: '2026-12-24T06:47:00Z',                            │
      │      payload: { bus_id, lateness_min },                            │
      │      narrative_ar: 'عربية الروبي وصلت متأخرة 2 د',                  │
      │      device_fingerprint: 'dev-abc123'                              │
      │    }                                                               │
      ├───────────────────────────────────────────────────────────────────▶│
      │                                                                    │
      │                     RLS check: events_insert allows anon (no check)│
      │                     Postgres stamps at_server = now()              │
      │                     Row inserted                                   │
      │                                                                    │
      │  201 Created [row]                                                 │
      │◀───────────────────────────────────────────────────────────────────┤
      │                                                                    │
```

### 1.4 RLS policies (pilot state)

```sql
-- in supabase/migrations/20261224120000_init.sql §13

create policy events_read   on events for select to anon, authenticated using (true);
create policy events_insert on events for insert to anon, authenticated with check (true);
```

**No `by_person_id = current_person_id()` check.** That check requires `auth.uid()` to resolve to a `people` row — which requires real Supabase Auth, which we're not using yet. Loosened for pilot; hardening in §3 below.

### 1.5 Helper function kept for RLS

Only one helper survives in the pilot schema:

```sql
create function current_person_id() returns uuid
language sql stable as $$
  select id from people where auth_user_id = auth.uid() limit 1
$$;
```

Returns `null` under anon access (no `auth.uid()`). Kept because task #11 restores policies that reference it; no reason to delete and re-add.

---

## 2. Trust model — what the pilot assumes

| Assumption | Reality check | If violated |
|---|---|---|
| Only one device has the gate URL | True by convention; not enforced | Attacker can forge events from any PC |
| Anon key is not public | In client JS; viewable by anyone who loads the URL | Same as above |
| PIN hashes stay in DB | Enforced by schema (column not readable from client) | Would need a separate DB breach |
| Server-side timestamps (`at_server`) can't be forged | True — stamped by Postgres on insert | — |
| `device_fingerprint` is semi-stable per device | Stored in localStorage; survives reload but reset on browser clear | Attacker can spoof it, but doesn't match the known gate fingerprint |

Minimum viable attack path: load the gate URL in any browser → open devtools → read `window.SUPABASE_URL` and `window.SUPABASE_ANON_KEY` → POST crafted events with any `by_person_id`. No special tools required. The protection is the URL not being public, nothing cryptographic.

---

## 3. Hardening roadmap — task #11

Three implementation options, ordered by preference.

### 3.1 Option A — custom JWT from `validate_pin` (recommended)

**Idea:** make `validate_pin` return a real Supabase-compatible JWT that includes the `person_id` as a custom claim. Client stores it as a bearer token. `auth.uid()` resolves correctly.

**Server-side changes:**

```sql
-- Add a new auth.users row linked to the person (one-time, during people seeding
-- or on first login), then validate_pin returns a JWT.
-- Needs GOTRUE_JWT_SECRET from Supabase dashboard → Settings → API → JWT Secret.

create or replace function validate_pin(pin text, device_fingerprint text default null)
returns jsonb
language plpgsql security definer as $$
declare
  p people%rowtype;
  token text;
begin
  select * into p from people where pin_hash = crypt(pin, pin_hash) limit 1;
  if p.id is null then return jsonb_build_object('ok', false, 'error', 'pin_invalid'); end if;
  if p.kind <> 'guard' then return jsonb_build_object('ok', false, 'error', 'not_a_guard'); end if;

  -- (session + EVT-SEC-SUB logic unchanged)

  -- Sign a JWT with person_id as sub + custom claim
  select sign(
    json_build_object(
      'sub', p.auth_user_id::text,
      'person_id', p.id::text,
      'role', 'authenticated',
      'exp', extract(epoch from (now() + interval '12 hours'))::int,
      'iat', extract(epoch from now())::int
    ),
    current_setting('app.jwt_secret')
  ) into token;

  return jsonb_build_object('ok', true, 'access_token', token, 'person_id', p.id, 'name_ar', p.name_ar);
end $$;
```

**Client-side changes:**

```js
// sink.js setSession also sets the token on the Supabase client
function setSession(s) {
  SESSION = s;
  CFG.authToken = s.accessToken;  // use this instead of anon key on writes
}

// headers() swaps Authorization header to bearer the JWT when logged in
function headers() {
  return {
    'Content-Type': 'application/json',
    'apikey': CFG.anonKey,
    'Authorization': 'Bearer ' + (CFG.authToken || CFG.anonKey),
    'Prefer': 'return=representation'
  };
}
```

**RLS changes:**

```sql
drop policy events_insert on events;
create policy events_insert_self on events for insert to authenticated
  with check (by_person_id = current_person_id());
```

**Effort:** ~1 day. **Risk:** low — standard pattern. **Dep:** access to `GOTRUE_JWT_SECRET`.

### 3.2 Option B — anonymous auth + people mapping

**Idea:** every gate device calls `supabase.auth.signInAnonymously()` on load, getting a real anonymous JWT. The `people.auth_user_id` column gets populated with that anon user's UUID during `validate_pin`. `current_person_id()` then resolves.

**Pros:** No JWT secret handling. Native Supabase pattern.
**Cons:** The link between "I am logged in as guard X" and "I am this anonymous user" is implicit — if the browser's anon user changes, the mapping breaks. Needs careful handling of `people.auth_user_id` lifecycle.

**Effort:** ~half a day. **Risk:** medium — edge cases around re-sign-in.

### 3.3 Option C — Edge Function proxy

**Idea:** instead of the client POSTing to `/rest/v1/events` directly, all writes go through a Supabase Edge Function (`POST /functions/v1/log-event`). The function accepts a `session_id` + event payload, verifies the session is still open in `guard_sessions`, and performs the INSERT with service_role. Clients never touch the `events` table directly.

**Pros:** Strongest isolation. Clients can't write arbitrary events because they can't reach the table.
**Cons:** Introduces a new deploy target (the function), new secret (service role), different latency profile.

**Effort:** ~1–2 days. **Risk:** medium — more moving parts.

### 3.4 Recommendation

Go with **Option A** when hardening. Supabase JWT is the standard, keeps the sink lightweight, and the cutover is a small server-side change + one client-side change + policy restore.

---

## 4. Migration & cutover checklist for task #11

When task #11 fires:

- [ ] Choose auth option (A / B / C). Default: A.
- [ ] Update `validate_pin()` to return a real auth token.
- [ ] Update `apps/shared/sink.js` to attach the token on every request.
- [ ] Populate `people.auth_user_id` for existing people (required before the new check works).
- [ ] Deploy migration that drops `events_insert` and adds `events_insert_self` back.
- [ ] Rotate the anon key (old key would still have anon write access during the transition — rotate after the migration deploys).
- [ ] Verify with a canary event: insert from an unauthenticated POST → must return 403.
- [ ] Verify with a legit event: log in via `validate_pin`, insert → must succeed.
- [ ] Add `people_id`-mismatch test: log in as guard A, try to insert `by_person_id = guard B` → must return 403.
- [ ] Add integration test to `tests/smoke.test.mjs` covering the three paths above.
- [ ] Update `docs/auth/README.md` §2 to reflect new login flow.
- [ ] Remove the pilot caveats from `docs/auth/README.md` §4 and `supabase/design-notes.md` §4.

---

## 5. Audit trail — how to investigate suspicious events

Every event row carries:

- `by_person_id` — who claims to have logged it
- `device_fingerprint` — browser-local UUID
- `at_device` — client's clock at tap time (not trusted)
- `at_server` — Postgres `now()` at insert (trusted)
- `payload` — event-specific data
- `cancels_event_id` — if this is an undo

Useful queries during an investigation:

```sql
-- All events from an unknown device
select id, code, by_person_id, at_server, payload
  from events
 where device_fingerprint = 'dev-suspicious';

-- Events claiming to be from a person during a time they weren't on shift
select e.id, e.code, e.at_server, e.payload
  from events e
  left join guard_sessions s
    on s.guard_id = e.by_person_id
   and s.started_at <= e.at_server
   and (s.ended_at is null or s.ended_at >= e.at_server)
 where e.by_person_id = '<person-uuid>'
   and s.id is null;  -- no open session covered this event's timestamp

-- Device fingerprints and the people who used them
select device_fingerprint, by_person_id, count(*)
  from events
 where at_server::date = current_date
 group by 1, 2
 order by 3 desc;

-- Substitute logins today
select e.at_server, e.payload
  from events e
 where e.code = 'EVT-SEC-SUB'
   and e.at_server::date = current_date;
```

---

## 6. Files owned by auth

- `supabase/migrations/20261224120000_init.sql` §11 (helper), §12 (RPC), §13 (RLS)
- `supabase/seed.sql` — `EVT-SEC-SUB`, `EVT-SEC-REG` seeds
- `apps/shared/sink.js` — session, fingerprint, validatePin, header plumbing
- `docs/auth/README.md` — stakeholder-facing
- `docs/auth/implementation.md` — this file
