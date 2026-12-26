# Admin app

**Audience:** developers / engineers extending the pilot.
**Companion for operators:** [`user-guides/admin.md`](../user-guides/admin.md) (Arabic).
**Status:** pilot. Ships with task #9 (auth) + task #12 (dynamic roster) complete.

---

## 1. Purpose

Single surface where the pilot's manager (taymour) can:

- View / edit narrative / delete event rows (audit cleanup on gate mistakes).
- Full CRUD on `people` — add workers, change PINs, reassign buses, stop/resume, soft-delete.
- Full CRUD on `buses` — drivers, grace minutes, roster status, virtual-bus flags.
- CRUD on reference data — gates, agency roles, visitor organisations, vehicle kinds, material kinds, five small enum lists, fifteen business-constant settings.

All writes land in Supabase with the manager's session token; RLS enforces that only a manager session can mutate these tables.

**Not in scope for the pilot admin app:**

- Multi-department / multi-place mappings (`people_departments`, `people_places`).
- HR records: hire date, annual leave days, penalty history.
- `event_codes` catalog edits.
- Bulk operations.
- Audit log of admin actions. Hard edits land directly; the only forensic trail comes from `events` itself.

Those gaps are deliberate and covered by the future "admin v2" effort.

---

## 2. Files

| File | Content |
| --- | --- |
| `apps/admin/index.html` | Template. Four tabs (الناس / العربيات / الحركات / إعدادات), plus one drawer per domain + a shared login screen. |
| `apps/admin/app.js` | Controller. One class `AdminApp` with all state + loaders + save handlers. |
| `apps/attendance/styles.css` | Shared via `<link>` from the admin HTML. No admin-specific CSS. |

Shared infra (no admin-specific code): `apps/shared/sink.js`, `apps/shared/runtime.js`, `apps/shared/env.js`.

---

## 3. Session lifecycle

Reuses the gate's auth primitives (see [`auth/implementation.md`](../auth/implementation.md)).

1. Admin opens `/admin/`. If `Sink.currentSession()` returns a manager session with `expiresAt > now`, the app hydrates it and renders the dashboard.
2. If no valid session: full-screen PIN pad. Guard-level PINs are rejected (`appRole !== 'manager'` → the orphan server session is cleaned up via `app_logout` RPC before the error is shown).
3. Session TTL = 8 hours. Every save/delete/create call fires `Sink.rpc('app_extend', {})` so an active manager never expires mid-flow.
4. Logout button in the header clears the local token and fires `app_logout`.

Cross-app session sharing: `SESSION_KEY = 'iea_sink_session_v2'` in `sink.js` is shared across gate/attendance/admin. Logging in once on any one of them makes the session available to the others.

---

## 4. Tabs

### الناس · People

Default landing tab.

- Fetches `/rest/v1/people?deleted_at=is.null` on mount.
- Chip filters by `kind` (`employee`, `manager`, `guard`, `engineer`, `supervisor`, `agency`, `admin`).
- Search box filters client-side on `name_ar`, `code`, `job_ar` (case-insensitive, Arabic + Latin).
- Row click → drawer with editable: `name_ar`, `job_ar`, `kind`, `role_code`, `shift`, `bus_id`, `phone`. `code` is read-only on edit, free-text on create.
- Edit-only actions:
  - **غيّر الـ PIN** (toggled via a button to prevent accidental resets). Calls `manager_set_person_pin(person_code, pin_plain)` RPC which bcrypts server-side.
  - **وقّف الحضور** / **رجّع للعمل** — toggles `stopped_at`.
  - **امسح الشخص** — soft-delete via `deleted_at = now()`. Two-tap confirm. Also closes the active `bus_riders` row, so the bus stops counting the person in `expected_count`.
- FAB **+ ضيف شخص** opens empty drawer. Required: `code`, `name_ar`.
- **Bus-rider sync** (important): when `bus_id` changes, `syncBusRider(personId, newBusId)` closes the current `bus_riders` row (`until = today`) and upserts a new one (`since = today, until = null`). The upsert uses the composite PK `(bus_id, person_id, since)` with `Prefer: resolution=merge-duplicates` so same-day reassignments don't 409.

### العربيات · Buses

- Fetches `/rest/v1/buses?deleted_at=is.null`.
- Search by `name_ar`, `code`, `origin`, `driver_name`.
- Drawer fields: `code` (immutable on edit), `name_ar`, `origin`, `shift`, `driver_name`, `driver_phone`, `daily_fare_egp`, `roster_status`, `due_offset_min`, `grace_min`, `is_self_transport`, `is_stay_at_factory`, `admin_note`. The late fine is not here: the gate uses the single `app_settings.bus_fine_egp_per_hour` rate, so `buses.fine_egp_per_hour` is not editable.
- Soft-delete only. Setting `deleted_at` cascades through FK: `bus_riders.bus_id` is `on delete set null`, so riders become bus-less. Manager reassigns them from the People tab.

### الحركات · Events

- Date picker at top (defaults to today Cairo). Prev/next day buttons + `النهاردة` quick-reset.
- Kind-chip filter (`الكل` / `حضور` / `عربيات` / `زوار` / `نقل` / `البراء` / `أمن`) — filters client-side on code prefix (`EVT-ATT-`, `EVT-BUS-`, etc.).
- Row click → drawer. Fields are read-only EXCEPT `narrative_ar`. Rationale: hard-editing payloads/timestamps breaks event-driven analytics; manager either leaves a correction note or deletes the row and lets the guard re-log.
- Delete = hard `DELETE events` with two-tap confirm. Hidden on cancelled events (the `EVT-CANCEL` row references them).
- Cancelled events are struck through with a `ملغية` badge. Cancellations are looked up by event-id range, because the cancel row can fall on a later day.
- 60 s poll while on this tab to catch new gate activity; polling skips when the drawer is open.

### إعدادات · Settings

One scrollable tab with three section types:

- **Simple lookups** (5 tables: `gates`, `agency_roles`, `visit_orgs`, `vehicle_kinds`, `material_kinds`). Each row = `{code, name_ar, sort_order}`. Add / edit / soft-delete. New items get `sort_order = max + 1`. Adding the code of a soft-deleted item restores it with the new name (`insertOrRestore`); a live item is never overwritten. Same for `enum_options`, per category.
- **Numeric settings** go through `parseSettingValue`: plain digits only, because the gate reads `app_settings.value` with `parseInt` / `parseFloat` and `"2,000"` would become 2.
- **Enum options** (5 categories inside `enum_options`): `break_kind`, `rest_reason`, `tout_reason`, `fm_reason`, `self_reason`. The drawer pre-fills the category when adding from a specific section.
- **Business constants** (`app_settings`, 15 rows). Each row is a `{key, value, kind, description_ar}`. **Edit-only** — adding new keys would require a code change elsewhere, so the create path is intentionally omitted.

Edits to the simple lookups and enum_options take effect on the gate's next refresh (loadRoster re-fetches). `app_settings` edits also flow through loadRoster — same next-refresh semantics.

---

## 5. Data flow

```
┌──────────┐   PATCH / INSERT / DELETE   ┌───────────┐
│  admin   │ ─────────────────────────▶  │  Supabase │
│   app    │   x-app-session-token       │   tables  │
└──────────┘                             └───────────┘
      │                                         │
      │ loadRoster()                            │ RLS: app_current_role() = 'manager'
      ▼                                         │
┌──────────────────────────┐                    │
│  gate / attendance apps  │ ◀──────────────────┘
│  (next refresh picks up  │   SELECT (anon or session)
│  admin's changes)        │
└──────────────────────────┘
```

Every admin write includes `x-app-session-token` via the shared `headers()` helper in `sink.js`. The RLS policies on each table (set up in task #9) call `app_current_role()` which looks up the token in `app_sessions` and returns `'manager'` for authorized writes.

---

## 6. State shape (relevant slices)

```js
{
  tab: 'people' | 'buses' | 'events' | 'settings',
  mgrSession: { token, personId, nameAr, expiresAt } | null,
  pinInput: '', pinError: '',

  // People tab
  people: [...], peopleLoading, peopleError,
  peopleKind: 'all', peopleSearch: '',
  rolesList: [...], busesList: [...],      // dropdown sources
  personDrawer: { mode: 'edit'|'create', row?, inputs, pinInput, showPinField, formError, saving, confirmingDelete } | null,

  // Buses tab
  buses: [...], busesLoading, busesError, busesSearch,
  busDrawer: { mode, row?, inputs, formError, saving, confirmingDelete } | null,

  // Events tab
  events: [...], eventsLoading, eventsError,
  eventsDate: 'YYYY-MM-DD', eventsKind: 'all',
  drawer: { row, narrInput, formError, saving, confirmingDelete } | null,

  // Settings tab
  settingsData: {
    gates: [...], agency_roles: [...], visit_orgs: [...],
    vehicle_kinds: [...], material_kinds: [...],
    enum_options: [...], app_settings: [...],
  },
  settingsLoading, settingsError,
  settingsDrawer: { kind: 'simple'|'enum'|'setting', table, row?, inputs, saving, error, confirmingDelete } | null,
}
```

---

## 7. Drawer pattern

Every tab uses the same bottom-sheet drawer pattern:

1. Row tap → `openXxxDrawer(row)` creates a state slot with the row + an `inputs` copy for editing.
2. Each form input calls `patchXxxInputs({ field: value })` which clones the drawer's `inputs` and setStates.
3. Save button validates → calls `Sink.update(table, filter, patch)` or `Sink.insert(table, row)` or an RPC → on success closes drawer + re-fetches + extends session.
4. Delete uses a 2-step inline confirmation (same drawer, buttons flip to "متأكد؟ لا / امسح").
5. Close button or clicking outside the sheet → `closeXxxDrawer()` nulls the state slot.

Shared pattern lives in each tab's dedicated handler set because the input shapes differ (person has 7 fields + PIN + delete; settings drawer has 3 sub-shapes). Intentionally not abstracted — the duplication is readable; the abstraction would hide which drawer does what.

---

## 8. RLS matrix (abbreviated)

Full matrix in [`auth/implementation.md`](../auth/implementation.md). Admin cares about:

| Table | manager session can | notes |
|---|---|---|
| `people` | SELECT, INSERT, UPDATE | no DELETE; uses soft-delete pattern |
| `buses` | SELECT, INSERT, UPDATE | soft-delete |
| `bus_riders` | SELECT, INSERT, UPDATE, DELETE | history preserved via `until` |
| `events` | SELECT, INSERT, UPDATE, DELETE | hard delete — accepted trade-off |
| `agency_roles`, `visit_orgs`, `vehicle_kinds`, `material_kinds`, `gates` | full CRUD | soft-delete via `deleted_at` |
| `enum_options` | full CRUD | soft-delete |
| `app_settings` | SELECT, UPDATE | no INSERT/DELETE exposed by UI |

---

## 9. What propagates where

| Admin change | Affects |
|---|---|
| Add / edit / delete a person | Gate next-login roster; attendance next-poll counts |
| Change a person's bus (`bus_riders` write) | Gate next-login; attendance next-poll |
| Reset a person's PIN | Immediately — next login attempt uses the new hash; existing sessions stay alive until TTL |
| Soft-delete a person | `app_login` immediately rejects (RPC filters `deleted_at is null`); gate/attendance on next refresh |
| Edit/delete an event | Attendance next-poll; gate doesn't read `events` except via `hydrateState` on refresh |
| Change a bus (any field) | Gate next-login; dashboard next-poll |
| Add/edit/delete a lookup (gates, agency_roles, etc.) | Gate next-login's picker dropdowns |
| Change an `app_settings` value | Gate next-login's business constants (fines, grace, break totals, shift windows) |

Admin writes are **not** live-pushed to open gate / attendance sessions. Those apps refresh on their own cadence (gate = manual reload, attendance = 30 s poll). A pilot-level trade-off.

---

## 10. Known limitations (post-pilot queue)

1. **No audit of admin edits.** `UPDATE events` and `DELETE events` leave no server-side record of who changed what. If this becomes problematic, add an `admin_audit` table + triggers.
2. **No role granularity within `manager`.** Any manager session has full CRUD on everything. Future: `role_code`-based scoping (e.g. HR manager can edit `people` but not `app_settings`).
3. **`app_settings` is edit-only via UI.** Adding a new key needs a code change in the gate too; the UI doesn't support that.
4. **Session tokens in localStorage.** XSS would steal them. Acceptable for the pilot's threat model (factory network, no public exposure).
5. **No pagination.** Lists are capped at 200 events / 500 people. Pilot scale; revisit if the factory grows.

---

## 11. Testing

Smoke test in `docs/handover.md` under "Task #12 completion checklist" covers:

1. Admin login → people tab shows roster.
2. People edit → gate reflects on refresh.
3. Setting change → gate reflects on refresh.
4. Event delete → attendance reflects on poll.
5. New worker via gate → admin shows "مش معتمد من HR" chip.
