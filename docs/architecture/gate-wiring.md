# Gate App ↔ Supabase — Wiring Explained

**For:** anyone who needs to understand how the gate app talks to the database, without reading the code. Pair with `docs/gate-explained-2026-12-24.md` (how the gate works) and `docs/gate-audit-2026-12-24.md` (what the code looks like).

**Status:** implemented on branch `feat/pilot`, task #7.

---

## 1. What changed in one paragraph

Before this change, the gate app lived entirely in the browser. The guard tapped buttons, state updated on screen, and when they closed the tab or reloaded, everything disappeared. It was a demo. **Now, every meaningful tap also tells Supabase.** The guard sees no difference — same screens, same buttons, same instant feedback — but a background process posts each action to the database. If the guard says "bus arrived" at 6:47, a row lands in the `events` table a second or two later. HR and the dashboard can see it.

That's the whole thing. Everything below explains the shape of this.

---

## 2. A day in the life — Rajab arrives at 6:30

Follow Rajab (رجب حامد, the regular guard) through a normal morning. At each step, note what the guard sees vs what Supabase sees.

### 2.1 Rajab unlocks the phone

**What Rajab sees:** the gate app's PIN pad.

**What Supabase sees:** nothing yet. The app isn't logged in.

### 2.2 Rajab types `45678`

**What Rajab sees:** a brief *"بتتأكد..."* toast, then home screen.

**What Supabase sees:**
- A request hit the database saying "please validate this PIN against people whose pin_hash matches, and if valid, open a session."
- Supabase found Rajab in the `people` table, confirmed the hash, inserted a row in `guard_sessions` with his id and the current time.
- Since Rajab isn't the substitute, no extra event fires.

Had the substitute (رجب خليفة, `56789`) logged in instead, the same function would have **also** inserted an `EVT-SEC-SUB` event — which routes an alert to GM, HR, and Rajab.

### 2.3 The Rubi bus arrives at 6:47 (2 minutes late)

Rajab taps "عربية الروبي" → "عربية وصلت".

**What Rajab sees:**
- Status pill on the bus tile goes from grey ("ميعادها 6:45") to yellow ("وصلت 6:47 · علّم الغياب").
- A toast at the top: *"عربية الروبي وصلت متأخرة 2 د..."*.
- An "إلغاء" (undo) button next to the toast, active for 3 minutes.

**What Supabase sees:**
- One new row in `events` with:
  - code: `EVT-BUS-ARR`
  - payload: *"bus: الروبي / BUS-RUBI, due 6:45, arrived 6:47, lateness 2 min, fine 50 EGP"*
  - who did it: Rajab's id
  - server time: whatever the DB clock was when it hit
  - device time: 6:47

All of this happens in parallel. Rajab's tap doesn't wait for Supabase.

### 2.4 Rajab marks the roll call — 17 of 18 riders present, أحمد أيمن absent

Rajab taps "غايب" on أحمد, then "تأكيد الحضور".

**What Rajab sees:**
- The bus's rider list collapses into "17 حاضر · 1 غايب: أحمد أيمن عويس".
- Toast: *"حضور عربية الروبي · حاضر 17 · غايب: أحمد أيمن عويس..."*.

**What Supabase sees:**
- 17 new `EVT-ATT-ARR` rows — one per present rider, each with that rider's id, the bus id, arrival time.
- 1 new `EVT-ATT-ABS` row for أحمد with reason "not_on_bus" and a flag saying seat-fare applies.

That's 18 rows from one tap. They each carry structured data so the dashboard can do things like:
- "Who arrived on the Rubi bus today?" — filter `EVT-ATT-ARR` where `payload.bus_code = BUS-RUBI`.
- "Which workers are absent today, with seat-fare charged?" — filter `EVT-ATT-ABS` where `payload.seat_fare_applies = true`.

### 2.5 Rajab realizes he was wrong — أحمد *was* on the bus

Before the 3-minute window expires, Rajab taps "إلغاء" on the toast.

**What Rajab sees:**
- The toast swaps to *"اتلغت: حضور عربية الروبي..."*.
- The bus's roll call resets.

**What Supabase sees:**
- The 17 `EVT-ATT-ARR` rows and the 1 `EVT-ATT-ABS` row are **not deleted**.
- A new row appears: `EVT-CANCEL` pointing at the aggregate event via a column called `cancels_event_id`.
- The dashboard will filter out events that have a matching cancel, so from HR's view the roll call simply "didn't happen yet."

Why keep the old rows? Append-only. We never lose history. If a dispute comes up in a week — "did Rajab really mark me absent?" — you can see both the original and the cancel.

Rajab can now re-do the roll call correctly.

### 2.6 Factory WiFi drops for 30 seconds

**What Rajab sees:**
- The green pill in the top-right (currently "متصل") turns red to "من غير نت".
- A banner toast: *"النت فصل · سجّل على الورق لحد ما النت يرجع"*.

**What happens behind the scenes:**
- The app's event-sink is trying to post to Supabase, failing, retrying up to 3 times over 15 seconds, then giving up and reporting "offline."
- Any tap Rajab makes while offline **still updates the screen locally** — the app behaves normally.
- But the events generated during the outage are **not** queued or retried. If the outage lasts, those taps will not reach Supabase.

**Rajab's job during the outage:** note on paper what he's logging. When the network comes back, HR enters the paper notes into Supabase manually.

This is deliberate — the simplest possible failure mode. More sophisticated offline handling (queue + sync on reconnect) is on the roadmap; we're starting with this and seeing if the factory actually needs more.

### 2.7 WiFi comes back

Green pill. Toast clears. Rajab keeps working.

---

## 3. The three files that matter

| File | What it does |
|---|---|
| **`apps/shared/sink.js`** | The "postal service." Every event goes through here. Handles retries, status updates, session persistence. Written once; doesn't change often. |
| **`apps/shared/env.js`** | Holds the Supabase URL and the publishable key. Committed. Publishable key only, never a secret key. |
| **`apps/gate/app.js`** | The gate app itself. Taps happen here. Each tap calls `Sink.log(...)` with a code + payload. |

They're loaded in that order at the bottom of `apps/gate/index.html`:
```
env.js   →  tells the Sink which Supabase to talk to
sink.js  →  sets up the postal service
app.js   →  the app, which uses the Sink
```

If `env.js` has placeholder values (`REPLACE_ME`), the Sink notices and the app falls back to pre-wiring mode — the PIN pad checks a local list, nothing hits the network. Convenient for UI development without a Supabase project running.

---

## 4. How the login actually works

This is the only part of the UX that's *noticeably* different post-wiring. Everything else is behind the scenes.

**Before:** the list of valid PINs lived in the JavaScript (`GUARDS = [{pin: '45678', ...}, ...]`). When Rajab typed a PIN, the browser compared it to that array. Anyone who opened "view source" could read the PINs. Also, PIN changes needed a code edit + redeploy.

**After:** PINs live in the database as bcrypt hashes. When Rajab types a PIN, the app calls a Postgres function called `validate_pin`. That function hashes the typed PIN and compares against the stored hash. The browser never sees the hash. The database tells the browser only "ok" or "not ok" (and if ok, hands back Rajab's name and an id).

The in-browser `GUARDS` list is kept for one purpose: showing Rajab's name in the header after he logs in. A Supabase JWT would do this more elegantly, but that's a hardening step tracked in task #11.

---

## 5. What's an "event" exactly?

An event is one row in the `events` table. Every row has the same shape:

| Column | Example |
|---|---|
| `id` | Auto-numbered |
| `code` | `EVT-BUS-ARR`, `EVT-ATT-ARR`, `EVT-VIS-IN`, etc. (26 codes total) |
| `by_person_id` | Rajab's id — "who did this" |
| `at_server` | DB timestamp when the row landed |
| `at_device` | What the phone's clock said at the tap |
| `payload` | JSON with everything specific — which bus, which worker, what reason, etc. |
| `narrative_ar` | The Arabic sentence the guard saw in the log |
| `cancels_event_id` | If this is an undo, points at the original. Otherwise null. |

**Why both `at_server` and `at_device`?** If the phone's clock is wrong (say, a day ahead), we can still trust `at_server` for ordering. If someone later asks "was this phone's clock right?" we compare the two.

**Why `narrative_ar`?** So HR looking at the log doesn't have to interpret payload JSON. The guard's sentence is right there: *"عربية الروبي وصلت متأخرة 2 د"*.

---

## 6. Which taps emit which events?

There are 24 different kinds of events from the gate app. Loose grouping:

| Group | What triggers it |
|---|---|
| **Security session** | Substitute guard logs in |
| **Bus** | Bus arrives, bus departs, bus's force-majeure excuse registered, bus never checks out |
| **Attendance** | Worker arrives (on bus or alone), absent, departs (normal / early / without permission), overtime, stopped coming, resumed, shift-changed, break started, back from break |
| **Agency labour (مكتب البراء)** | Agency worker arrives, departs, bulk departure, break, back from break |
| **Visitors** | Entered, left |
| **Vehicles / trucks** | Entered, left (with permit for finished goods, with empty/returned flag for raw supply) |
| **HR** | New worker added at the gate (pending HR confirmation) |
| **Meta** | Undo — a cancellation of a prior event |

The full list with the exact Arabic descriptions lives in `supabase/seed-data/event_codes.json`. If you need to add a new event, add it there and re-run `node scripts/apply_seed.mjs`.

---

## 7. How to try it locally

### Prereq (one-time)

- Supabase pilot project exists and has been seeded (`supabase/SETUP.md`).

### Set up your env

`apps/shared/env.js` is committed and already points at the pilot Supabase project, so a local run uses the **real pilot data**.

To use another project, put its URL and **publishable** key from Supabase's Settings → API in that file. Never put the secret key there: that's only for the seed script.

### Run the dev server

```bash
npm start
# http://localhost:8000/gate/
```

### Walk through it

1. **PIN `45678`** — should load the home screen immediately. (Wrong PIN like `11111` should say "الرقم غلط".)
2. Open Supabase → Table Editor → `guard_sessions`. You should see one row with Rajab's id and recent `started_at`.
3. Tap a bus tile, then "عربية وصلت".
4. Open Supabase → `events`. Look for the latest row — code should be `EVT-BUS-ARR`, payload should mention the bus.
5. Undo via the toast button within 3 minutes. Look again at `events`. You should see an `EVT-CANCEL` row with `cancels_event_id` pointing at the bus arrival.
6. In DevTools → Network tab, flip "Offline." Watch the pill turn red. Tap something — screen updates but no new event row appears. Flip "Offline" back off — pill returns to green.

### Sign out, sign in as substitute

PIN `56789` → "رجب خليفة دخل بديل..." toast. In `events` table, a fresh `EVT-SEC-SUB` row should be there. That's the auto-alert for GM/HR.

---

## 8. What's **not** wired, and why

| What's missing | Why | Where it comes back |
|---|---|---|
| Events have no strict "you must be that guard to insert" server check | We use the public anon key for now — no real auth session yet | Task #11 (when we add proper Supabase JWT) |
| Undo doesn't enforce the 3-minute window server-side | The client already enforces it; the server trusts the client in the pilot | Task #11 |
| Offline events aren't queued and retried | Level A: simplest failure mode = paper backup | Task #11 (or sooner if WiFi proves worse than expected) |
| Dashboards still show demo data | Separate task | Task #8 |
| Attendance manager dashboard has no login screen yet | Separate task | Task #9 |

All of these are in `docs/auth/README.md` §5 and `docs/auth/implementation.md`.

---

## 9. Where to look if something breaks

| Symptom | First place to check |
|---|---|
| "Login spins forever" or "في مشكلة في النت · جرّب تاني" | `apps/shared/env.js` — are URL + key set correctly? Open the browser console for details. |
| PIN is "correct" but says wrong | The PIN hash in Supabase doesn't match. `scripts/apply_seed.mjs` sets hashes from `supabase/seed-data/people.json`. Re-run if PINs changed. |
| Taps work but no events in Supabase | Open browser console. Look for warnings starting with `Sink.log failed`. The message shows the HTTP error. |
| Pill is red but WiFi looks fine | Open DevTools → Network tab, look at the failing requests. Usually a CORS or auth-header issue. |
| Everything says `*_id: null` in payloads | `loadMaps()` didn't run. Should happen automatically after login. Check that the publishable key is valid. |

The authoritative reference for all this is **`apps/gate/app.js` lines ~289–390** (the login, status, and lifecycle logic) and **`apps/shared/sink.js`** (how the HTTP actually happens).

---

## 10. The one-line summary

> *Every tap in the gate app now writes one or more rows into `events`. Undo doesn't delete — it appends a cancel. Offline shows a red pill and expects paper backup. That's the whole wiring.*
