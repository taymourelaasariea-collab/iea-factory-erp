# Task #8 — Attendance Dashboards Wiring — Working Tracker

**For:** developer (me, picking up next session). Terse, factual, operational.
**For stakeholders:** see `docs/attendance-dashboards-explained.md`.

**Branch:** `feat/pilot`
**Depends on:** task #7 (gate wiring) ✅
**Blocks:** task #9 full-wiring (manager login scoping needs auth), task #10 deploy

---

## Sub-task status

| # | Title | Status | Started | Completed | Notes |
|---|---|---|---|---|---|
| 8A | Design — lock query shapes | completed | 2026-12-25 | 2026-12-25 | 6 decisions locked |
| 8B | SQL views + person_card function (migration) | completed | 2026-12-25 | 2026-12-25 | **10 views + 1 function** in a single migration. All verified against live Supabase. |
| 8C | Wire main dashboard (`apps/attendance/`) | completed | 2026-12-25 | 2026-12-25 | app.js rewritten (145 → 420 LOC); localStorage last-known-good cache (24h TTL); full-screen offline lockout shared with gate; all hardcoded demo data purged; month-chart bars show %; 12-step joint smoke test passed end-to-end. |
| 8D | Wire manager dashboard (`apps/attendance/manager/`) | pending | | | |
| 8E | Realtime subscriptions | pending | | | |

---

## Scope boundaries

**IN scope**
- Replace hardcoded demo arrays in both attendance apps with Supabase queries.
- Preserve exact UX — tabs, colors, layouts stay identical.
- Live updates via Supabase Realtime.
- Honest handling when Supabase is unreachable (show "no connection" rather than demo data).

**OUT of scope (deferred)**
- Manager login + role-based money-column scoping → task #9.
- Admin UI for CRUD on reference tables → task #11.
- Push notifications when an event fires → task #11.
- Historical data analytics (charts assume events table has history; may show sparse data until pilot accrues).

---

## Design decisions log

| # | Date | Decision | Rationale |
|---|---|---|---|
| D1 | 2026-12-25 | **Day boundary = Cairo calendar day** (midnight to midnight). Use `at_server AT TIME ZONE 'Africa/Cairo'` in all `today` views (existing `events_day_cairo_idx` already supports this). | Simpler for HR to reason about. Night shift straddling midnight accepted as a quirk; can revisit if real usage finds it confusing. |
| D2 | 2026-12-25 | **Money visibility is a URL-level concern, not a dashboard-level one.** No per-field hiding in the attendance apps. Anyone who can open the URL can see fines, fares, overtime amounts. Access control lives in task #9 (manager login). Until task #9: treat URL as a secret. | User directive. Keeps 8C simple (no column-gating logic). Trade-off documented in reader doc with loud warning. |
| D3 | 2026-12-25 | **Person card shows only what exists in the gate app's event stream.** Leave balances, penalty history, 6-day attendance grid — all omitted from the card until the HR app records those events. No placeholders, no mock values. Each future section documented as a known gap. | Don't mislead HR with fake numbers. See §Deferred-sections below. |
| D4 | 2026-12-25 | **Gate stream: 4 filter chips, mapped to EVT-* code prefixes.** Buses → `EVT-BUS-*`, Workers → `EVT-ATT-*` + `EVT-AG-*`, Visitors → `EVT-VIS-*`, Trucks → `EVT-VEH-*`. Security sub-events only visible in "All." | Matches existing UI exactly. Keeps agency labour under "Workers" so HR doesn't need a 5th chip. |
| D5 | 2026-12-25 | **Monthly chart renders only days with data.** Chart has 1 bar on day 1, grows naturally. No "data accumulating..." placeholder, no zero-padding of empty days. | Honest; no alarming red bars from empty days. |
| D6b | 2026-12-25 | **Offline = hard lockout in both apps.** When Sink status goes offline, both gate and attendance show a full-screen dim overlay + red banner at the top with a "حاول تاني" button (page reload). Nothing beneath the overlay is clickable. Replaces gate's prior paper-fallback mode. Attendance also shows cached last-known values beneath the overlay (visible through the dim) so when the overlay clears the user sees fresh data. | User directive during step 11 smoke test: "same banner, can't do stuff except if connected, unify." Rationale: paper fallback is error-prone in a pilot; better to stop the line than let data diverge. |
| D6 | 2026-12-25 | **No-connection fallback = last-known-good data (cached in localStorage, max 24h old) + loud red banner.** No demo-data fallback. Original design was "empty + banner" but user pushed back during offline smoke test: in practice KPIs blanking to 0/— on browser refresh while offline was confusing and looked like a bug. Cache key `att_lkg_v1`, cleared on 24h age. Data freshness is communicated via the "آخر تحديث HH:MM" timestamp — if stale, user sees both the old timestamp and the red banner. | Honest about freshness without punishing the common case of a short network hiccup. |

### Deferred person-card sections (D3 consequence)

Document in reader doc and add as task #11 sub-items when HR app design starts:

- **Leave balances** (annual / casual / sick days used + remaining) — needs `EVT-LV-*` events from an HR app.
- **Penalty history** — needs `EVT-PN-*` events.
- **6-day week grid** — needs enough `events` history (should accrue naturally after first week).
- **Monthly attendance %** — same (will populate as events accrue).
- **Daily break minutes used** — needs the supervisor app (mixer records breaks per PRD-03 SOP) which also isn't wired yet.

For the pilot card we render: today's status, today's arrival time + bus, today's lateness if any, today's departure time if any, name/code/job/bus/supervisor from reference tables.

---

## View / function inventory (shipped in 8B — single migration)

Migration file: `supabase/migrations/20261225120000_attendance_views.sql`
(a transient `20261225130000_attendance_views_extras.sql` was collapsed into
the main one; one file per logical change set.)

### Core section

| Name | Shape | Consumers |
|---|---|---|
| `v_events_today` | base helper: today's events (Cairo day), cancellation-aware, joined with by_person_name | Internal — every other view builds on it |
| `v_buses_today` | row per real bus with arrival/departure state + present/expected counts | main dashboard Today tab bus tiles (filter in UI for arrived vs not-yet) |
| `v_absent_today` | row per absent person today (from EVT-ATT-ABS) | main dashboard Today absent list, Late tab absence sub-tab |
| `v_late_today` | row per worker who arrived with lateness_min > 0 | main dashboard Today late list, Late tab |
| `v_gate_timeline` | today's events styled with `ui_category` (bus/worker/visitor/vehicle/security/hr/other) | main dashboard Gate tab + filter chips |
| `v_monthly_attendance` | per-day attendance % for last 31 Cairo-days, only days with activity | main dashboard Month chart |
| `person_card(person_id uuid)` → `jsonb` | person's basic info + today_events + today_summary (arrived/absent/departed/currently_out) | main + manager person-card drill-ins |

### Extras section

Added after a pre-8C KPI gap review (same migration file).

| Name | Shape | Consumers |
|---|---|---|
| `v_areas_today` | row per department with present/expected headcount, derived from `role_code` prefix | main dashboard area tiles, manager dashboard dept scoping |
| `v_inside_now` | **single row** with 4 counts: workers_inside, workers_expected, agency_inside, visitors_inside, vehicles_inside | main dashboard header "inside now" KPI |
| `v_agency_today` | row per role with required_count, arrived_count, missing_count | main dashboard agency summary |
| `v_on_break_now` | row per worker currently on break | main dashboard supervisor overview (count via SELECT count(*)) |

**Still deferred / defensible omissions:**
- **Place-level breakdown** (`v_areas_today` at place-granularity) — needs `people_places` seeded, which needs the HR app or a job_ar→place inference migration. Dept-level is sufficient for pilot.
- **Today's total bus fines** (sum from `v_buses_today`) — easy summary; dashboard can `SELECT sum(arrival_fine_egp)` inline. No separate view needed.
- **`v_watch_list`** (repeat offenders) — needs 2+ weeks of event history. Revisit mid-pilot.
- **Lateness trend / bus 7-day avg** — same, needs history.
- **Overtime hours total** — gate records OT as a flag, not structured minutes. Needs shift-end math.

**Grants:** all views granted `select` to `anon, authenticated` (matches base migration posture).

**Cancellation handling:** All derived views inherit `v_events_today`'s filter (excludes `EVT-CANCEL` rows AND events that have been cancelled by a later row).

**Grants:** all views + function granted `select`/`execute` to `anon, authenticated` (matches base migration posture).

**Cancellation handling:** `v_events_today` excludes both `EVT-CANCEL` rows AND events that have been cancelled by a later row. All derived views inherit. `person_card` repeats the same filter inline.

---

## Query layer (client side) — decided in 8C

Extended `apps/shared/sink.js` with:
- `Sink.get(path)` — plain GET against a view (e.g. `/rest/v1/v_buses_today?order=...`)
- `Sink.rpc(name, args)` — POST to `/rest/v1/rpc/<name>` for `person_card` etc.

Both reuse the same auth/headers/timeout/status machinery as the write side. Status transitions (`'trying' → 'online'/'offline'`) flow through `Sink.onStatus` so the dashboard can react.

Realtime subscription (`Sink.subscribe`) deferred to 8E.

---

## Realtime notes

Supabase Realtime subscribes to a Postgres replication channel per table. When a new row lands in `events`, subscribers get a notification. The dashboard re-fetches (or patches) affected widgets.

Scope for pilot: subscribe to `events` only. Re-fetch all affected views on any new event (coarse but safe; dashboards are low-traffic).

---

## Findings during 8C live testing

- **Late-tab hardcoded bus + Gate-tab hardcoded header tiles — FIXED.** Late-tab "عربيات اتأخرت" now iterates `state.buses` filtered to arrived + lateness > 5 min (sc-for on `lateBuses`); empty state renders "مفيش عربيات متأخرة النهارده." Late-tab "اتأخروا لوحدهم" count bound to `{{ kpiLate }}`. Gate-tab 3 header tiles (جوه المصنع / زوار جوه / نقل جوه) bound to `v_inside_now` via `gateHdrInside/Vis/Veh*` keys.
- **Gate state hydration on reload — FIXED during 8C.** Original behavior: gate initialized from scratch on page load, so a browser refresh looked like "nothing happened today." Fix (landed): added `hydrateState()` method that reads `v_events_today` on mount + after login, replays each event against local arrays, rebuilds `state.B` (buses), `state.P` (workers), `state.agToday`, `state.visitors`, `state.vehicles`. Also auto-skips the login screen when `Sink.currentSession()` returns a persisted session. Guard can now refresh/logout/login freely.

## Known gaps carried forward

- Attendance dashboards have **no login** today — anyone with URL sees everything, including fines/money. Task #9 fixes. Document loud + clear until then.
- Manager dashboard shows one hardcoded manager's scope (production). Real scoping needs role_code resolution post-task-#9.
- `person_card` leans on `events` + `people_departments` + `bus_riders` — anything referencing leave/penalty will be stubbed until those systems exist.

---

## Testing checklist (fill in during 8C/8D)

- [ ] Main dashboard loads without JS errors when env.js missing.
- [ ] Main dashboard shows live data when env.js set + Supabase reachable.
- [ ] Gate tap → dashboard refreshes within 2 seconds (realtime).
- [ ] Person card renders for a real person with events.
- [ ] Person card renders cleanly for a person with no events (no crashes on empty).
- [ ] Bus drill-in shows the right riders for the right bus.
- [ ] Manager dashboard's scoped areas list matches production dept.
- [ ] Money fields visible (until task #9 — document).
- [ ] Mobile viewport (390px) layout preserved.
