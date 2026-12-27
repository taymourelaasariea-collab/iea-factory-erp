# IEA Gate ERP — Full Smoke Test Guide

> **For Claude Desktop** with Supabase MCP + browser control.  
> Tests every feature of the gate and admin apps end-to-end, in the order a guard actually uses them.  
> Follow sections in order — state carries over between tests.

---

## What Was Built (Batch Map)

| Batch | What it adds |
|-------|-------------|
| A | 4 new event codes: `EVT-ATT-YARD-OUT`, `EVT-ATT-YARD-IN`, `EVT-ATT-OUT-VISA`, `EVT-ATT-OUT-NOVISA` |
| A | `visa_exemptions` table replacing the old `app_settings.visa_exempt_people` hack |
| C | Add new worker from the gate (عامل جديد / موظف جديد button on bus screen) |
| D | Outer-yard flow in gate: blue badge, no-redirect on worker card, yard counts as inside |
| E | Visa exit flow: معاه تأشيرة / من غير تأشيرة buttons (only after shift ends, only for non-exempt) |
| F/G | محتاج تسجيل box on home screen (shows break + yard workers needing action) |
| Admin | إعفاءات tab: instant toggle visa exemption per person, optimistic UI |
| Admin | الوضع tab: live inside/outside status from `current_worker_status` view, read-only detail sheet |

---

## Setup

### 1 · Start the dev server
```bash
cd /Users/tro/Desktop/iea-factory-erp
npm start
```
Server runs at **http://localhost:8000**

### 2 · App URLs
| App | URL |
|-----|-----|
| Gate (guard screen) | http://localhost:8000/gate/index.html |
| Admin (manager screen) | http://localhost:8000/admin/index.html |

### 3 · Guard PINs (shown on login screen for testing)
| PIN | Guard |
|-----|-------|
| `45678` | رجب حامد · فرد الأمن (primary) |
| `56789` | رجب خليفة · بديله لما يغيب (substitute) |

### 4 · Manager PIN
Ask the user for their manager PIN — needed for the admin app.

### 5 · Simulation mode (time-sensitive tests)
Add `?sim=HH:MM` to the gate URL to start at a specific time (Cairo, 24h):
```
http://localhost:8000/gate/index.html?sim=07:00   ← just before shift
http://localhost:8000/gate/index.html?sim=07:35   ← 5 min into shift (buses arriving)
http://localhost:8000/gate/index.html?sim=19:30   ← after shift end (visa buttons appear)
```
In sim mode a **⏩ قدّم الساعة 10 دقايق** button appears on the home screen.

### 6 · Check shift settings before starting
```sql
select key, value from app_settings
where key in ('shift_plain_start_min','shift_wafer_start_min','shift_length_min');
```
Plain shift: start=`shift_plain_start_min` min from midnight, length=`shift_length_min` min.  
e.g. 450 + 720 = 1170 min = 19:30 end time.  
Note these values — you'll need them for visa flow tests.

### 7 · Pick test workers
```sql
select p.code, p.name_ar, p.kind, p.shift,
       b.name_ar as bus, b.code as bus_code,
       cws.status
from people p
left join buses b on b.id = p.bus_id
left join current_worker_status cws on cws.id = p.id
where p.deleted_at is null
  and p.kind not in ('guard','agency')
  and p.bus_id is not null
order by b.name_ar, p.name_ar
limit 30;
```
Pick and note:
- **Worker A** — any worker with `status = 'none'` or `'in'`, on a named bus
- **Worker B** — different worker, same bus as A
- **Exempt worker** — `select person_code from visa_exemptions limit 5;`

---

## Section 1 · Gate Guard Login

### Test 1.1 · Loading screen
1. Open http://localhost:8000/gate/index.html
2. **Expect**: "جاري تحميل كشف العمالة..." loading screen appears briefly while Supabase fetches buses/people/riders/settings
3. **Expect**: disappears and shows PIN login screen once loaded
4. **FAIL if**: loading screen stays indefinitely (Supabase connectivity issue)

### Test 1.2 · PIN login screen
1. **Expect**: title "اكتب رقمك السري", 5 empty dot indicators, 3×4 PIN keypad
2. **Expect**: hint text at bottom showing demo PINs 45678 and 56789
3. Clock bar at top shows current date and time (Cairo timezone)

### Test 1.3 · Wrong PIN rejected
1. Enter `11111`
2. **Expect**: dots fill as you type, then reset on 5th digit
3. **Expect**: red error "الرقم غلط · حاول تاني" appears
4. **Expect**: still on login screen (not logged in)

### Test 1.4 · Correct PIN logs in
1. Enter `45678`
2. **Expect**: on 5th digit, automatically logs in (no confirm button)
3. **Expect**: if first time on this browser → goes to **device registration screen**
4. **Expect**: if already registered → goes directly to **home screen**

### Test 1.5 · Device registration (first time only)
1. If you see the registration screen: it shows the guard name and warns this device will be linked
2. Tap **سجّل الموبايل ده باسمي**
3. **Expect**: lands on home screen

### Test 1.6 · Session persists across refresh
1. Refresh the browser
2. **Expect**: stays logged in (session restored from localStorage), home screen shown
3. Guard name shown in the header subtitle (`userLine`)

---

## Section 2 · Home Screen Overview

### Test 2.1 · Home screen layout
1. After login, confirm home screen shows:
   - **Big counter tile** at top: عامل وموظف / زائر / عربية نقل counters (all 0 at start of day)
   - `toutLine` below counters (shows برة بإذن / في الساحة counts when non-zero)
   - **Bus tiles grid** (2 columns) listing all active buses
   - **محتاج تسجيل** box (hidden when empty — see Section 7)
   - **2×2 grid**: الغياب والتأخير · مين جوه · زائر · عربية نقل
   - **سجل الوردية** button at bottom
   - **مش أنا · خروج** logout button

### Test 2.2 · Counter tile opens inside screen
1. Tap the big counter tile
2. **Expect**: navigates to مين جوه (inside) screen
3. Tap back → returns to home

---

## Section 3 · Bus Arrival Flow

### Test 3.1 · Select Worker A's bus
1. Tap the bus tile for Worker A's bus
2. **Expect**: bus screen with bus name, origin, status badge, roster list

### Test 3.2 · Bus arrives
1. If the bus hasn't arrived yet: **Expect** big green button **العربية وصلت**
2. Tap it
3. **Expect**: button disappears, status badge changes to "وصلت"
4. **Supabase verify**:
```sql
select code, at_server, payload
from events
where code = 'EVT-BUS-ARR'
  and (at_server at time zone 'Africa/Cairo')::date = current_date
order by at_server desc limit 3;
```

### Test 3.3 · Late bus — force majeure flow
> Use sim mode: `?sim=08:30` to simulate a bus being 1 hour late.

1. Open a bus at 08:30 sim time (bus was due at ~07:15)
2. **Expect**: an orange/yellow warning box showing the lateness and fine amount
3. **Expect**: button **التأخير كان لعذر قهري؟**
4. Tap it → form appears with:
   - Reason chips (from `enum_options` category `fm_reason`)
   - **صورة** photo proof button
   - Witnesses list (riders on the bus)
5. Select a reason + tap a witness
6. **Expect**: **سجّل العذر وابعته للـ HR** button becomes active
7. Tap it
8. **Supabase verify**: an event logged with FM reason info

### Test 3.4 · Bus roster — roster rows
After arrival, the bus screen shows each worker as a row with:
- Worker name (tappable → opens worker card)
- Two buttons: **حاضر** (arrived) and **غاب** (absent) for workers not yet registered
- Or a status tag if already registered

Confirm roster rows render for Worker A and Worker B.

---

## Section 4 · Worker Attendance — Arrival & Absent

### Test 4.1 · Mark Worker A arrived via bus roster
1. On the bus screen, find Worker A's row
2. Tap **حاضر**
3. **Expect**: row updates — both buttons disappear, replaced by a status tag
4. **Supabase verify**: `EVT-ATT-ARR` logged for Worker A

### Test 4.2 · Mark Worker B absent via bus roster
1. Find Worker B's row on the same bus
2. Tap **غاب**
3. **Expect**: row shows غياب tag
4. **Supabase verify**: `EVT-ATT-ABS` logged for Worker B

### Test 4.3 · Worker card opens from bus roster
1. Tap Worker A's name on the bus roster
2. **Expect**: worker card opens **on the same bus screen** (NOT a redirect to a new screen)
3. Card shows: name, job, shift, status badge (now green "جوه من HH:MM")
4. **FAIL if**: navigates away from bus screen to home or another screen

### Test 4.4 · Home counter updates
1. Navigate back to home
2. **Expect**: عامل وموظف counter increased (Worker A is in, Worker B is absent but absent ≠ in)
3. `cntWorkers` = number of workers with `st = 'in'` or `st = 'yard'`

---

## Section 5 · Worker Card — Actions

Navigate to Worker A's card (must be status `in`).

### Test 5.1 · Worker card layout
**Expect** card shows:
- Name (large, center)
- Job title
- Shift info
- Status badge (green "جوه من HH:MM")
- Warning banner if applicable (وwWarn)
- Action buttons (wActs)
- Worker file (ملف العامل) section below

### Test 5.2 · Worker file tabs
Below the action buttons, **Expect** 4 tabs:
- **إجازات** (leaves)
- **تأخير** (lates)
- **جزاءات** (penalties)
- **ملاحظات** (notes)

Tap each tab and confirm different content loads.

---

## Section 6 · Break Flow

### Test 6.1 · Send Worker A on break
1. On Worker A's card (status `in`), find the break button
2. **Expect**: break involves picking a reason from `BRK_KINDS` chips — OR a direct button
3. Tap a break reason (or the break button)
4. **Expect**: status badge changes to orange "برة بإذن من HH:MM"
5. **Expect**: worker card stays on screen (no redirect)
6. **Supabase verify**: `EVT-ATT-BRK` logged

### Test 6.2 · Break timer / duration shown
1. Wait a moment (or use sim mode advance button)
2. Worker status should show elapsed break time

### Test 6.3 · Return from break
1. On Worker A's card, tap **رجع من البريك** (return from break)
2. **Expect**: status returns to green "جوه"
3. **Supabase verify**: `EVT-ATT-BRK-END` logged

---

## Section 7 · محتاج تسجيل — Pending Cards

### Test 7.1 · Pending box appears after break
1. Send Worker A on break (EVT-ATT-BRK)
2. Navigate to home screen
3. **Expect**: orange/yellow **محتاج تسجيل** box appears between bus tiles and the 2×2 grid
4. **Expect**: Worker A's row inside the box, showing name, bus, status ("برة بإذن"), and a **رجع جوه** button

### Test 7.2 · Return from break via pending card
1. Tap **رجع جوه** next to Worker A in the pending box
2. **Expect**: Worker A disappears from pending box
3. **Supabase verify**: `EVT-ATT-BRK-END` logged
4. Navigate to Worker A's card → status is green "جوه" again

### Test 7.3 · Pending box hides when empty
1. After returning Worker A: confirm محتاج تسجيل box is gone from home screen
2. `hasPending = false` → box is hidden

### Test 7.4 · Pending box shows yard workers too
1. Move Worker A to yard (see Section 8)
2. Navigate to home → **Expect**: Worker A appears in pending box with **رجع جوه** button
3. Confirm box shows both break and yard workers simultaneously if both exist

### Test 7.5 · toutLine counts
On home, the text below the counter tile (`toutLine`) should reflect:
- When a worker is on break: "1 برة بإذن"
- When a worker is in yard: "1 في الساحة"
- When both: both counts shown

---

## Section 8 · Outer Yard Flow (Batch D)

### Test 8.1 · Move Worker A to outer yard
1. Navigate to Worker A's card (status `in`)
2. Find button **نقل للساحة** (move to outer yard)
3. Tap it
4. **Expect**: worker card stays on screen — NO redirect
5. **Expect**: status badge turns blue "في الساحة من HH:MM"
6. **Supabase verify**: `EVT-ATT-YARD-OUT` logged

### Test 8.2 · No redirect after yard action (Batch D key rule)
Confirm you are still on **Worker A's card**, not on the bus screen or home screen.  
**FAIL if** any screen change occurred after tapping نقل للساحة.

### Test 8.3 · Yard counts as inside
1. Navigate to home
2. **Expect**: عامل وموظف counter unchanged from before yard move (yard = still inside)
3. **Supabase verify**:
```sql
select status, count(*) from current_worker_status
where status in ('in','yard') group by status;
```
Sum of `in` + `yard` should match the gate counter.

### Test 8.4 · Return from yard via worker card
1. Navigate to Worker A's card (status `yard`)
2. **Expect**: button **رجع من الساحة** (return from yard)
3. Tap it → status returns to green "جوه"
4. **Supabase verify**: `EVT-ATT-YARD-IN` logged

### Test 8.5 · Return from yard via pending card
1. Move Worker A to yard again
2. Navigate to home → Worker A in pending box
3. Tap **رجع جوه** in pending box
4. **Expect**: Worker A leaves pending box, confirmed inside
5. **Supabase verify**: `EVT-ATT-YARD-IN` logged

---

## Section 9 · Exit Flows — Tout (خروج بإذن)

### Test 9.1 · Tout (temporary exit with permission)
1. Navigate to Worker A's card (status `in`)
2. Find button for **خروج بإذن** / **برة** / بريك-type action
3. **Expect**: a reason picker appears (chips from `TOUT_REASONS` / `enum_options.tout_reason`)
4. Pick a reason → Worker A's status changes to "برة بإذن"
5. **Supabase verify**: `EVT-ATT-BRK` logged (tout uses same break event)

---

## Section 10 · Exit Flows — End of Shift (Batch E)

> **Important**: Visa buttons only appear AFTER the worker's shift has ended.  
> Use sim mode to simulate post-shift time, OR temporarily shorten the shift:

```sql
-- Check current shift end time
select key, value from app_settings
where key in ('shift_plain_start_min','shift_length_min');
-- e.g. 450 + 720 = 1170 min = 19:30 Cairo

-- To test now: shorten length so shift ended recently
-- (save original value first!)
update app_settings set value = '1' where key = 'shift_length_min';
-- After testing, revert:
-- update app_settings set value = '<original>' where key = 'shift_length_min';
```

**OR** use `?sim=19:35` in the URL to simulate post-shift time.

### Test 10.1 · Normal end-of-shift exit (exempt or any worker at correct time)
1. Navigate to Worker A's card (status `in`, after shift end)
2. **Expect**: **انصرف** button appears
3. Tap it → status becomes "انصرف"
4. **Supabase verify**: `EVT-ATT-OUT` logged

### Test 10.2 · Visa prompt for non-exempt worker (Batch E)
1. Find a worker who is NOT in `visa_exemptions`:
```sql
select p.code from people p
where p.deleted_at is null
  and p.kind not in ('guard','agency')
  and not exists (select 1 from visa_exemptions ve where ve.person_code = p.code)
limit 5;
```
2. Register their arrival, navigate to their card after shift end
3. **Expect**: TWO buttons visible: **معاه تأشيرة** and **من غير تأشيرة**
4. **Expect**: NO single **انصرف** button (that's only for exempt workers)

### Test 10.3 · Exit with visa (Batch E)
1. Tap **معاه تأشيرة**
2. **Expect**: worker status → "انصرف"
3. **Supabase verify**: `EVT-ATT-OUT-VISA` logged (NOT `EVT-ATT-OUT`)

### Test 10.4 · Exit without visa (Batch E)
1. Register another non-exempt worker, navigate to their card after shift end
2. Tap **من غير تأشيرة**
3. **Expect**: worker status → "انصرف"
4. **Supabase verify**: `EVT-ATT-OUT-NOVISA` logged
5. **Note**: routes_to is `{HR-2-MGR}` — alerts HR + manager

### Test 10.5 · Visa-exempt worker — no prompt (Batch E + Batch A)
1. Register the exempt worker, navigate to their card after shift end
2. **Expect**: only **انصرف** button — NO معاه تأشيرة / من غير تأشيرة buttons
3. Tap **انصرف** → `EVT-ATT-OUT` logged (not VISA/NOVISA)
4. **FAIL if**: visa prompt appears for an exempt worker

### Test 10.6 · Before shift end — no exit buttons
1. Use `?sim=07:40` (early morning, well within shift)
2. Navigate to a worker's card (status `in`)
3. **Expect**: no **انصرف** / **معاه تأشيرة** / **من غير تأشيرة** buttons
4. **Expect**: only in-shift actions visible (بريك, نقل للساحة, خروج بإذن)

### Test 10.7 · Revert shift settings
```sql
-- Restore original shift_length_min
update app_settings set value = '<original_value>' where key = 'shift_length_min';
```

---

## Section 11 · Absent Flow

### Test 11.1 · Mark worker absent from worker card
1. Find a worker with `status = 'none'` (hasn't arrived today)
2. Navigate to their card
3. Find **غياب** (absent) button
4. Tap it
5. **Expect**: status changes to "غايب"
6. **Supabase verify**: `EVT-ATT-ABS` logged

---

## Section 12 · Undo Functionality

### Test 12.1 · Undo within 3 minutes
1. Register Worker A's arrival (EVT-ATT-ARR)
2. **Expect**: a black toast notification appears at the top with the action description + **إلغاء** button
3. Tap **إلغاء** within 3 minutes
4. **Expect**: action is undone, worker returns to previous status
5. **Supabase verify**: a cancel/void event logged, or the original event removed

### Test 12.2 · Undo button disappears after 3 min
1. Register another arrival
2. Wait 3+ minutes (or advance sim clock past 3 min)
3. **Expect**: إلغاء button is gone from toast

### Test 12.3 · Undo log button
1. On home screen, **Expect**: button **سجل الوردية (N)** shows count of logged actions
2. Tap it → shows the shift log with all events

---

## Section 13 · Bus Departure Flow

### Test 13.1 · End-of-shift bus departure
1. Navigate to a bus screen at shift end time (use `?sim=19:35`)
2. **Expect**: button **انصراف العربية آخر الوردية** appears at bottom
3. Tap it
4. **Expect**: sticky confirmation button appears: **سجّل انصراف العربية**
5. Tap confirm → bus departure logged
6. **Supabase verify**: `EVT-BUS-DEP` or similar event logged

---

## Section 14 · Stop / Resume Worker

### Test 14.1 · Stop a worker from bus screen
1. Navigate to a bus screen
2. Find a worker eligible for stopping (non-manager/engineer/supervisor)
3. In the roster row or worker card, find **متوقف عن الحضور** button
4. Tap it
5. **Expect**: worker moves to the **متوقفين** section at the bottom of the bus roster
6. **Expect**: stopped count badge appears: "متوقفين عن الحضور (N)"

### Test 14.2 · Resume stopped worker
1. In the متوقفين section, find the stopped worker
2. Tap **رجع للشغل**
3. **Expect**: worker moves back to the main roster list
4. **Supabase verify**: an event logged for the status change

---

## Section 15 · Add New Worker from Gate (Batch C)

### Test 15.1 · New worker button on bus screen
1. Navigate to any bus screen
2. **Expect**: at the bottom, a dashed button: **+ ضيف عامل** or **موظف جديد** (label varies by bus type)
3. Tap it → opens the new worker form (`isNewW` screen)

### Test 15.2 · New worker form
1. **Expect**: form with:
   - Name field (الاسم بالكامل)
   - Job options grid (عامل خط / عامل تعبئة / etc.)
   - Shift selector (سادة / ويفر)
   - Photo button (صورة بطاقته / صورة عقده)
   - Save button
2. Fill in name: `عامل تجربة دخان`
3. Pick a job
4. Pick a shift
5. Tap the photo button (simulate taking a photo)
6. Tap **حفظ** / **سجّل**
7. **Expect**: new worker appears in the bus roster, marked with note "عامل جديد · بياناته مستنية تأكيد الـ HR"
8. **Supabase verify**:
```sql
select code, name_ar, job_ar, is_pending_hr
from people
where name_ar = 'عامل تجربة دخان';
```
Confirm `is_pending_hr = true`

### Test 15.3 · Cleanup test worker
```sql
-- Soft delete the test worker
update people set deleted_at = now() where name_ar = 'عامل تجربة دخان';
```

---

## Section 16 · Agency Workers (مكتب البراء)

### Test 16.1 · Agency screen
1. From home screen, tap **مكتب البراء** tile (if visible) or find it in the bus list
2. **Expect**: agency screen showing:
   - Required workers count per role (إنتاج / نظافة / مخازن) with +/− controls
   - Late warning if agency workers arrived late
   - List of workers currently inside
   - Quick-add from recent workers
   - Name text field + role chips to add a new worker
3. Adjust required إنتاج count with + button — confirm number updates

### Test 16.2 · Register agency worker arrival
1. Type a name in the agency name field: `محمد تجربة وكالة`
2. Select role: **إنتاج**
3. Tap the photo button
4. Tap **سجّل حضوره**
5. **Expect**: worker appears in the inside list
6. **Supabase verify**: `EVT-AG-ARR` or similar event logged

### Test 16.3 · Agency worker departure
1. In the agency inside list, find the worker
2. Tap **انصرف**
3. **Expect**: worker removed from inside list
4. **Supabase verify**: `EVT-AG-OUT` logged

### Test 16.4 · Bulk agency departure
1. Add 2–3 agency workers
2. Tap **انصراف كل عمالة المكتب**
3. **Expect**: all agency workers marked as departed
4. **Supabase verify**: events logged for each

---

## Section 17 · Visitors (زائر)

### Test 17.1 · Visitor screen
1. From home, tap **زائر** tile
2. **Expect**: visitor screen with:
   - "جوه دلوقتي" section (empty at start)
   - Company chips from previous visits (vBook)
   - Name + company + visit type (vOrgs) + host (vHosts) + count + photo fields
   - **سجّل دخول الزائر** button

### Test 17.2 · Register new visitor
1. Fill in: name `زائر تجربة`, company `شركة الاختبار`
2. Pick visit type (e.g., مورد)
3. Pick a host
4. Set count to 1
5. Toggle photo
6. Tap **سجّل دخول الزائر**
7. **Expect**: visitor appears in "جوه دلوقتي" list
8. **Supabase verify**: `EVT-VIS-IN` logged

### Test 17.3 · Re-use known visitor (vBook)
1. After registering once, go back and open the visitor screen again
2. **Expect**: company "شركة الاختبار" appears as a chip
3. Tap the chip → known visitor appears as a quick-pick row
4. Tap **وصل** → visitor registered with one tap

### Test 17.4 · Visitor departure
1. In "جوه دلوقتي" list, tap **خرج** next to the visitor
2. **Expect**: visitor removed from inside list
3. **Supabase verify**: `EVT-VIS-OUT` logged
4. Home screen: زائر counter decreases

### Test 17.5 · Expected visitor banner
On home screen, if a visitor is pre-scheduled:
1. **Expect**: orange banner "🔔 زيارة متوقعة HH:MM" with visitor name and host
2. Tap **وصل** on the banner → visitor registered

---

## Section 18 · Transport Vehicles (عربية نقل)

### Test 18.1 · Vehicle screen
1. From home, tap **عربية نقل أو تريلا** tile
2. **Expect**: vehicle screen with:
   - **In** / **Out** tab switcher
   - Form: license plate, company, kind (vhKinds), material (vhMats), gate (GATES), driver name, photo
   - **سجّل دخول العربية** button

### Test 18.2 · Register vehicle entry
1. Enter plate: `ك م ر 1234`
2. Pick kind (e.g., توريد خامة)
3. Pick material
4. Pick a gate
5. Enter driver name
6. Toggle photo
7. Tap **سجّل دخول العربية**
8. **Expect**: vehicle appears in "In" list
9. **Supabase verify**: `EVT-VEH-IN` logged

### Test 18.3 · Re-use known vehicle (vhBook)
1. Enter the same plate `ك م ر 1234` a second time
2. **Expect**: a known vehicle chip appears with prefilled details

### Test 18.4 · Vehicle departure
1. Switch to **Out** tab (or find in the inside list)
2. Find the vehicle, tap **خرجت**
3. **Supabase verify**: `EVT-VEH-OUT` logged
4. Home: عربية نقل counter decreases

---

## Section 19 · مين جوه Screen (Inside List)

### Test 19.1 · Inside screen shows all present people
1. From home, tap the big counter tile or the **مين جوه** tile
2. **Expect**: tabbed screen with:
   - **عمالة** tab: workers currently `in` or `yard`
   - Possibly **زوار** and **عربيات** tabs
3. Workers in yard show blue badge; workers on break are NOT listed (break = outside)
4. **Supabase verify** count matches:
```sql
select count(*) from current_worker_status where status in ('in','yard');
```

---

## Section 20 · Absence & Lateness Screen

### Test 20.1 · Late/absence screen
1. From home, tap **الغياب والتأخير** tile
2. **Expect**: screen showing today's absences and late arrivals summary
3. Navigate back to home

---

## Section 21 · Shift Log

### Test 21.1 · Shift log lists all events
1. Tap **سجل الوردية (N)** button on home
2. **Expect**: chronological list of all events logged this session
3. Each row shows time + description
4. Navigate back

---

## Section 22 · Offline / Network Error

### Test 22.1 · Offline banner behavior
1. Disconnect the browser from the internet (DevTools → Network → Offline)
2. **Expect**: black toast "النت فصل · سجّل على الورق لحد ما النت يرجع"
3. Try tapping any action → should still show UI (graceful degradation)
4. Reconnect → toast clears

---

## Section 23 · Guard Logout

### Test 23.1 · Logout
1. On home screen, tap **مش أنا · خروج**
2. **Expect**: returns to PIN login screen
3. Session cleared from localStorage
4. Refresh → still on login screen (session gone)

---

## Section 24 · Admin App — Login

### Test 24.1 · PIN login
1. Open http://localhost:8000/admin/index.html
2. Enter manager PIN digit by digit
3. **Expect**: logs in on 5th digit without pressing Enter
4. **Expect**: header shows manager name + countdown "م. فلان · خروج (Xس Yد)"
5. **Expect**: default tab is **الوضع** (status tab)

### Test 24.2 · Wrong PIN
1. Log out, enter wrong PIN
2. **Expect**: "الرقم غلط · حاول تاني" and stays on login

### Test 24.3 · Guard PIN rejected in admin
1. Enter guard PIN `45678` in admin
2. **Expect**: "الـ PIN ده مش للمدير" error — not logged in

---

## Section 25 · Admin — الوضع Tab (Batch: Admin status)

### Test 25.1 · Status tab loads with counts
1. On الوضع tab, **Expect** filter chips: الكل · جوه · برة بإذن · في الساحة · انصرف · غايب · لسه ما جاش
2. Each chip shows ` · N` count
3. **Supabase verify** counts match:
```sql
select status, count(*) from current_worker_status group by status order by status;
```

### Test 25.2 · Filter chips
1. Tap **جوه** → list filters to only `in` status workers
2. Badge color = green; chip active = green background
3. Tap **الكل** → all workers shown again

### Test 25.3 · Status badge colors
| Status | Expected badge background |
|--------|--------------------------|
| جوه | Green `#E8F3EC` |
| برة بإذن | Yellow `#FFF8E1` |
| في الساحة | Blue `#E0F2FE` |
| انصرف | Gray `#EFEDE7` |
| غايب | Red `#FBE9E7` |
| لسه ما جاش | Light gray `#F4F3EF` |

### Test 25.4 · Read-only detail sheet
1. Tap any worker row
2. **Expect**: bottom sheet slides up with:
   - Worker name in header
   - Status badge + "من الساعة HH:MM" (if event exists today)
   - Code, bus, job in a 2-column grid
   - **NO** form fields, **NO** save button
   - Only **تمام** button to close
3. Tap تمام → sheet closes
4. Tap Escape → sheet also closes

### Test 25.5 · تحديث (refresh) button
1. Register a worker's arrival in the gate app
2. In admin, tap **تحديث** on الوضع tab
3. **Expect**: that worker now shows "جوه" badge

### Test 25.6 · Auto-refresh every 30s
1. Register another worker via gate
2. Wait 30s without tapping anything in admin
3. **Expect**: list updates automatically to show the new arrival

---

## Section 26 · Admin — الناس Tab

### Test 26.1 · People list
1. Tap **الناس** tab
2. **Expect**: searchable list with name, code, kind badge, role, bus

### Test 26.2 · Search
1. Type part of Worker A's name
2. **Expect**: list filters live
3. Clear → full list returns

### Test 26.3 · Kind filter chips
1. Tap **مديرين** → only managers shown
2. Tap **الكل** → all return

### Test 26.4 · Create person
1. Tap **+ ضيف شخص** (floating button, bottom-left)
2. Fill: Code `TEST-SMOKE-01`, Name `تست دخان واحد`, Kind: عامل
3. Tap **حفظ**
4. **Expect**: appears in list
5. **Supabase verify**: `select code from people where code = 'TEST-SMOKE-01';`

### Test 26.5 · Edit person
1. Tap the test person → drawer opens
2. Change job to `عامل اختبار` → tap **حفظ**
3. **Supabase verify**: `job_ar = 'عامل اختبار'`

### Test 26.6 · Set PIN
1. Open test person, tap **غيّر الـ PIN**, type `12345`, **حفظ**
2. **Supabase verify**: `select pin_hash is not null from people where code = 'TEST-SMOKE-01';`

### Test 26.7 · Soft delete
1. Open test person, tap **امسح الشخص** → confirm
2. **Supabase verify**: `select deleted_at from people where code = 'TEST-SMOKE-01';` — should be non-null

---

## Section 27 · Admin — العربيات Tab

### Test 27.1 · Buses load, search works
1. Tap **العربيات** tab → list of buses
2. Type a bus name partial → list filters
3. Tap a bus → drawer opens with all bus fields
4. Tap **إلغاء** → closes

---

## Section 28 · Admin — الحركات Tab

### Test 28.1 · Today's events load
1. Tap **الحركات** tab
2. **Expect**: list of today's events, newest first
3. Events from earlier gate tests visible (EVT-ATT-ARR, etc.)

### Test 28.2 · Date navigation
1. Tap **‹** → yesterday, list reloads
2. Tap **النهاردة** → returns to today
3. Tap **›** → tomorrow, list empty

### Test 28.3 · Kind filter
1. Tap **حضور** → only EVT-ATT-* events
2. Tap **الكل** → all events

### Test 28.4 · Event drawer + narrative
1. Tap an event row → drawer opens with code, Cairo time, payload JSON, narrative field
2. Type `اختبار الدخان` in narrative field → **حفظ الملاحظة**
3. Reopen event → narrative persists
4. **Supabase verify**: `select narrative_ar from events where narrative_ar = 'اختبار الدخان';`

---

## Section 29 · Admin — إعفاءات Tab (Batch A + Admin)

### Test 29.1 · Exemptions list
1. Tap **إعفاءات** tab
2. **Expect**: list of all non-guard/agency workers
3. Exempt workers show green "✓ معفي"; others show gray "محتاج تأشيرة"
4. **Supabase verify**: `select count(*) from visa_exemptions;` matches green badge count

### Test 29.2 · Instant toggle (optimistic UI)
1. Tap an exempt worker (green badge)
2. **Expect**: badge instantly turns gray — no spinner, no delay
3. **Supabase verify**: row gone from `visa_exemptions`
4. Tap again → instantly green again, row returns

### Test 29.3 · Gate reflects exemption change
1. Remove an exemption (toggle off) for a worker
2. Reload gate app (or wait for next roster load)
3. After that worker's shift end, navigate to their card
4. **Expect**: visa prompt appears (معاه تأشيرة / من غير تأشيرة)
5. Re-add exemption → visa prompt disappears

### Test 29.4 · visa_exempt_people not in settings
1. Navigate to **إعدادات** tab
2. **Expect**: `visa_exempt_people` key is NOT listed (migrated to dedicated table)
3. **Supabase verify**: `select * from app_settings where key = 'visa_exempt_people';` → 0 rows

---

## Section 30 · Admin — إعدادات Tab

### Test 30.1 · Settings sections load
1. Tap **إعدادات** tab
2. **Expect**: sections visible: البوابات, أدوار البراء, أنواع الزوار, أنواع عربيات النقل, أنواع الخامات
3. **Expect**: enum sections: أنواع البريك, أسباب الراحة الاستثنائية, أسباب الخروج بإذن, أسباب التأخير القهري, أسباب الحضور لوحده
4. **Expect**: "إعدادات تشغيل" section with business constants

### Test 30.2 · Edit a setting value
1. Tap any app setting (e.g., `agency_hours`)
2. Change value → **حفظ** → confirm updated in list
3. **Revert immediately**

---

## Section 31 · Cross-Feature Checks

### Test 31.1 · مين جوه counter accuracy
| Action | Expected counter |
|--------|-----------------|
| Worker arrives (EVT-ATT-ARR) | +1 |
| Worker on break (EVT-ATT-BRK) | -1 (break = outside) |
| Worker returns from break | +1 |
| Worker moves to yard (EVT-ATT-YARD-OUT) | unchanged (yard = inside) |
| Worker returns from yard | unchanged |
| Worker exits (EVT-ATT-OUT) | -1 |

### Test 31.2 · current_worker_status view accuracy
After each gate action, run:
```sql
select code, status, last_event_code, since
from current_worker_status
where code in ('<Worker A code>','<Worker B code>')
order by name_ar;
```
Confirm `status` and `last_event_code` match the last action taken.

### Test 31.3 · Admin status tab matches gate
1. Perform several gate actions
2. In admin الوضع tab, tap **تحديث**
3. **Expect**: every worker's status in admin matches what the gate shows

---

## Section 32 · Cleanup

After all testing:

```sql
-- 1. Soft-delete any test people created
update people set deleted_at = now()
where code in ('TEST-SMOKE-01') and deleted_at is null;

-- 2. Revert any app_settings changes
-- (replace values with originals you noted in Setup step 6)
update app_settings set value = '<original>' where key = 'shift_length_min';

-- 3. Review today's test events (DO NOT bulk delete — keep the audit trail)
select id, code, at_server, payload->>'person_name_ar' as person
from events
where (at_server at time zone 'Africa/Cairo')::date = current_date
order by at_server desc
limit 50;
```

---

## Pass / Fail Criteria

| # | Scenario | Pass condition |
|---|----------|---------------|
| 1 | Guard PIN login | Logs in on 5th digit; wrong PIN rejected |
| 2 | Roster loading screen | Appears then disappears; no infinite spinner |
| 3 | Bus arrival logged | EVT-BUS-ARR in Supabase within 2 min |
| 4 | دخل logged correctly | EVT-ATT-ARR in Supabase |
| 5 | No redirect after any worker card action | Screen stays on worker card |
| 6 | Break worker appears in محتاج تسجيل | Box visible on home with رجع جوه |
| 7 | Yard worker appears in محتاج تسجيل | Box visible on home with رجع جوه |
| 8 | Yard counts as inside | مين جوه counter unchanged after yard move |
| 9 | Break does NOT count as inside | مين جوه decreases after break |
| 10 | Visa buttons only appear after shift end | No buttons visible mid-shift |
| 11 | Exempt worker: انصرف only | No معاه/من غير buttons for exempt worker |
| 12 | YARD-OUT → EVT-ATT-YARD-OUT | Correct code in Supabase |
| 13 | OUT-VISA → EVT-ATT-OUT-VISA | Correct code in Supabase |
| 14 | OUT-NOVISA → EVT-ATT-OUT-NOVISA | Correct code in Supabase |
| 15 | Undo within 3 min | Action reversed |
| 16 | Visa toggle is instant | Badge changes before API confirms |
| 17 | visa_exempt_people absent from settings | Key not in app_settings |
| 18 | Admin status tab counts match Supabase | Identical counts |
| 19 | Status tab rows are read-only | No form fields in detail sheet |
| 20 | Escape closes all drawers | Works in gate and admin |
| 21 | New worker flagged as pending HR | is_pending_hr = true in Supabase |
| 22 | Agency worker arrival/departure logged | EVT-AG-ARR / EVT-AG-OUT in Supabase |
| 23 | Visitor arrival/departure logged | EVT-VIS-IN / EVT-VIS-OUT in Supabase |
| 24 | Vehicle entry/exit logged | EVT-VEH-IN / EVT-VEH-OUT in Supabase |

---

## Notes for Claude Desktop

- The gate uses the anon Supabase key (no service role) — RLS applies to all gate actions
- All times are Cairo timezone (UTC+2 year-round, no DST)
- Simulation mode (`?sim=HH:MM`) is the safest way to test time-sensitive flows without changing DB settings
- If a UI action seems to do nothing, check the browser console for errors first; then check Supabase for the event
- Worker `kind` values: `employee`, `manager`, `guard`, `engineer`, `supervisor`, `agency`, `admin`
- Guards (`kind = 'guard'`) and agency (`kind = 'agency'`) are excluded from `current_worker_status` view
- The gate rebuilds its roster on every full page load — changes to buses/people in admin are live after next gate load
- `app_settings` are loaded at roster-load time — changes take effect on next gate page load/refresh
