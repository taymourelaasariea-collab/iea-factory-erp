# Design Notes

Rationale for non-obvious schema choices. Paired with `migrations/20261224120000_init.sql` and `erd.md`.

---

## 1. One person, multiple departments and multiple places

### The decision

- `people.department_id` and `people.place_id` **removed** from the base table.
- Membership now lives in two M2M junction tables:
  - `people_departments(person_id, department_id, is_primary, since, until, note_ar)`
  - `people_places(person_id, place_id, is_primary, since, until, note_ar)`
- A person can belong to **any number** of departments and work at **any number** of places simultaneously.
- Each junction row has a `since/until` range — reassignments keep history.
- `is_primary` marks the home department / usual place. At most **one primary per person per axis at a time**, enforced by a partial unique index.

### Why

Factory reality surfaces several multi-membership patterns:

| Case | Example | How it lands in the schema |
|---|---|---|
| **Formal dual role** | A production supervisor who also supervises packaging | Two rows in `people_departments` (PRD + PK), one marked `is_primary` |
| **Borrowed labour** | Mixer loaned to the weigh room for a shift | A new row in `people_places` with `note_ar = 'إعارة ليوم'`, `is_primary = false`, `until = tomorrow` |
| **Rotates between stations** | Packer who moves between PK-S and PK-W | Two `people_places` rows, no primary |
| **Substitute coverage** | Warehouse helper acting as backup guard | Second `people_departments` row (SEC alongside WHS) plus a `people_places` row for `GATE-P` |

A single-column FK can't represent any of these. A `text[]` would — but loses history, typed FKs, and per-assignment notes. The junction table pattern buys us all three.

### Querying

- "What's this person's home department?"
  `select d.* from people_departments pd join departments d on d.id = pd.department_id where pd.person_id = $1 and pd.is_primary and pd.until is null`
- "Who's in Production today?"
  `select p.* from people p join people_departments pd on pd.person_id = p.id where pd.department_id = <PRD> and pd.until is null`
- "Who's ever worked at `S1-OVN`?"
  Same as above but on `people_places`, drop the `until is null` filter.

### What the gate app will see

The roll-call screen still needs `job · place · bus`. The place to show is **the current primary place** (or the first current place if no primary is set). Code sketch: a view like `people_current_primary_place` that cleans the join for the common UI case. Will land in a follow-up migration once we've validated the query shape against the actual gate code.

---

## 2. Guard sessions — how they start and end

### Start

A session row is inserted by the `validate_pin(pin, device_fingerprint)` RPC when a guard logs in. `started_at` defaults to `now()` — server-authoritative, device clock plays no role.

### End — two mechanisms in the pilot, a third deferred

1. **Same-device re-login closes prior session.** `validate_pin` first runs:
   ```sql
   update guard_sessions
      set ended_at = now()
    where device_fingerprint = <the posted fingerprint>
      and ended_at is null;
   ```
   Then inserts the new session. One physical device, one active guard at a time.

2. **Explicit logout.** The gate app has a logout button (`state.screen = 'login'` on tap). It'll post to an endpoint that closes the current session. Clean sign-off.

3. **Shift-end sweep (deferred — see §4).** Originally planned as `close_stale_sessions()` called by pg_cron at 19:35 and 07:35 Cairo time. Dropped from the pilot profile because open sessions are harmless for a 1-week pilot and the function can be added back without a schema migration when needed. Tracked in task #11.

### Why the 5-minute buffer?

Plain shift officially ends 19:30. The guard still has to walk every bus out, confirm every departure. Closing at 19:35 gives a small wind-down window without stretching into the night.

### Why 07:35 for night-shift close (not 07:30)?

Day shift officially starts 07:30 (plain) / 07:00 (wafer). The night guard hands over to the day guard just after. Closing at 07:35 ensures the handover window is covered by the night guard's session, not a gap.

### What `started_at` is NOT

- Not the guard's physical arrival at the gate. (That's a `people` attendance event, which guards currently don't emit — they are themselves the writer.)
- Not shift start. (Shift is a role-level concept; a session is just a device-login window.)

### What a closed session looks like

A single row in `guard_sessions` with both `started_at` and `ended_at` populated. No separate "session_events" table. If we need per-session action aggregates later, we query `events` filtered by `by_person_id` and time range.

---

## 3. `agency_requirements` — the deep dive

This is the table the user flagged for more detail. Covering purpose, lifecycle, columns, how the gate app uses it, how it relates to events, and the edge cases that will come up.

### 3.1 What it is

One row per `(date, role)`. Example for 2026-12-24:

| date | role | required_count | set_by | source | note_ar |
|---|---|---|---|---|---|
| 2026-12-24 | إنتاج | 8 | HR | manual | — |
| 2026-12-24 | نظافة | 3 | HR | manual | — |
| 2026-12-24 | مخازن | 0 | — | carry_forward | — |

The `required_count` is a **target**, not a limit. If 12 agency workers show up and we only asked for 8, we don't turn 4 away — the agency over-delivered. The target drives:

- A live tally on the gate's home screen: *"Agency: جه 7 من 11 مطلوبين"*.
- An alert when the morning window closes and we're short.
- A shift-end summary row for HR showing requested vs. delivered.

### 3.2 Who sets it, and when

Four sources, reflected in the `source` column:

| `source` | Who | When | How |
|---|---|---|---|
| `manual` | HR or production manager | Previous evening | Enters next day's needs in the HR / prod-mgr app (that app doesn't exist yet; for the pilot, the guard or HR sets it via the gate app's ± buttons) |
| `carry_forward` | System | Automatic at midnight | If no row exists for a given (date, role), a cron job copies yesterday's count forward. Prevents a blank day. |
| `production_plan` | System (future) | When a weekly plan is published | If the plan says "500 cartons Rich Bake on Monday," a formula like `ceil(cartons / 50) + 3` writes production and cleaning requirements. Not built yet — placeholder source. |
| `manual` (guard adjustment) | Guard | Any time during the shift | ± buttons in the gate app. Guard says "prod mgr called, needs 2 more production for a surge." |

**Audit trail:** every change to a row overwrites it (PK is `(date, role)`), but `set_by` and `updated_at` tell us who touched it last. If we need full change history, we add a trigger that writes `EVT-AG-REQ-CHG` events — but that's overkill for the pilot.

### 3.3 Why a separate table, not a column on something else

- **Not a column on `people`:** agency workers come from an external agency; the roster varies daily.
- **Not a column on `agency_workers`:** `agency_workers` is a recognition registry ("we've seen this name before"), not a demand plan.
- **Not a free-text field somewhere:** needs to be filterable, comparable, and time-series over months.

The natural grain is `(date, role)`. One row per combination. Standalone table.

### 3.4 How the gate app uses it

The home screen renders the agency tile with a sentence like:

> مكتب البراء — جه **7** من **11** مطلوبين (إنتاج 5/8، نظافة 2/3)

That sentence is built from:

```sql
select r.role,
       r.required_count,
       (select count(*) from events e
         where e.code = 'EVT-AG-ARR'
           and e.at_server::date = r.date
           and e.payload->>'role' = r.role) as arrived
  from agency_requirements r
 where r.date = current_date;
```

The guard's ± buttons on the agency screen update `required_count` directly:

```sql
update agency_requirements
   set required_count = required_count + 1,
       set_by = current_person_id(),
       source = 'manual'
 where date = current_date and role = $1;
```

### 3.5 Relationship to events

**`agency_requirements` holds the target. `events` holds reality.** They never FK to each other; they're joined on `(date, role)` at query time.

Shift-end summary SQL (what HR will see):

```sql
select r.role,
       r.required_count as requested,
       coalesce(a.arrived, 0) as arrived,
       r.required_count - coalesce(a.arrived, 0) as missing,
       coalesce(l.late_minutes_total, 0) as agency_late_minutes
  from agency_requirements r
  left join (select payload->>'role' as role, count(*) as arrived
               from events
              where code = 'EVT-AG-ARR'
                and at_server::date = current_date
              group by payload->>'role') a on a.role = r.role
  left join (select payload->>'role' as role,
                    sum((payload->>'late_min')::int) as late_minutes_total
               from events
              where code = 'EVT-AG-ARR'
                and at_server::date = current_date
              group by payload->>'role') l on l.role = r.role
 where r.date = current_date;
```

### 3.6 Financial consequence

Agency lateness is charged **to the agency, not to us** (owner's rule, 21 Dec 2026):

> أجر العامل في اليوم ÷ ساعات الوردية × وقت التأخير × عدد العمال المتأخرين
> = 400 EGP ÷ 12 hrs ÷ 60 min × late_min × count

The fine is computed from `EVT-AG-ARR` events (each has `late_min` in payload), **not** from `agency_requirements`. The target table says "we asked for 8"; events say "4 arrived at 8:00 and 4 arrived at 8:45"; the fine math runs on the second set.

**Missing workers** (requested 8, got only 7) don't generate per-worker fines — because the missing one has no event. HR raises that as a conversation with the agency separately. The shift-end summary surfaces it.

### 3.7 Edge cases

| Case | How the table handles it |
|---|---|
| **Friday (factory closed)** | Row exists with `required_count = 0`. `source = 'carry_forward'` if auto; `'manual'` with `note_ar = 'يوم جمعة'` if explicit. |
| **No row for today at all** | Carry-forward cron (not yet built) will create one from yesterday. Until that cron exists, the gate app shows "0 of 0 required" and we lose the target. Acceptable short-term. |
| **Guard overshoots ± into negative** | Check constraint `required_count >= 0` rejects. UI prevents in practice. |
| **New role appears** (e.g. agency starts sending maintenance labour) | Insert a new row with the new role name. No schema change. Role names are free text per owner rule — enforcement is at the UI pick-list, not the DB. |
| **Half-day requirement** (e.g. 5 in the morning, 3 switch to overtime) | Not representable in current shape (one row per role per day). If this becomes a pattern, we add `shift` to the PK. Deferred until we see it. |
| **Requirement changed mid-day** | The row is overwritten. `set_by` and `updated_at` reveal who/when. If we need full history, add a trigger-based audit table later. |
| **Agency sends a worker for a role we didn't request** | `EVT-AG-ARR` fires with `payload.role = 'نظافة'` even though `agency_requirements` has no row for `نظافة` today. Dashboard shows "arrived 1, requested 0" — surfaces the mismatch to HR. |

### 3.8 Who can change it

Per RLS: GM, HR, and the guard on duty (`role_code = 'SEC-5-GRD'`). Rationale:
- HR plans ahead.
- Guard needs field adjustment ("prod mgr just called").
- GM has blanket write.
- Nobody else — department managers can't bump up agency count without going through HR.

### 3.9 What it is NOT

- Not a payroll table. Payroll derives from `EVT-AG-ARR` + agency wage rates.
- Not a hiring table. Permanent hires go through `people` + `EVT-HR-HIRE`.
- Not a planning table. The production plan in the (future) prod-mgr app computes a suggested requirement and writes here with `source = 'production_plan'`; the plan itself lives elsewhere.
- Not a sign-in. Agency workers sign in with `EVT-AG-ARR` events, one per person.

### 3.10 Follow-ups once the pilot runs

1. **Carry-forward cron** — add at the same time as `close_stale_sessions` (§4).
2. **View `v_agency_today`** — a SQL view that joins requirements to today's arrivals and surfaces `missing_count`, `late_minutes_total`, `fine_egp_estimate`. Removes the ad-hoc joins from the gate app.
3. **Weekly rollup view** — for HR's weekly agency-performance review.
4. **Audit history** — only if HR asks for it. Right now `set_by` + `updated_at` is enough.

---

## 4. Admin-operability columns

Owner-level CRUD needs plumbing on every table that an admin will reasonably edit. We added two columns to the right tables:

| Column | Type | Meaning |
|---|---|---|
| `admin_note` | `text` | Free-form note from an admin — "imported from Dec xlsx", "confirmed by HR 2026-12-25", "driver changed, new number pending" |
| `deleted_at` | `timestamptz` | Soft-delete marker. Non-null = this row is hidden from the apps |

### Where they live

| Table | `admin_note` | `deleted_at` | Notes |
|---|---|---|---|
| `departments`, `places`, `roles`, `event_codes` | ✓ | ✓ | Lookup tables — rarely touched but need admin operability |
| `buses` | ✓ | ✓ | + `driver_phone` for HR contact |
| `people` | ✓ | ✓ | + `phone`. Note: `deleted_at` ≠ `stopped_at`. The latter is a business state ("employee abandoned the job"); the former is admin housekeeping ("this row was wrong and should be hidden"). |
| `agency_workers`, `visitor_book`, `vehicle_book` | ✓ | ✓ | + `phone` (where meaningful) |
| `bus_riders`, `people_departments`, `people_places` | ✓ | — | Junction tables use `since`/`until` for history; `deleted_at` would be redundant. `admin_note` captures why a reassignment happened. |
| `agency_requirements` | existing `note_ar` | — | Already has a note column from the design-notes §3 pass. Hard delete OK since PK is `(date, role)`. |
| `events`, `guard_sessions` | — | — | Append-only. Never edited or soft-deleted. Corrections flow via `EVT-CANCEL` + a new event. |

### What this means for the apps

- **Read paths (attendance dashboards, gate app lookups)** should always filter `WHERE deleted_at IS NULL`. Views in the attendance-views migration (task #8 prep) will bake this in.
- **The admin UI (deferred)** reads and writes these columns directly. For the pilot, admin edits happen via Supabase Dashboard → Table Editor (service_role bypasses RLS).
- **`admin_note` is observable to the apps** today — nothing hides it. If an admin writes something sensitive in there, it's visible to anyone with dashboard access. If this becomes a problem, we add a per-column visibility rule in task #11.

---

## 5. Pilot function profile — what we kept and what we dropped

The pilot schema ships with **2 Postgres functions + 1 trigger**, not the 7 originally drafted. Everything else moved to the client or was deferred. This section says why, and what to add back when.

### Kept

| Function | Reason it's load-bearing |
|---|---|
| `set_updated_at()` (trigger) | Needed on tables with `updated_at` columns. Cheap. Keep. |
| `set_person_pin(code, pin_plain)` | Called by `scripts/apply_seed.mjs` to bcrypt-hash guard PINs at seed time. Granted to `service_role`, revoked from `anon`. |
| `validate_pin(pin, device_fingerprint)` | Guards don't have email, so Supabase magic-link doesn't fit. This custom RPC is the only way to log a guard in safely (PIN hash never leaves the DB). Also handles substitute-login detection + prior-session close + `EVT-SEC-SUB` emission. |

### Deferred — all to task #11

| Function | Why it's safe to skip in the pilot | Add back when |
|---|---|---|
| `current_person_id()` | Depends on `auth.uid()`. In the pilot nobody is `authenticated` from Supabase's perspective (we use custom PIN-RPC, not Supabase Auth), so the function always returns null. Removed entirely — zero usages. | Alongside `events_insert_self` restoration, when real Supabase Auth JWTs flow through on every request. |
| `current_role_code()` | Only called by `is_gm_or_hr()` and `can_see_money()` — both deferred. | Either of those comes back. |
| `is_gm_or_hr()` | In the pilot, nobody writes to lookup tables from the UI. Seeds go through service_role. No "GM/HR only" write gate needed. | The management apps start writing (Manager dashboard adds a department, HR edits a role). |
| `can_see_money()` | Money columns leak today anyway (see `docs/attendance-audit-2026-12-24.md` §7.1). Fixing the leak + locking it behind this helper is one hardening pass. | Attendance dashboard wiring (task #8). |
| `server_now()` | `events.at_server` defaults to DB `now()` on insert — writes stamp correctly without a client RPC. | Clock drift becomes an observed problem. |
| `cancel_event()` | The gate app inserts `EVT-CANCEL` rows directly. The 3-minute check stays client-side (already enforced at `apps/gate/app.js:314`). | A malicious client is a realistic threat (not yet). |
| `close_stale_sessions()` | Sessions outliving the shift do no harm. `validate_pin()` already closes same-device prior sessions on each new login. | Audit reports surface "ghost" open sessions, or when cross-shift handover gets tested. |

### RLS what-exists-today

**Reads (anon + authenticated):** `departments`, `places`, `roles`, `event_codes`, `buses`, `people`, `bus_riders`, `people_departments`, `people_places`, `agency_workers`, `visitor_book`, `vehicle_book`, `agency_requirements`, `events`.

**Writes:**
- `events` — insert allowed for anon + authenticated (no `by_person_id` check — pilot trust model).
- `agency_workers`, `visitor_book`, `vehicle_book` — all operations allowed for anon + authenticated (gate upserts on new names/plates).
- `guard_sessions` — explicit `using (false) with check (false)` deny on all direct ops. `validate_pin()` runs as SECURITY DEFINER and bypasses.
- Everything else (`people`, `buses`, `bus_riders`, `people_departments`, `people_places`, `agency_requirements`) — **no write policies defined → RLS default-denies** anon + authenticated. Admin edits go through `service_role` (Supabase Dashboard → Table Editor or `scripts/apply_seed.mjs`).

**Column revokes:** `people.pin_hash` revoked from anon + authenticated. **Known-partial** — Supabase's default role grants may override; smoke testing confirmed anon could still read hashes. Task #11 should rework as `revoke select on people` then `grant select (<non-sensitive-cols>)`.

**Trust model for events.** The gate device uses the anon key for all writes. The guard's identity comes from `validate_pin` (PIN-protected, SECURITY DEFINER), which returns a `person_id`. The client echoes that as `by_person_id` on every insert. If someone exfiltrates the anon key they can forge events pretending to be any guard. Mitigations: pilot URL not public, PINs stored as bcrypt hashes in DB, pilot time-limited. Task #11 adds the server-side check once real auth lands.

### Client side — the event sink

`apps/shared/sink.js` is the thin fetch-based client that wraps all of this. It exposes `Sink.validatePin`, `Sink.setSession`, `Sink.log(code, payload, narrativeAr)`, `Sink.cancel(id, origCode, origPayload, origNarrative)`, `Sink.onStatus(fn)`, and `Sink.isOnline()`. No offline queue — when network fails after 3 retries over 15s, status flips to `'offline'` and the UI greys out with a paper-fallback banner (Level A per the pilot plan). Upgrade path to Level B (in-memory queue) or Level C (IndexedDB) is tracked in task #11 if factory wifi proves worse than expected.
