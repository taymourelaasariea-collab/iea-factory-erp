# The Gate App — Explained

**For:** Anyone who needs to understand how the gate works (owner, HR, ops) without reading code.
**Companion to:** `docs/gate-audit-2026-12-24.md` (that one is for the developer; this one is for you).
**Date:** 2026-12-24

---

## 1. Who the app is for

Three kinds of people interact with the gate, directly or indirectly.

### 1.1 The guard — the only person who actually taps the app

Two guards share the device:

- **رجب حامد** — the regular security guard. PIN `45678`. Primary operator.
- **رجب خليفة** — the backup guard. PIN `56789`. Normally works as warehouse assistant; steps in when رجب حامد is off.

Rules:
- The app lives on **one physical phone** at the gate.
- The first guard to log in on a fresh phone "claims" it with their PIN. From then on, that guard logs in with one tap. The other guard can still log in with their own PIN.
- When the substitute logs in, the app **automatically alerts the GM, HR, and the regular guard** that a substitute is on today (event code `EVT-SEC-SUB`). This is non-negotiable — the moment a different PIN unlocks the phone, the notification fires.
- Every action a guard logs is **signed with their name**, so HR can see exactly who entered what.

### 1.2 The people the guard logs in and out

These never touch the app — they're the subjects of what the guard records.

- **Factory workers** — 90+ people. They arrive on one of 7 buses (or 2 virtual "buses": the staff who sleep at the factory, and the managers/engineers who come on their own). Each has a name, job, workplace, and shift (plain or wafer).
- **Agency labour (مكتب البراء)** — temporary workers. 8 production + 3 cleaning today, but the guard can adjust these targets per day. The app keeps a list of names that come often; first-timers need an ID photo.
- **Visitors** — suppliers, customers, government inspectors, maintenance contractors, job applicants, family visits. The app remembers people who visited before (by company).
- **Trucks** — raw material deliveries, finished-goods pickup, company cars, maintenance vans. The app remembers trucks by licence plate.

### 1.3 The people who read the results (but don't touch the gate app)

- **GM** (`المدير العام`) — sees everything, including money figures.
- **HR** (`ياسمين أشرف`) — sees everything attendance-related, including money.
- **Sales manager, accounts** — see money (fines, bus charges). The architecture is explicit: money is visible to GM + HR + sales + accounts only. Not to department managers, not to the guard, not to supervisors.
- **Department managers** — see headcounts for the whole factory and names for their own department only.
- **The attendance dashboard** is their window into what the guard recorded — it is a read-only mirror of the gate's data.

---

## 2. What the gate app actually does

Five responsibilities, in order of how a shift unfolds.

### 2.1 Receive the buses in the morning
- 7 buses on normal days. Two are due 6:45 AM (wafer shift) — "الروبي" and "إبراهيم (بلتان)". Five are due 7:15 AM (plain shift).
- **Grace period:** 5 minutes. Beyond that, the bus is officially late.
- **Fine:** 1,500 EGP per hour, pro-rated by the minute, **charged to the driver** (never to the riders). Counted from shift start (7:00 or 7:30), not from the bus's due time.
- **Force majeure escape:** if the driver sent a photo of a real problem (accident, fog, breakdown) at the time, or if a rider witnesses it, the guard logs the excuse with evidence. HR and GM decide whether to drop the fine.

### 2.2 Roll-call the workers off each bus
- Every rider starts marked **present** when their bus arrives (owner's rule, 23 Dec 2026).
- The guard taps "absent" only on riders who weren't on the bus.
- A missed rider who later shows up on their own → the guard logs them with a reason (missed bus, different shift today, personal errand, "I bring myself every day," other).
- If a worker missed their bus but came in by other transport → **no seat fare charged**, but lateness still deducts from their hours.
- If a worker is missing both from the bus AND did not come at all → their fare is charged against them (daily fare ÷ 14 riders per bus).

### 2.3 Track movement during the shift
- Workers may leave temporarily with their supervisor's permission (medical, errand, meal run).
- **Breaks and prayer are NOT logged by the guard.** The owner ruled: breaks go on the supervisor/engineer app, not the gate. (The gate has the button code but it's disabled.)
- Individual early departure → the guard asks whether it's with supervisor permission. Without permission, HR and the supervisor are both alerted.
- A worker who "stopped coming" (has effectively abandoned the job) can be marked stopped by the guard — only for workers (not for managers, engineers, supervisors, accountants, admins). HR is notified. Their name stays in the system; when they return, "رجع للشغل" restores them to the roster.

### 2.4 Record non-workers — visitors and trucks
- **Visitors:** name, company (required), visit type (supplier / customer / maintenance / government / applicant / personal / other), who they're here to see, number of people, ID photo. If this person has visited before, the app pre-fills everything — guard just confirms.
- **Trucks:** plate, company, kind (raw material supply / finished goods pickup / company car / maintenance / other), material if supply, driver name, which of the two truck gates, photo of truck + plate. Repeat trucks remembered by plate.
- **Truck exits are the only dangerous moment.** A finished-goods truck leaving MUST match a warehouse-issued exit permit — the guard enters the permit number before letting it out. A raw-supply truck leaving must declare whether it's empty or returning loaded (returning loaded = alert to warehouse manager).

### 2.5 Close out the buses in the evening
- Each bus must register its departure at the gate at shift end.
- **Same penalty structure** as morning arrivals: 5-min grace, then 1,500 EGP/hr on the driver.
- If a bus never checks out before 60 minutes after shift end → automatic 30-min penalty.
- On departure, the guard can mark any rider as "overtime" — they're staying past shift end, not leaving with the bus.

**And in the background all day:** every action the guard takes is logged with a timestamp and who did it. The guard can undo any action within 3 minutes — both the action and the undo are recorded. After 3 minutes, actions are permanent.

---

## 3. A day at the gate — the chronological flow

### 06:30 — guard arrives, logs in with PIN

- Home screen shows: 7 bus tiles (each coloured by status: not yet / arrived / confirmed / departed / late), an agency tile, a visitors tile, a trucks tile, a "late" tile (counts anyone currently off-schedule), an "inside" tile (headcount of people + trucks on-site), and a log link.
- Clock on top shows current time.

### 06:45 — wafer buses are due

- Guard sees "الروبي" and "إبراهيم" tiles turning orange if they're late.
- A bus arrives → guard taps its tile → taps "عربية وصلت" (bus arrived). Status goes green or orange (if past grace). Fine (if any) is computed automatically and will be reported to HR.
- Guard then does **roll-call**: the bus's rider list appears, everyone green by default. Guard taps "غايب" (absent) on anyone who wasn't on the bus. Confirms. Riders are marked present with the bus's arrival time; absent riders alert HR.

### 07:00 — wafer shift officially starts

- Anyone not yet logged in is now "late." Any late buses are red on the home screen.

### 07:15 — plain buses are due

- Same roll-call flow for the five plain buses.

### 07:30 — plain shift officially starts

### 07:00–08:30 (staggered) — individuals trickle in

- **Someone missed their bus and arrived in a taxi?** Guard opens the worker screen → finds them → taps "حضور لوحده" (came alone) → picks reason (missed bus / different shift / personal / "I always come alone" / other). Lateness is auto-computed. "Missed bus but came another way" = no seat fare.
- **Agency workers arriving:** Guard opens the agency screen. Returning workers are a one-tap list. First-timers → enter name, pick role, snap ID photo, save.
- **A manager arrives:** they ride the "إدارة ومهندسين" virtual bus; guard opens that tile and marks them present just like a real bus.

### Throughout the day — ad-hoc events

- **Visitor at the door:** guard opens the visitor screen → if returning, picks them from the "known" list by company → otherwise enters name, company, visit type, host. Alert goes to the host.
- **Truck at the gate:** guard opens the vehicle screen → if returning, picks plate from the vehicle book → otherwise enters all fields and snaps photo. Alert to warehouse manager (for supply trucks).
- **Worker needs to step out:** guard opens worker screen → "خروج مؤقت بإذن" → reason (medical / errand / meal / unwell / other).
- **Worker returns:** guard opens worker screen again → "رجع من الإذن." Duration is recorded.

### End of shift (19:00 wafer / 19:30 plain)

- **Bus departure:** guard opens bus tile → "العربية مشيت." Rider list shows; guard marks any stayers as overtime. Riders not marked as stayers are logged as departed with the bus.
- **Truck exit:** guard opens the inside list → taps truck → for finished-goods, enters permit number; for raw supply, picks empty/returned-loaded. Exit logged.

### After 19:30 — anyone still inside?

- The "Inside" screen shows exactly who's on-site: workers still there (separated by bus), visitors who never signed out, trucks that never exited. Useful for emergency / headcount.

---

## 4. The decisions the guard actually makes

The app is mostly a form the guard fills in, but there are a handful of real judgment calls:

| Moment | Guard's call | Who's involved |
|---|---|---|
| Bus is late | Was there a force majeure excuse? If yes, demand photo from driver OR rider witnesses | HR + GM decide the fine |
| Worker arrives late on their own | Why? Pick the reason — this determines whether seat fare is charged | — |
| Worker tries to leave early | With or without supervisor permission? | Supervisor + HR notified if without |
| Worker stopped coming for days | Mark "متوقف عن الحضور" (only for workers, not managers/engineers) | HR notified |
| New worker shows up | Was there a GM approval? App doesn't block, but HR will reject bad entries. Guard captures name, job, bus, ID photo | HR verifies |
| Truck wants to leave with finished goods | Permit number must match warehouse's record | Warehouse (if mismatch) |
| Anyone wants to undo an action | Only within 3 minutes. After that, send a note to HR | — |

Everything else is form-fill with validation.

---

## 5. What happens after the guard taps a button

Every tap that changes anything does three things:

1. **Writes a log line** — an entry visible on the "Log" screen and in the attendance dashboard. Every entry has: time, what happened, who did it, a status (sent / waiting for internet).
2. **Takes a snapshot** — for the 3-minute undo window.
3. **Fires an alert** (where applicable) — to HR, to the supervisor, to the GM, to the warehouse, to the host visitor. Who gets alerted depends on the event code. Example: substitute guard login alerts GM + HR + regular guard. Worker left without permission alerts supervisor + HR. Truck tried to leave without permit alerts warehouse manager.

**All alerts are code-driven, not free text.** Every action in the gate app is tagged with an event code (`EVT-SEC-SUB`, `EVT-ATT-ARR`, `EVT-BUS-FM`, `EVT-VEH-OUT`, etc.) and the alert routing is a table indexed by code.

---

## 6. The data tables — what we're building in Supabase

Think of each table as an Excel sheet. Here's what each one holds and why.

### 6.1 `people` — every human the factory knows about

One row per employee, manager, engineer, guard, etc. Not agency workers (they're separate — see below) and not visitors.

Columns (plain terms):
- `id` — a stable reference number (like `E-0012`).
- `name` — Arabic.
- `job`, `place` — e.g. "معجن" at "الإنتاج."
- `shift` — plain (`s`) or wafer (`w`).
- `bus_id` — which bus they ride, or null if they come alone.
- `department` — for the visibility rule (manager X sees their dept only).
- `supervisor_id` — points to another row in this table. Enables the approval chain.
- `role_code` — e.g. `SEC-5-GRD`, `PRD-5-MIX`, `PRD-2-MGR`. Determines what they can see and do in any app.
- `hire_date`, `annual_leave_days`, `status` — HR info.
- `stopped_at` — set when guard marks "متوقف عن الحضور"; null if active.
- `pin_hash` — for login (guards, managers). Hashed, never plain.
- `email` — for manager magic-link login.

### 6.2 `buses` — the vehicles that bring workers

One row per bus. 7 real + 2 virtual (stay-in-factory, self-transport).

- `id` — e.g. `BUS-RUBI`, `BUS-SMIR`.
- `name`, `from` — "الروبي", "الفيوم".
- `shift` — plain or wafer (determines due time).
- `driver_name` — for fine attribution.
- `daily_fare` — needed for the seat-forfeit calculation (currently blank — stakeholder input pending).
- `is_self_transport`, `is_stay_at_factory` — the two virtual-bus flags.
- `roster_status` — `complete` or `pending`. Three buses are `pending` today (Biltan, 6th District, 12th District).

### 6.3 `bus_riders` — who rides which bus

Many-to-many link between `people` and `buses`. One row per worker-bus assignment, with the date it started (so we can track reassignments).

### 6.4 `agency_workers` — people from مكتب البراء

Temporary workers. Distinct from `people` because they're not on the payroll.

- `id`, `name`, `role` (production / cleaning / warehouse), `first_seen_date`, `id_photo_url`.

### 6.5 `visitor_book` — recurring visitors

One row per person who's visited before (even once). The app pre-fills next time.

- `id`, `name`, `company` (required), `kind` (supplier / customer / ...), `last_host`.

### 6.6 `vehicle_book` — recurring trucks

Same idea as visitor book, keyed by plate.

- `plate`, `company`, `kind`, `material`, `drivers[]`.

### 6.7 `events` — **the heart of the system**

Every single thing that happens goes here. Append-only. Nothing is ever deleted.

Columns:
- `id` — sequence number.
- `code` — the `EVT-*` code (determines routing and meaning).
- `at_server` — the authoritative timestamp (from Supabase, not the device).
- `at_device` — the device's clock at the moment (for audit — do they match?).
- `by_person_id` — who did it (the guard).
- `payload` — a JSON blob with everything specific to this event (which bus, which worker, which reason, etc.).
- `narrative` — the Arabic sentence the guard sees in the log. Human-readable mirror of the payload.
- `cancels_event_id` — if this is an undo, it points to the event being cancelled. Otherwise null. Both rows remain forever.
- `sent_from_device` — flag that this was queued offline. Once drained, flipped to true.

**All attendance, all visitor movements, all truck movements, all bus arrivals and departures, all overrides, all undo actions — one stream, one table, one timeline.** The attendance dashboard is literally just a filter over this table.

### 6.8 `guard_sessions` — who's logged in on the gate phone

- `id`, `person_id` (guard), `started_at`, `ended_at`, `device_fingerprint`.
- When the substitute's row is written, a trigger auto-creates an `EVT-SEC-SUB` event.

### 6.9 `agency_requirements` — today's expected headcount by role

Not an event — a config row per day. The guard adjusts it in the app via ± buttons.

- `date`, `role`, `required_count`.

### 6.10 `places`, `departments`, `roles` — lookup tables

Small reference tables so we don't repeat Arabic strings in a dozen places.

---

## 7. How the pieces fit together — one example end to end

**Scenario:** It's 7:04. The Rubi bus arrives late by 4 minutes (still within grace). Driver had no excuse. Guard taps "arrived." Then roll-call: 17 riders present, 1 absent (أحمد أيمن عويس did not board). Guard confirms.

What gets written:

1. One row in `events`: `code=EVT-BUS-ARR`, `payload={bus_id: 'BUS-RUBI', arrived_at: '07:04', due_at: '06:45', lateness_min: 4, grace_applied: true, fine_egp: 0}`, `narrative='عربية الروبي وصلت'`.
2. 17 rows in `events`: `code=EVT-ATT-ARR` per rider, `payload={person_id, via: 'bus', bus_id, arrival_min: 7*60+4}`.
3. 1 row in `events`: `code=EVT-ATT-ABS` for أحمد أيمن عويس, `payload={person_id: 'E-NNNN', reason: 'not_on_bus', seat_fare_applied: true, bus_id: 'BUS-RUBI'}`. **Routing: alert to HR and his supervisor.**
4. If guard realizes within 3 minutes that أحمد was actually there and corrects → **two new rows**: an `EVT-CANCEL` pointing at row 3, and a new `EVT-ATT-ARR` for him. The original stays. Dashboard shows the corrected state; audit trail shows both.

**HR opens the attendance dashboard:** they see Rubi bus arrived at 7:04, 17 workers present, 1 absent (highlighted red, name clickable for details). Everything in one row of a daily table, backed by 19 event rows.

**GM opens their view:** same, plus any force-majeure requests pending their approval.

**Department manager for Wafer line:** sees only their dept's workers in the dashboard, no money columns.

This is the whole architecture. Everything in the gate app, from a bus arrival to a visitor's exit, follows this pattern: **one action → one or more events → routed to the right people → aggregated into dashboards.**

---

## 8. Open questions for you (stakeholder input needed)

Before this goes live for a pilot, we need you to clarify or confirm:

1. **Bus rosters for 3 buses** — Biltan, 6th District, 12th District. We have names for the other 4 buses (69 workers). Without the rosters, those 3 buses can arrive and have their driver fined, but we can't attribute per-worker attendance. **Fastest unblock: one WhatsApp.**
2. **Daily bus fare** — needed for seat-forfeit math when someone misses their bus and doesn't come. Currently blank.
3. **Manager emails** — at minimum GM, HR, Prod Mgr, Deputy. They need magic-link login for the dashboard. Not needed for the guard (PIN).
4. **Name discrepancies in the handover doc:**
   - Substitute guard — `رجب خليفة` or `رجب أبو خليفة`?
   - Labour agency — `مكتب البراء` or `مكتب أسامة`?
   - Maintenance manager — `متولي رجب` or `متولي أبو رجب`?
5. **Penalty regulation** — the app currently shows placeholder penalty text ("خصم حسب لايحة الجزاءات"). The actual regulation hasn't arrived. Doesn't block the gate directly, but affects what the dashboard displays for workers nearing warnings.

---

## 9. What this document does NOT cover

- **Code details** — see `docs/gate-audit-2026-12-24.md`.
- **Other apps** (mixer, production-manager, attendance dashboards) — see `docs/apps/*.md` and `docs/reference/factory-apps-guide.md`.
- **The 46 event codes in full** — see `docs/architecture/events-and-alerts.md`. The gate app actually needs ~20 more codes than that doc defines; they'll be added when the schema is finalized.
- **SOPs for HR / production / warehouse** — see `docs/sop/*.md`. Those are the rules the app enforces; this doc describes the enforcement, not the rules.
