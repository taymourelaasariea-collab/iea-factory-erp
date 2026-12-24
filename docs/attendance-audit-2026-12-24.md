# Attendance Apps Audit — 2026-12-24

**Companion to:** `docs/gate-audit-2026-12-24.md` (gate) and `docs/session-2026-12-24.md` (overall plan).

**Scope:** `apps/attendance/` (factory-wide dashboard) + `apps/attendance/manager/` (dept-scoped view). 815 LOC total — much smaller than the earlier Explore estimate (~1,400) because both apps are read-only display layers with no business logic.

**Status:** Task #2 complete.

---

## 1. One-paragraph summary

Both attendance apps are **pure display layers over hardcoded demo data.** They own no state beyond navigation (`tab`, `shift`, `person`, `bus`, `hist`). They emit zero events. They call no APIs. Every number, name, and timestamp on screen is a string literal in `app.js`. Wiring them to Supabase is therefore straightforward: replace each hardcoded array with a Supabase query over the `events` table. The business logic — "what is late," "who is absent," "how do we score an area's attendance" — needs to move into SQL views, because right now it's just hand-decorated demo rows.

---

## 2. File inventory

| File | LOC | Role |
|---|---|---|
| `apps/attendance/app.js` | 145 | Factory-wide dashboard component |
| `apps/attendance/index.html` | 419 | Template with 6 `<sc-if>` branches (today/late/gate/month/bus/card) |
| `apps/attendance/styles.css` | 6 | Minimal — most styling is inline |
| `apps/attendance/manager/app.js` | 65 | Dept-scoped dashboard component |
| `apps/attendance/manager/index.html` | 177 | Template with 2 `<sc-if>` branches (dash/card) |
| `apps/attendance/manager/styles.css` | 3 | Minimal |

Compare to gate: 971 + 749 + 14 = 1,734 LOC. Attendance is **less than half** of gate's complexity because it writes nothing.

---

## 3. Factory-wide dashboard (`apps/attendance/`)

### 3.1 State

Three navigation fields, three selector fields — no business state:

```js
this.state = { tab, gf, shift, person, bus, hist };
```

- `tab` — `today` | `late` | `gate` | `month`
- `gf` — gate filter: `all` | `b` (buses) | `w` (workers) | `v` (visitors) | `c` (cargo)
- `shift` — `day` | `night`
- `person` — name of drilled-in person (null = no drill-in)
- `bus` — name of drilled-in bus (null = no drill-in)
- `hist` — breadcrumb stack for back navigation

### 3.2 Screens

| Flag | Screen | Content |
|---|---|---|
| `isToday` | Today | Hero banner, bus tiles, area tiles, absent list, "near-miss" late list |
| `isLate` | Late/absent | Full list of absentees + late arrivals with penalty context |
| `isGate` | Gate stream | Timeline of 13 demo gate events (buses, agency, workers, visitors, trucks); filter chips `all/b/w/v/c` |
| `isMonth` | Month | Bar chart of daily attendance % (Dec 1–16) + watch list |
| `isBus` | Bus drill-in | Rider list for one named bus, per-rider status override |
| `isCard` | Person card | Full HR file: status, 6-day week, KPI tiles, leave balances, penalties, info |

Night-shift tab shows the same demo content as day-shift — no night data exists.

### 3.3 Hardcoded data (line refs)

| What | Line | Rows |
|---|---|---|
| `roster()` | 7 | 4 bus rosters — only الشيخ مصطفى, سمير رجب, ابشواي بنات, الروبي. **Missing 3 of 7 buses**: Biltan, 6th District, 12th District. |
| `busView().S` (per-rider demo status overrides) | 11 | 7 named workers with status flavoring (غايب, فاتته, مرضي, إلخ) |
| `cardFor().P` (per-person detail overrides) | 20 | **10 named individuals** with full HR files |
| `busRaw` | 51 | 8 bus rows (one per real bus incl. management virtual bus) |
| `areaRaw` | 71 | 7 area rows: S1, S2, WF, PK, PREP+WH, MNT+WS, Admin |
| `absent` | 85 | 5 absent people |
| `late` | 93 | 3 late arrivals |
| `gateAll` | 109 | 13 gate events |
| `dv` | 127 | 14 days of attendance % (1–16 Dec, Dec 11 and 17 skipped) |
| `watch` | 131 | 4 watch-list items |

### 3.4 Logic per screen (what the Supabase migration will replace)

**Today tab bus tiles** — `busRaw` → per-bus status:
- `d = time - due`
- `d ≤ 0` → ok (green)
- `0 < d ≤ 5` → within grace (mid)
- `d > 5` → late (red)

Replace with: `select bus.name, max(at_server) filter (where code='EVT-BUS-ARR'), count(*) filter (where code='EVT-ATT-ARR') from buses ... group by bus.id`.

**Area tiles** — `areaRaw` → headcount per area, colored by shortfall (`full` / `bad = ≥2 short` / `warn`).
Replace with: distinct person_id's with `EVT-ATT-ARR` today and no subsequent `EVT-ATT-OUT`, grouped by place.department.

**Absent list** — hardcoded 5 rows.
Replace with: `events where code='EVT-ATT-ABS' and at_server::date = today`.

**Late list** — hardcoded 3 rows.
Replace with: `events where code='EVT-ATT-ARR' and (payload->>'late_min')::int > 0 and at_server::date = today`.

**Gate timeline** — hardcoded 13 rows.
Replace with: `events where at_server::date = today order by at_server desc`.

**Month chart** — hardcoded `dv` array.
Replace with: `select at_server::date as day, count(*) filter (where code='EVT-ATT-ARR') / count(*) over(...)` aggregated per day.

**Watch list** — hardcoded 4 rows.
Replace with: people with ≥3 late `EVT-ATT-ARR` events this month.

### 3.5 Person card (`cardFor(name)`)

The person-card payload has ~20 fields: status, 6-day week string, KPI tiles, leave balances, penalties, info. Base profile at line 18 is "the average worker"; per-person overrides at line 20–30 customize for 10 named individuals.

Replace with: a parameterized Postgres function `person_card(person_id uuid, at date) returns jsonb` that assembles all of this from events + people + bus_riders + people_departments. This is the single biggest view/function to write.

---

## 4. Manager dashboard (`apps/attendance/manager/`)

### 4.1 Differences from the main dashboard

- **65 LOC vs 145.** Smaller because it drops tabs entirely.
- **Scope:** one manager's area only. No bus filter, no monthly view, no gate stream, no shift toggle.
- **State:** `{ person, hist }` — just the drill-in.
- **Screens:** `isDash` (list of areas + people) | `isCard` (same person card as main).

### 4.2 Hardcoded data

| What | Rows | Content |
|---|---|---|
| `areas` | 5 | S1, S2, WF, PK, PREP — assumed scope of a production manager |
| `people` | 9 | Today's exceptions in that manager's dept |
| `cardFor().P` | 10 | Mostly the same people as main app, plus `ابتسام شريف السيد` and `محمد احمد سيد` substituted for `عمر عوض محمد` and `أحمد حسين عبد العال` |

### 4.3 Visibility model

**No role gating in code.** Anyone hitting `/attendance/manager/` sees the hardcoded "production manager's view." For the pilot, we need to:
1. Add Supabase magic-link auth at the URL level.
2. After login, resolve `current_person_id() → current_role_code()`.
3. Scope queries to the authed user's `people_departments` set.
4. If role is `GM-1-GM` or `HR-2-MGR` or `SLS-2-MGR` or `ACC-*`, show the money columns too (currently hardcoded as "penalties" + "deduction days" — these ARE money-adjacent and the main app shows them to everyone, which contradicts the business rule).

**Note the current demo violates the visibility rule.** The factory-wide dashboard (`/attendance/`) shows names, fines ("خصم 325 ج" at line 118), and salary math to anyone — but the architecture doc says money is GM/HR/sales/accounts only. This is a bug to fix when wiring auth.

---

## 5. Comparison to the gate app

| Dimension | Gate | Attendance (factory) | Attendance (manager) |
|---|---|---|---|
| LOC total | 1,734 | 570 | 245 |
| Writes events? | yes (~30 call sites) | no | no |
| Has local state beyond nav? | yes (P, B, agToday, visitors, vehicles, etc.) | no | no |
| Reads from master data? | no (hardcoded) | no (hardcoded) | no (hardcoded) |
| Auth required in code? | PIN | none | none |
| Undo mechanism? | yes (3-min, 3-way merge) | n/a | n/a |
| Offline handling? | simulated | none | none |
| Clock inconsistency? | yes (SIM.start = 6:38) | fixed at 10:45 Dec 16 | fixed at 10:45 Dec 16 |

**The attendance apps don't have the clock-handling complexity of gate.** They don't compute "now" — they display timestamps that are in the demo data. When wired, they'll show whatever `at_server` the events table returns. Clock-sync is only a gate-side concern.

---

## 6. SQL views needed before wiring (input to task #3 iteration or follow-up migration)

Everything above resolves to this list of views/functions that the Supabase side needs to expose. I'd add them as a second migration (`20261224130000_attendance_views.sql`) after the core schema is applied:

```sql
-- One row per real bus with today's status
create view v_buses_today as ...

-- One row per place/dept with present / expected headcount
create view v_areas_today as ...

-- All people who should be in today but aren't (roster - arrivals)
create view v_absent_today as ...

-- All people arriving late today
create view v_late_today as ...

-- All events today, newest first, categorized for the gate stream
create view v_gate_timeline as ...

-- Per-day attendance % for a month, parameterized
create function v_monthly_attendance(month_start date) returns table ...

-- The big one: full person card
create function person_card(p_id uuid, at_date date default current_date) returns jsonb ...

-- Watch list: repeated latecomers / absentees
create view v_watch_list as ...
```

**These views are the actual deliverable that unblocks task #8 (wire attendance to Supabase).** Writing them is a one-sitting job once we see the first week of real event data from the pilot.

---

## 7. Known issues surfaced by this audit

### 7.1 Blockers

1. **Dashboards show money to non-privileged roles** — the main app has "خصم 325 ج" (fine of 325 EGP) in `gateAll` line 118 visible to anyone loading `/attendance/`. Needs RLS + role-gated UI before pilot.
2. **No role resolution in the apps.** Both load the same hardcoded content regardless of who's viewing. Magic-link auth + role-based UI branching required.
3. **Rosters missing for 3 buses in `apps/attendance/app.js` line 7** — only 4 of 7 are in `roster()`. Same gap as the gate app, same fix needed.

### 7.2 Non-blockers worth tracking

1. **Clock is frozen at 10:45 Dec 16.** Every "today" claim in the demo refers to Dec 16. Fine for a demo screenshot; nonsense for a live dashboard. Fixed by switching the data source to live events.
2. **Day/night toggle is cosmetic.** Night data is a copy of day data. Should behave as "filter events by shift" once wired, or hide the toggle until night shifts actually run.
3. **The main-dashboard person card and manager-dashboard person card are 95% duplicated** (`cardFor()` appears twice with minor overrides). When moving to Supabase, this becomes a single `person_card()` RPC + a role-aware rendering helper. Dedup wins ~50 LOC.
4. **Gate stream filter chips use 1-letter codes** (`b`/`w`/`v`/`c`). Map to event categories once wired: `b` → `bus`, `w` → `attendance`, `v` → `visitor`, `c` → `vehicle`.
5. **Watch list is hardcoded but obvious to compute.** Repeat latecomers + ≥2-day absentees this month. Simple aggregate.

---

## 8. Mapping back to the schema (task #3 output)

Nothing in this audit changes the schema. Everything the attendance apps need is already derivable from:

- `events` table (all the read-side data)
- `people`, `people_departments`, `people_places`, `bus_riders`, `buses` (lookups + joins)
- Role-based RLS (`is_gm_or_hr()`, `can_see_money()`, `current_role_code()`) (visibility)

The deferred `v_attendance_today` view mentioned in `supabase/README.md` is exactly what the "Today" tab reads. Other views in §6 above are the full list.

---

## 9. What task #8 (wiring) will actually look like

Rough estimate of the work to convert these two apps:

1. Add `apps/shared/supabase.js` — thin wrapper around `@supabase/supabase-js` initialized from env.
2. Replace `this.roster()`, `this.busView()`, `this.cardFor()` in both apps with async Supabase queries over the SQL views.
3. Subscribe to `events` table changes via Supabase Realtime — dashboard refreshes on each new event.
4. Add `supabase.auth.signInWithOtp({ email })` flow — swap the current anonymous access for authed access.
5. Branch UI on `current_role_code()` — hide money cells for non-privileged roles.
6. Verify RLS is actually enforced by running the dashboard with a non-HR login.

Estimated: 1 day for the main dashboard, half a day for the manager dashboard. Views themselves are a few hours.

---

**End of audit.** Task #2 complete.
