# Security gate app (`SEC-5-GRD`)

One guard covers the staff gate and both truck gates. Source: [`apps/gate/`](../../apps/gate/). User guide: [Arabic](../user-guides/gate.md). History: [change log](../changelogs/gate.md).

**Status:** post-task-#12. All roster + lookup data is loaded from Supabase at mount. Nothing is baked into JS.

Seeded guard PINs: `45678` (رجب حامد), `56789` (رجب خليفة, substitute). Add `?nightShift=true` to the URL to try the night-shift variant.

## Screens

| `state.screen` | Purpose |
| --- | --- |
| `login`, `register` | PIN and phone binding |
| `home` | Counts inside, expected visitors, bus tiles |
| `bus` | Bus list, arrival, absentees, force majeure with proof, departure, overtime |
| `worker` | One person: arrival alone, permission out/back, leaving, shift change, file |
| `newW` | Register a new worker (writes to DB via `guard_add_worker` RPC) |
| `agency` | El Baraa agency: required, arrived, lateness |
| `visitor`, `vehicle` | Entry and exit, with companies/vehicles remembered from the DB books |
| `late` | Late buses, absentees, late individuals |
| `inside` | Everyone on site, for emergencies |
| `log` | Shift log with undo |

## Boot sequence (post task #12)

```
module load → IIFE
  │
  ├─ GUARDS, BUSES, WORKERS, SEC_HEAD, MGR are empty [] / '' placeholders
  │  All reference lists (V_BOOK, VH_BOOK, AG_KNOWN, V_ORGS, VH_KINDS, etc.) also empty
  │  Business constants (BUS_FINE_HOUR, GRACE, BRK_TOTAL, BASE.s, BASE.w, etc.)
  │  hold their original hardcoded defaults as fallback
  │
  └─ class GateApp { constructor } runs with the empty arrays
     → state.P = [], state.B = [], state.devices = []
     → state.rosterReady = false

componentDidMount() →
  Sink.onStatus subscribe
  loadRoster() async
    │
    ├─ 13 parallel GETs:
    │    buses, people, bus_riders (active),
    │    agency_roles, agency_workers,
    │    visitor_book, vehicle_book,
    │    visit_orgs, vehicle_kinds, material_kinds, gates,
    │    enum_options, app_settings
    │
    ├─ buildSettingsFromDb(app_settings)        ← overwrites BUS_FINE_HOUR etc.
    ├─ buildRosterFromDb(buses, people, riders) ← populates GUARDS/BUSES/WORKERS/SEC_HEAD
    ├─ buildRefDataFromDb(...rest)              ← populates V_BOOK/VH_BOOK/AG_KNOWN + enums
    │
    └─ setState({ P, B, devices, agKnown, vBook, vhBook, rosterReady: true })
         ↓
         renderVals() now exits its early-return guard,
         login screen (or home if session existed) renders

If loadRoster() fails:
  state.rosterError = '...'
  UI shows a full-screen "فشل تحميل الكشف" error with retry button
```

## `buildRosterFromDb` — shape mapping

Input rows → gate's historical shapes:

```
buses row                            BUSES entry
──────────────────────────────────── ────────────────────────────
{ id, code, name_ar, origin,         { id, code, name: name_ar,
  shift, is_self_transport,            from: origin,
  is_stay_at_factory, ...}             g: shift==='wafer' ? 'w' : 's',
                                       self: is_self_transport,
                                       stay: is_stay_at_factory,
                                       list: [ [name, job, '', shift, stopped?] ...],
                                       n, riders: [k, k, ...] }

people row + active bus_riders row   WORKERS entry
──────────────────────────────────── ────────────────────────────
{ id, code, name_ar, kind,           { k, bus, name, job,
  job_ar, shift, stopped_at,           place: '',
  bus_id }                             g, stopped, leave: '' }
```

Indices `k` and `bi` are **volatile per session**. Nothing persists the ordering. The gate only needs them to remain internally consistent during a single login — which they do, because `loadRoster` runs once on mount and once on login.

## `buildSettingsFromDb` — key mapping

Each `app_settings` row overwrites a module-level `var`:

| Key | Variable | Default fallback |
|---|---|---|
| `bus_fine_egp_per_hour` | `BUS_FINE_HOUR` | 1500 |
| `bus_grace_min` | `GRACE` | 5 |
| `bus_early_offset_min` | `BUS_EARLY` | 15 |
| `break_total_min` | `BRK_TOTAL` | 60 |
| `pray_min_each` | `PRAY_MIN` | 10 |
| `pray_count` | `PRAY_N` | 2 |
| `agency_wage_egp` | `AG_WAGE` | 400 |
| `agency_hours` | `AG_HOURS` | 12 |
| `seat_div` | `SEAT_DIV` | 14 |
| `undo_window_sec` | `UNDO_MS` (× 1000) | 180s |
| `departure_nocheck_min` | `DEP_NOCHK` | 30 |
| `departure_cutoff_min` | `DEP_CUT` | 60 |
| `shift_length_min` | `SHIFT_LEN` | 720 |
| `shift_plain_start_min` | `BASE.s` | 450 (7:30) |
| `shift_wafer_start_min` | `BASE.w` | 420 (7:00) |

Admin edits one of these → gate picks it up on next hard refresh.

## Login + session

Login path uses `Sink.validatePin(pin)` which POSTs to `app_login` RPC. Returned `{ token, ... }` gets stored in `localStorage['iea_sink_session_v2']` via `Sink.setSession`. All subsequent fetches include `x-app-session-token` header — gate-side RLS policies verify it.

Session TTL: 12h (longer than attendance/admin because one shift = 12h).

On refresh:
1. `Sink.currentSession()` returns the stored session. The admin and attendance apps share the same storage key, so it may belong to a manager.
2. `guardIndexFor(session)` accepts it only if `appRole` is `guard`, it hasn't expired, and its `personId` is on the guard roster. Anything else leaves the gate on the PIN screen (a manager's session is kept for the other apps).
3. If accepted, gate skips login + calls `hydrateState()` which fetches today's `v_events_today` and replays them into `state.P` / `state.B` / `state.agToday` / `state.visitors` / `state.vehicles`.
4. Guard resumes at the home screen with today's state intact.

`app_login` accepts manager PINs too, so the gate applies the same check after login and refuses non-guards ("الرقم ده مش لفرد أمن"). That unused session is deleted from the server.

`مش أنا · خروج` calls `Sink.signOut()`: the device forgets the session at once, and the server row is deleted after entries still being sent have settled. A session that expires while the gate is open sends the guard back to the PIN screen.

## Undo

Each `commit()` stores the state before and after. For `UNDO_MS` milliseconds (3 min by default), any entry can be cancelled. `revert3()` compares before, after and current: restores only what that entry changed, refuses if a later entry touched the same field. The entry stays in the log, struck through. Cancellation also writes an `EVT-CANCEL` row pointing at the original event's id.

## + New worker flow

Replaced in task #12 sub-batch 12E:

- Guard taps "+ عامل جديد" → fills name, job, shift, ID photo flag.
- Save does two things:
  1. Optimistic local update (pushes to `WORKERS` + `BUSES[nb].riders`, grows `state.P`). UI reacts immediately.
  2. Fires `Sink.rpc('guard_add_worker', { p_payload: {...} })` which creates the `people` row + `bus_riders` row server-side. The row gets `is_pending_hr = true` so admin sees "مش معتمد من HR" chip.
- On RPC success, the local worker is patched with the real `id` + `code` so subsequent event payloads carry stable identifiers.
- On RPC failure, a toast warns the guard that the local entry didn't persist.

## State machine

`state.P` holds the per-worker status: `'out'` (hasn't arrived), `'in'` (inside), `'tout'` (out with permission, kind = `'بريك' | 'صلاة' | 'راحة استثنائية' | 'خروج بإذن'`), `absent: true`. `state.B` holds per-bus `{arr, confirmed, left}`. Both indexed by position in their respective arrays.

## Offline overlay

Same red banner + full-screen dim as admin and attendance. Driven by `Sink.onStatus('offline')`. Blocks interactions until connectivity returns.

## Known gaps (post-pilot)

1. **`place` is empty** on all workers (the old hardcoded array had it; `people` table doesn't). Drives the person-card display and supervisor lookup fallback. Deferred to admin v2 via `people_places`.
2. **`V_HOSTS`** (visitor-host dropdown) still hardcoded. No DB-backed host list.
3. **`MISSED_BUS`** sentinel string still hardcoded.
4. **Index volatility**: if a worker is added via admin mid-shift, the guard's current session won't see them until refresh. All index-keyed state (`state.P`) survives correctly because loadRoster doesn't run again until next mount.
