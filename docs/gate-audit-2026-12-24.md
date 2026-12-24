# Gate App Audit — 2026-12-24

**Purpose:** Catalog everything the gate app does so we can design the Supabase schema (task #3) and the event-sink wiring (tasks #6, #7) against a complete picture, not guesses.

**Scope:** `apps/gate/app.js` (971 LOC), `apps/gate/index.html` (749 LOC), `apps/gate/styles.css` (14 LOC).

**Status:** Complete. Read line-by-line.

---

## 1. Architecture snapshot

Single React class component `GateApp extends AppRuntime.View` → ~160 derived keys returned from `renderVals()` → consumed by `<template id="app-template">` via the shared runtime engine. One file, one component, no routing library — screens are selected by `s.screen` + conditional `<sc-if>` blocks in the template.

Mount: `AppRuntime.mount(GateApp, {"nightShift": false})`. URL query params override defaults, so `?nightShift=true` flips to night-shift mode (used by smoke test).

**Zero dependency on `master-data.json`.** All people, buses, visitors, vehicles are hand-typed arrays in `app.js` (lines 99–158). This differs from the production-manager app, which embeds `master-data.json` via the Python script. When we wire to Supabase, these arrays become `SELECT`s.

---

## 2. State model (constructor, lines 229–267)

| Slice | Shape | Purpose |
|---|---|---|
| `screen` | string | View selector: `login`, `register`, `home`, `bus`, `newW`, `worker`, `agency`, `visitor`, `vehicle`, `late`, `inside`, `log` |
| `user` | int 0/1 | Index into `GUARDS` (two guards: `رجب حامد`, substitute `رجب خليفة`) |
| `pin`, `pinErr` | string | Login form |
| `devices` | string[] | Per-guard: `'this'` if this device is claimed, else TBD — first login claims |
| `online` | bool | Simulated connectivity, driven by `online`/`offline` window events |
| `log` | entry[] | Append-only, newest-first, truncated to 80. Each: `{m, text, by, sent, id, at, before, after, meta, undone?, isUndo?}` |
| `toast`, `lastId` | string, int | One-line banner + id of last commit for one-tap undo |
| **`P[k]`** | per-worker | `{st: 'out'\|'in'\|'tout', arr, absent, stopped, via: 'bus'\|'self', outAt, toutAt, reason, restWhy, brk, pray, rest, breaks[], brkLate, lateBy, why, chg, chgStart}` |
| **`B[bi]`** | per-bus | `{arr, confirmed, left, fm, fmL}` where `fm`/`fmL` = `{r, photo, wit[], st}` (force majeure on arrival / on departure) |
| `busSel`, `busMode` | int, string | Current bus + sub-mode: `''`\|`'leave'`\|`'fm'` |
| `draftAbs`, `stay` | dict[k→bool] | Checkboxes for roll-call & overtime-at-departure |
| `wBus`, `wK`, `wMode`, `wAg`, `wFrom`, `fTab` | — | Worker card state: which bus, which worker, which sub-mode (`'why'`\|`'chg'`\|`'tout'`\|`'brk'`\|`'rest'`\|`''`), agency name if `wBus === -2`, where we came from, file tab (`now`\|`leave`\|`pen`\|`info`) |
| **`agToday`** | obj[] | Today's agency arrivals: `{name, role, arr, out, tout, reason, isNew}` |
| `agReq` | dict[role→int] | Required headcount per role: `{إنتاج: 8, نظافة: 3, مخازن: 0}` |
| `agKnown` | [name,role][] | Agency recognition list (grows when a new one is added) |
| `agRole`, `agName`, `agShot`, `agErr`, `wAg` | — | New-agency form drafts |
| **`visitors`** | obj[] | `{name, company, org, host, n, at, out}` |
| `expected` | obj[] | Pre-booked incoming visitors `{name, company, org, host, at, done}` |
| `vBook` | obj[] | Visitor recognition book (recurring individuals) |
| Form drafts | — | `vName, vOrg, vHost, vN, vShot, vErr, vCo, vCompany, vKnown` |
| **`vehicles`** | obj[] | `{plate, kind, mat, sup, gate, driver, at, out}` |
| `vhBook` | obj[] | Vehicle recognition book by plate: `{plate, company, kind, mat, drivers[]}` |
| Form drafts | — | `vhCo, vhCompany, vhKnown, vKind, vMat, vSup, vPlate, vGate, vDriver, vhShot, vhErr, vhTab` |
| `exitIdx, exitDoc, exitLoad, exitErr` | — | Truck-exit modal (requires permit # for finished goods, load type for raw supply) |
| `inTab`, `lateTab` | string | Tab state for inside/late screens |
| New-worker drafts | — | `nwName, nwJob, nwG, nwShot, nwErr, nwBus, nwFrom` |

**All state lives in React memory.** Reload = total loss. Lines 231–267 even seed demo state on construction (2 buses arrived, 1 bus en route, 3 agency workers in, 1 vehicle supplying flour).

---

## 3. The `commit()` method — the single write path (lines 304–313)

Every durable mutation goes through `commit(patch, text, stay, meta)`:

1. Snapshot full state before & after (only the slices in `snap()`: `vBook, vhBook, P, B, agToday, agKnown, visitors, vehicles, expected`).
2. Create log entry `{m: nowMin(), text, by: guard.name, sent: online, id: uid++, at: nowMs(), before, after, meta}`.
3. Prepend to `log`, truncate to 80, clear `before`/`after` on entries older than `UNDO_MS + 60s` to save memory.
4. Apply `patch` to state. Toast = `text` (with "· اتحفظ على الموبايل" suffix if offline).

**Critical finding: `text` is a narrative Arabic string, not an `EVT-*` code.** The gate app never references any of the 46 event codes from `docs/architecture/events-and-alerts.md`. The one exception is line 363, which includes `EVT-SEC-SUB` as literal text in the substitute-login toast — but still as a string, not a structured field.

**Implication for Supabase wiring (task #7):** we need to tag every `commit()` call with the appropriate `EVT-*` code before posting. The mapping below is the specification for that work.

---

## 4. Every mutation — mapping to events

All line refs are in `apps/gate/app.js`. Each row is a call site that mutates state. Column "EVT" is the code to attach when wiring to Supabase (derived from `docs/architecture/events-and-alerts.md`).

### 4.1 Authentication / guard session

| Line | Trigger | State change | EVT |
|---|---|---|---|
| 363 | Substitute guard enters correct PIN on unclaimed/other device | `user`, `screen='home'` + log entry explicitly mentioning `EVT-SEC-SUB` | **EVT-SEC-SUB** |
| 737 | First login on fresh device → `confirmRegister` | `devices[user]='this'` (no commit, just setState) | **EVT-SEC-REG** (new, not in doc — propose) |
| 738 | Logout | `screen='login'` (no commit) | — |

### 4.2 Bus arrival & roll-call

| Line | Trigger | State change | EVT |
|---|---|---|---|
| 793–795 | "عربية وصلت" button | `B[bi].arr = now` | **EVT-BUS-ARR** (new — propose) |
| 809–814 | Save force-majeure on bus arrival | `B[bi].fm = {r, photo, wit[], st}` | **EVT-BUS-FM** (new — propose) |
| 818–821 | "تأكيد الحضور" (confirm roll call) | For each rider: `P[k].st='in'/arr/via='bus'` or `.absent=true`; `B[bi].confirmed=true` | **EVT-ATT-ARR** + **EVT-ATT-ABS** |
| 828–832 | "العربية مشيت" | For stayers: `P[k].st='out'/outAt=now`; `B[bi].left=now`; overtime flags | **EVT-BUS-DEP** (new) + **EVT-ATT-OT** |

### 4.3 Individual worker arrival (missed bus / different transport / shift change)

| Line | Trigger | State change | EVT |
|---|---|---|---|
| 494–495 | "حضور لوحده" + reason | `P[k].st='in', via='self', why=reason, lateBy=…` | **EVT-ATT-ARR** (payload: `via='self'`) |
| 514–515 | Shift-change self arrival | Same + `chg, chgStart` | **EVT-ATT-ARR** + **EVT-ATT-CHG** (new) |
| 424, 505 | Stop ("بطّل ييجي") | `P[k].stopped=d/m, absent=false` | **EVT-ATT-STOP** (new) |
| 397, 444 | "رجع للشغل" | `P[k].stopped=null` | **EVT-ATT-RES** (new — resume) |
| 614 | Stop from "Late" screen | same as 424 | **EVT-ATT-STOP** |

### 4.4 Worker departure / temporary exit / breaks

| Line | Trigger | State change | EVT |
|---|---|---|---|
| 449 | Early departure WITH supervisor permission | `P[k].st='out', outAt=now` | **EVT-ATT-OUT** (new; payload: `permission=true, before=…min`) |
| 450 | Early departure WITHOUT permission | same | **EVT-ATT-OUT** (`permission=false`) — alerts HR |
| 452 | Normal departure | same | **EVT-ATT-OUT** |
| 457, 461–466 | "خروج مؤقت بإذن" + break / prayer / rest / permission reason | `P[k].st='tout', toutAt=now, reason, restWhy` | **EVT-ATT-BRK** |
| 478–485 | "رجع من الإذن" | `P[k].st='in', breaks.push({…}), brk/pray/rest/brkLate` | **EVT-ATT-BRK-END** (close prior `EVT-ATT-BRK`) |

Note: lines 455–456 contain dead code (`if (false)`) — a break-button that was explicitly disabled per owner decision ("البريك والصلاة بيتسجلوا من شاشة المشرفين والمهندسين مش من الأمن"). Supervisors/engineers log breaks, not the guard. Keep disabled.

### 4.5 New worker / staff registration

| Line | Trigger | State change | EVT |
|---|---|---|---|
| 752–763 | `saveNewW` | `WORKERS.push(…), BUSES[nb].riders.push(k), P.push(…)` + commit with `meta.newK` | **EVT-HR-HIRE** (provisional — awaits HR confirmation) |

Undo path (lines 324–328) explicitly removes the new rider from `BUSES[].riders` and marks `WORKERS[k].removed=true`.

### 4.6 Agency labour (مكتب البراء)

| Line | Trigger | State change | EVT |
|---|---|---|---|
| 534 | Agency arrival (from individual-worker screen) | `agToday.push({name, role, arr, out:null})` | **EVT-AG-ARR** (new) |
| 539 | Agency return from temp exit | `agToday[i].tout=null` | **EVT-AG-BRK-END** |
| 543 | Agency departure (individual) | `agToday[i].out=now` | **EVT-AG-OUT** |
| 546 | Agency temporary exit | `agToday[i].tout=now, reason` | **EVT-AG-BRK** |
| 562 | Agency arrival via recent-list (from agency screen) | same as 534 | **EVT-AG-ARR** |
| 567 | Agency departure (from agency screen) | `agToday[i].out=now` | **EVT-AG-OUT** |
| 848–857 | `saveAgent` — new or recurring agency worker, with PIN form | `agToday.push, agKnown prepended if new` | **EVT-AG-ARR** (+ flag `first_time=true` if new) |
| 859 | "انصراف الكل" | For all with `out==null`: set `out=now` | **EVT-AG-OUT-ALL** (bulk; or N × EVT-AG-OUT) |
| 837–841 | Set required headcount per role (±) | `agReq[r] = …` (no commit — setState only) | **not an event** (per-shift config; could be persisted separately) |

### 4.7 Visitors

| Line | Trigger | State change | EVT |
|---|---|---|---|
| 886–898 | `saveVisitor` | `visitors.push, expected[i].done=true if matched, vBook updated` | **EVT-VIS-IN** (new) |
| 576–577 | Visitor exit | `visitors[i].out=now` | **EVT-VIS-OUT** (new) |

### 4.8 Vehicles / trucks

| Line | Trigger | State change | EVT |
|---|---|---|---|
| 922–938 | `saveVehicle` | `vehicles.push, vhBook updated` | **EVT-VEH-IN** (new) |
| 591–593 | Vehicle exit (non-document kinds: company car / maintenance) | `vehicles[i].out=now` | **EVT-VEH-OUT** |
| 947–953 | Vehicle exit with required doc (finished goods permit) or load type (raw supply) | same + `extra` text | **EVT-VEH-OUT** (payload: `permit_no=…` or `load=empty/returned`) |

---

## 5. Hardcoded business rules

| Constant | Value | Line | Meaning |
|---|---|---|---|
| `BASE.s` | 7:30 (450) | 7 | Plain shift start |
| `BASE.w` | 7:00 (420) | 7 | Wafer shift start |
| `SHIFT_LEN` | 720 min | 8 | 12-hour shift |
| `BUS_EARLY` | 15 min | 26 | Bus must arrive 15 min before shift |
| `GRACE` | 5 min | 27 | Lateness tolerance before penalty applies |
| `BUS_FINE_HOUR` | 1,500 EGP/hr | 29 | Bus late-arrival fine on driver |
| `DEP_NOCHK` | 30 min | 33 | Penalty if bus never checks out at end |
| `DEP_CUT` | 60 min | 33 | Cutoff after shift end — no more departure check-ins |
| `SEAT_DIV` | 14 | 18 | Daily fare ÷ 14 = per-rider seat forfeit for missed-bus-and-absent |
| `AG_WAGE`, `AG_HOURS` | 400, 12 | 20 | Agency: EGP 400/day ÷ 12 hrs for late-minute math |
| `BRK_TOTAL` | 60 min | 161 | Total daily break budget per worker |
| `PRAY_MIN`, `PRAY_N` | 10, 2 | 161 | 2 × 10-min prayer breaks |
| `UNDO_MS` | 180,000 ms | 53 | 3-min undo window |
| `canStopW` regex | — | 174 | Managers / supervisors / engineers / accountants / admins CANNOT be stopped (`متوقف عن الحضور`). Workers only. |
| Bus-schedule split | — | 109–112 | Wafer buses (الروبي, بلتان) due 6:45; plain buses due 7:15 (= shift − 15) |

---

## 6. Clock handling (the thing to fix in task #5)

```js
// Line 50:
var SIM = { t0: Date.now(), start: 6 * 60 + 38, skip: 0 };
function nowMin() { return SIM.start + Math.floor((Date.now() - SIM.t0) / 60000) + SIM.skip; }
function nowMs() { return Date.now() + SIM.skip * 60000; }
```

- **Display clock** runs from 6:38 AM + real elapsed + manual skip. Not the actual wall clock.
- **Event `m` (minutes-of-day)** uses `nowMin()` → same simulated minutes.
- **Undo window math** uses `nowMs()` → `Date.now() + skip*60000`. Inconsistent basis: `nowMin` is purely simulated; `nowMs` is real-wall + skip.
- **Skip button** (line 771) bumps `SIM.skip` by 10 min — demo-only control for testing.

**Problem:** this diverges from:
- Attendance dashboard (fixed at 10:45 AM Dec 16)
- Mixer / production-manager (live clock with fallback)

**Fix (task #5):** one shared helper in `apps/shared/sink.js` that returns `{deviceTime, serverTime}`. `serverTime` comes from a Supabase RPC (`now()` round-trip, cached for 60s with offset); `deviceTime` is `Date.now()`. Both stamped on every event. UI clocks use `deviceTime` unless `?sim=…` query param overrides it (preserves demo capability).

---

## 7. Offline simulation (the thing to replace in task #6)

```js
// Lines 295–302:
setNet(on) {
  if (!on) { this.setState({ online: false, toast: 'النت فصل…' }); return; }
  var n = s.log.filter(function (l) { return !l.sent; }).length;
  this.setState({ online: true,
    log: s.log.map(function (l) { return Object.assign({}, l, { sent: true }); }),
    toast: n ? 'رجع النت · اتبعت ' + n + ' تسجيلات' : s.toast });
}
```

- `online` flag driven by browser `online`/`offline` events.
- When offline, commits still succeed; entries get `sent: false`.
- On reconnect, all `sent: false` flipped to `sent: true`. **No actual network call.** It's a cosmetic simulation.

**Replace with:** real outbox in `sink.js` using IndexedDB. Every `commit()` also enqueues a payload; the sink drains the queue when online; the log entry's `sent` reflects actual post status. Offline-first is a hard requirement — factory wifi is noted as weak.

---

## 8. Undo mechanics (preserve exactly)

Three-way-merge revert (`revert3`, lines 59–98):
- For each snapshotted slice, compute what changed `before → after`, then reapply inversely to `current`.
- Arrays with `UNDO_IDX[key] === true` (only `P` and `B`) use index-based merge; everything else uses set-diff.
- If any intermediate commit changed the same spot → returns `{ok: false}` → user told to undo newer first.

**Preserve as-is in the Supabase wiring:** the state-level undo stays local. On successful undo, emit a **cancellation event** to Supabase: `EVT-CANCEL` with `payload: {cancels_event_id: <original>}`. Do NOT delete the original row — append-only log.

`UNDO_IDX` is `{P: true, B: true}` — meaning worker-presence and bus-state arrays are index-aligned, so a commit at index k compares in place rather than by set difference. Important for schema design: `events` table needs a self-reference to support cancellation chains.

---

## 9. Screens (template + renderVals flag map)

| `s.screen` | renderVals flag | What it shows |
|---|---|---|
| `login` | `isLogin` | PIN pad, dots, error line |
| `register` | `isRegister` | First-login device claim |
| `home` | `isHome` | Bus tiles grid, agency tile, visitor/vehicle/late/inside tiles, log link, toast, time-skip button |
| `bus` | `isBus` | Bus detail: status header, arrival button, FM form, roll-call checkboxes (two-button green/red), confirm/leave buttons, stopped-riders list |
| `newW` | `isNewW` | Add-new-worker form (name, job, shift, ID photo) |
| `worker` | `isWorker` | Worker file: tabs (now/leave/pen/info), today timeline, 6-day week, KPI tiles; action buttons depend on P[k].st and sub-mode |
| `agency` | `isAgency` | Required-headcount rows, today's arrivals, recent-list quick-add, new-agency form, "all departed" bulk button |
| `visitor` | `isVisitor` | Known-visitors book by company, new-visitor form |
| `vehicle` | `isVehicle` | Tabs (incoming / inside); new-truck form; exit modal with document or load-type requirement |
| `late` | `isLate` | Tabs (buses / absent / late-individuals) |
| `inside` | `isInside` | Tabs (workers / visitors / vehicles) — who's on-site |
| `log` | `isLog` | Today's full log with per-row undo buttons |

Back-step navigation (lines 710–726) is a declared `backStep` object — one step back from any sub-mode. Not a full history stack; each screen declares its own parent.

---

## 10. Data references (will become Supabase tables)

Hardcoded in `app.js`, need extraction to the `people` / `buses` / etc. tables:

| Variable | Line | Content | Supabase destination |
|---|---|---|---|
| `GUARDS` | 99–102 | 2 rows: head + substitute with PINs | `people` (role `SEC-5-GRD`) + `guard_sessions` |
| `MGR` | 106 | 12 management riders (for "إدارة ومهندسين" self-bus) | `people` + `bus_riders` |
| `BUSES` | 107–117 | 9 buses (7 real + 2 virtual: stay-in-factory & self-transport mgmt) | `buses` + `bus_riders` |
| `V_BOOK` | 143–149 | 5 recurring visitor records | `visitor_book` |
| `VH_BOOK` | 151–158 | 6 recurring vehicle records | `vehicle_book` |
| `AG_KNOWN` | 137 | 11 known agency workers (8 production, 3 cleaning) | `agency_workers` |
| `DEPT_MGR`, `PLACE_SUP` | 169, 171 | Dept-head + supervisor lookups | `departments`, `places` (or computed via `people.supervisor_id`) |
| `V_ORGS`, `V_HOSTS`, `VH_KINDS`, `VH_MATS`, `GATES` | 200–204 | Enum-like pick lists | enum columns or lookup tables |
| `FN`, `LN`, `ROLES`, `ROLES_W/S` | 120–125 | Random-name/role filler for buses with no roster | **Delete** — stakeholder data replaces |
| `wFile()` | 178–198 | Deterministic-fake HR profile per worker index | **Delete** — replace with real `attendance_summary` view over events |

---

## 11. Gaps the audit surfaced

### 11.1 Blockers before pilot

1. **No EVT-* codes in writes.** Every `commit()` writes a narrative string. Needs a code column attached at each of ~30 call sites. Section 4 above is the mapping to apply.
2. **Several event codes are missing from the architecture doc:** `EVT-SEC-REG`, `EVT-BUS-ARR`, `EVT-BUS-DEP`, `EVT-BUS-FM`, `EVT-ATT-STOP`, `EVT-ATT-RES`, `EVT-ATT-OUT`, `EVT-ATT-OT`, `EVT-ATT-CHG`, `EVT-ATT-BRK-END`, `EVT-AG-ARR`, `EVT-AG-OUT`, `EVT-AG-BRK`, `EVT-AG-BRK-END`, `EVT-AG-OUT-ALL`, `EVT-VIS-IN`, `EVT-VIS-OUT`, `EVT-VEH-IN`, `EVT-VEH-OUT`, `EVT-CANCEL`. Needs an update to `docs/architecture/events-and-alerts.md` once schema is final.
3. **Clock inconsistency** (§6) — single source needed.
4. **Offline simulation is cosmetic** (§7) — replace with IndexedDB outbox.

### 11.2 Non-blockers (noted for later)

1. Line 169 has a duplicate key in `DEPT_MGR`: `'الجودة'` appears twice. JS silently takes the last. Bug, but result is the same value.
2. Line 218 redeclares `MONTHS` (line 176 declared it too). Second overwrites first — same content.
3. Line 213 `toDig` converts Arabic-Indic digits to Latin on form inputs. Good — preserve.
4. Dead code at line 455–456 (break button disabled by `if (false)`). Keep disabled per owner rule.
5. `wFile()` generates deterministic fake HR data indexed by worker k. Must be removed and replaced with aggregations over the events table once we have ≥1 month of real data. Until then, the file screen will have to show "no history yet" placeholders.
6. Line 231: `WORKERS.map(function (w) { return { st: 'out', arr: null, absent: false, stopped: w.stopped }; })` — `w.stopped` is the ONLY field read from master data at construction. Everything else is live state.

---

## 12. Dependencies for subsequent tasks

- **Task #3 (schema)** can now start. Core tables: `people`, `buses`, `bus_riders`, `agency_workers`, `visitor_book`, `vehicle_book`, `events` (with `cancels_event_id` FK for undo), `guard_sessions`. Section 10 lists seed sources; section 4 lists event codes and payload fields.
- **Task #5 (clock fix)** depends on Supabase being up (needs server-time RPC).
- **Task #6 (event-sink client)** depends on #3 schema + #5 clock.
- **Task #7 (wire gate)** depends on #6. Mapping is in section 4 above — one `logEvent(EVT_CODE, payload)` call per `commit()`.
- **Task #8 (wire attendance)** doesn't depend on gate wiring being complete; it can subscribe to the events table as soon as schema exists and demo events can be written manually to test.

---

**End of audit.** Task #1 complete.
