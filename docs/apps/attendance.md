# Attendance dashboard

Read-only dashboard wired to Supabase. Source: [`apps/attendance/`](../../apps/attendance/). User guide: [Arabic](../user-guides/attendance.md). History: [change log](../changelogs/attendance.md).

**Status:** post-task-#9. Login required; was previously URL-accessible.

| Page | For | Shows |
| --- | --- | --- |
| `attendance/` | Logged-in managers | Whole factory: today's attendance, late list, gate timeline, monthly chart |
| `attendance/manager/` | (Deferred to admin v2 — currently dormant, static page) | Scoped manager view |

## Login

Since task #9 the attendance dashboard renders a full-screen PIN pad before showing any data. Flow:

- On mount, `hydrateSession()` reads `Sink.currentSession()`. A valid manager session (`appRole === 'manager'`, `expiresAt > now`) skips straight to the dashboard.
- Otherwise the PIN pad renders. `Sink.validatePin(pin)` calls the `app_login` RPC. Guard PINs are rejected with "الـ PIN ده مش للمدير" (the orphan server session is cleaned up).
- Session TTL: 8 hours. No `app_extend` calls here because the dashboard is read-only — the 8h clock runs down regardless.

## State slices

```js
{
  // Navigation
  tab: 'today' | 'late' | 'gate' | 'month',
  gf: 'all' | 'b' | 'w' | 'v' | 'c',   // gate-timeline filter
  shift: 'day' | 'night',
  person: null | id,
  bus: null | id,
  hist: [...],

  // Data from Supabase (fetched by refreshAll every 30s)
  insideNow, buses, areas, absent, late, gateEvents, monthly, onBreak, monthKpis,
  busRidersIndex, peopleByCode,

  // Last-known-good cache (localStorage)
  lastUpdated: Date | null,

  // Manager session
  mgrSession: { token, personId, nameAr, expiresAt } | null,
  pinInput: '', pinError: '',

  // Drill-ins
  personCard: null | { ... },
}
```

## Data sources

| State slice | View / endpoint |
|---|---|
| `insideNow` | `GET /rest/v1/v_inside_now` (single row) |
| `buses` | `GET /rest/v1/v_buses_today?order=due_min.asc` |
| `areas` | `GET /rest/v1/v_areas_today?order=department_code.asc` |
| `absent` | `GET /rest/v1/v_absent_today?order=marked_at.desc` |
| `late` | `GET /rest/v1/v_late_today?order=lateness_min.desc` |
| `gateEvents` | `GET /rest/v1/v_gate_timeline?order=at_server.desc&limit=100` |
| `monthly` | `GET /rest/v1/v_monthly_attendance?order=day.asc` |
| `onBreak` | `GET /rest/v1/v_on_break_now` |
| `monthKpis` | `GET /rest/v1/v_month_kpis` (single row) |
| `busRidersIndex` | `GET /rest/v1/bus_riders?until=is.null&select=...,people(...),buses(...)` |
| `personCard` | `POST /rest/v1/rpc/person_card { p_id: uuid }` |

All views defined in `supabase/migrations/20261225120000_attendance_views.sql`.

## Refresh pattern

- **On mount**: `hydrateCache()` → `hydrateSession()` → `refreshAll()`.
- **Polling**: `setInterval(refreshAll, 30_000)`.
- **Manual**: refresh button in the header.
- **Session countdown tick**: `setInterval(tickSession, 60_000)` — updates the header countdown + flips back to anon if the session expired.

## Last-known-good cache

Stored in `localStorage['att_lkg_v1']` after every successful `refreshAll`. On mount, if cache age < 24h, KPIs render from cache while the live fetch runs in the background. Reduces the "empty dashboard for 300ms" flicker on cold loads.

## Offline overlay

Shared with gate and admin. `Sink.onStatus` subscription triggers a full-screen dim red banner when status flips to `offline`. Blocks all clicks beneath. Cached KPIs remain visible through the dim so the manager isn't staring at zeros while offline.

## Widgets per tab

### Today
- 4 KPI tiles: present / expected / late / absent counts (from `v_inside_now` + `v_late_today` + `v_absent_today`).
- Area grid: `v_areas_today` rows.
- Bus arrival/departure cards: `v_buses_today`.
- Absent list.
- "Out now" count from `v_on_break_now`.

### Late
- 2 cards: late buses (filtered from `v_buses_today`), late people (`v_late_today`).

### Gate
- 3 KPI tiles in the header: workers inside, visitors inside, vehicles inside (from `v_inside_now`).
- Timeline of today's events with filter chips (uses `v_gate_timeline.ui_category`).

### Month
- Day-by-day attendance chart from `v_monthly_attendance` (shows only days with data, no zero-padding).
- Month KPIs: avg attendance %, late count, late fines, absence count (from `v_month_kpis`).

## Deferred

- Manager-scoped page (`attendance/manager/`): was planned to show one department only. Rolled into admin v2 since admin app covers the CRUD use case.
- Realtime subscriptions (was task #8 sub-batch 8E): deferred. 30s polling is adequate for pilot.
