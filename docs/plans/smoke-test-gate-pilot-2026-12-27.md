# Gate Pilot — Full Smoke Test
27 ديسمبر 2026 · feat/pilot branch · Claude Desktop runner

Claude Desktop has Supabase MCP access and can run all SQL checks directly.
The gate app runs at the Cloudflare Workers URL (check `.env` or Cloudflare dashboard).

---

## 0 · Pre-flight: DB state

Run all of these before touching the app. If any fail, fix first.

```sql
-- 0-1: event_codes must be fully seeded (expect 30+)
select count(*) from event_codes;

-- 0-2: EVT-LV-REQ and EVT-LV-DEC must exist
select code from event_codes where category = 'leave' order by code;
-- expected: EVT-LV-DEC, EVT-LV-REQ

-- 0-3: enum_options must have tout_reason rows (expect 6+)
select name_ar from enum_options where category = 'tout_reason' order by sort_order;

-- 0-4: break_kind rows exist
select name_ar from enum_options where category = 'break_kind' order by sort_order;

-- 0-5: guards exist in people table
select code, name_ar, kind, role_code from people where kind = 'guard' order by role_code;
-- expect: رجب حامد (SEC-5-GRD) and رجب خليفة (SEC-5-GRD-SUB)

-- 0-6: guard PINs work
select * from validate_pin('45678');
-- expect: ok=true, name_ar='رجب حامد', app_role='guard', is_sub=false

-- 0-7: buses exist
select id, name_ar, shift from buses order by name_ar limit 5;

-- 0-8: workers exist and bus_riders is seeded
select count(*) from people where kind = 'employee';
-- expect 100+

-- 0-9: current_worker_status view is healthy
select status, count(*) from current_worker_status group by status;
```

If EVT-LV-REQ or EVT-LV-DEC are missing, run:
```sql
insert into event_codes (code, category, description_ar, description_en, routes_to)
values
  ('EVT-LV-REQ', 'leave', 'طلب إجازة اتبعت للموافقة',           'Leave request submitted for approval',          '{HR-2-MGR,GM-1-GM}'),
  ('EVT-LV-DEC', 'leave', 'قرار على طلب إجازة (موافقة أو رفض)', 'Leave request decision (approved or rejected)', '{HR-2-MGR}')
on conflict (code) do update set description_ar = excluded.description_ar;
```

---

## 1 · Login

### 1-A: Primary guard login
1. Open gate app
2. Enter PIN `45678`
3. App should navigate to home screen
4. Header should say **رجب حامد · فرد الأمن**

```sql
-- verify a session was created
select person_id, app_role, created_at
from app_sessions
order by created_at desc limit 1;
-- expect app_role = 'guard', created within last minute
```

### 1-B: Substitute guard login
1. Log out (if logged in)
2. Enter PIN for رجب خليفة
3. Header should say **رجب خليفة · بديل فرد الأمن**
4. Home screen should show «بديل» indicator

```sql
-- substitute guard person
select code, name_ar, role_code from people where role_code = 'SEC-5-GRD-SUB';
-- get their PIN from people.pin_hash is non-null — use validate_pin to confirm
```

### 1-C: Wrong PIN
1. Enter `99999`
2. App should show **الرقم غلط · جرّب تاني**
3. PIN dots reset

### 1-D: Manager PIN rejected at gate
1. Enter PIN `12345` (MGR-PILOT-01)
2. App should show **الرقم ده مش لفرد أمن** (not navigate to home)

### 1-E: Session expiry
1. Log in as رجب حامد
2. In DB, manually expire the session:
```sql
update app_sessions
set expires_at = now() - interval '1 second'
where token = (select token from app_sessions where app_role = 'guard' order by created_at desc limit 1);
```
3. Trigger any action on the app → should redirect to login with **الجلسة انتهت · اكتب رقمك تاني**

---

## 2 · Home screen elements

After logging in as رجب حامد:

### 2-A: All expected tiles/sections visible
- Bus tiles (each bus with name and expected arrival time)
- «مكتب البراء» section
- «زوار» button
- «عربية نقل» button
- «اطلب إجازة لنفسك» button
- «سجل الوردية» link
- Clock ticking correctly (or sim time)

### 2-B: Sim mode
Sim mode runs on demo data and saves nothing, so the SQL checks below do not apply to it.
- Open `?sim=07:30` → clock shows 7:30
- Open `?sim=08:00` → clock shows 8:00
- «قدّم الساعة 10 د» button appears and advances time

---

## 3 · Bus arrival flow

### 3-A: Normal bus arrival
1. Tap a bus tile
2. Confirm bus arrived
3. Mark a few workers as present, one as absent
4. Submit

```sql
-- verify EVT-BUS-ARR and EVT-ATT-ARR events logged
select code, payload->>'bus_name_ar' as bus, at_server
from events
where code in ('EVT-BUS-ARR', 'EVT-ATT-ARR', 'EVT-ATT-ABS')
  and (at_server at time zone 'Africa/Cairo')::date = (now() at time zone 'Africa/Cairo')::date
order by at_server desc limit 10;
```

5. Home screen: bus tile shows **حضر** state
6. Worker count on tile matches

### 3-B: Bus arrival with force majeure (عذر قهري)
1. Tap a bus
2. Toggle «عذر قهري»
3. Select a reason from the list
4. Submit

```sql
select code, payload->>'reason' as reason
from events
where code = 'EVT-BUS-FM'
  and (at_server at time zone 'Africa/Cairo')::date = (now() at time zone 'Africa/Cairo')::date
order by at_server desc limit 1;
-- expect fm_reason = selected reason text
```

### 3-C: Refresh persistence — bus state
1. After confirming a bus, refresh the page
2. Log back in
3. The bus tile should still show **حضر** (not reset to pending)

```sql
select code, payload->>'bus_name_ar', payload->>'arr_min'
from events
where code = 'EVT-BUS-ARR'
  and (at_server at time zone 'Africa/Cairo')::date = (now() at time zone 'Africa/Cairo')::date;
```

### 3-D: Bus departure
1. At the end of the simulated shift, tap «سجّل انصراف العربية» on a bus that arrived
2. Submit

```sql
select code from events
where code = 'EVT-BUS-DEP'
  and (at_server at time zone 'Africa/Cairo')::date = (now() at time zone 'Africa/Cairo')::date
order by at_server desc limit 1;
```

### 3-E: Bus no-checkout auto-penalty
- Use `?sim=HH:MM` where HH:MM is 60 min past a bus's shift end
- A bus that arrived but never checked out should appear with the «ما سجلتش انصراف · بيتحسب نص ساعة تأخير» indicator

---

## 4 · Worker card — departure screen

Pre-condition: a worker is in `in` state (confirmed their bus arrived).

### 4-A: Buttons visible for visa-required worker before shift end
1. Use sim mode before shift end
2. Open a worker card for a worker with `in` status
3. Should see warning «لسه بدري»
4. Should see buttons: **معاه تأشيرة** and **من غير تأشيرة**

### 4-B: Early departure — with visa (EVT-ATT-OUT-VISA)
1. Tap «معاه تأشيرة»
2. Worker status changes to `out`
3. Toast shows «انصراف بدري معاه تأشيرة»

```sql
select code, payload->>'person_name_ar' as worker
from events
where code = 'EVT-ATT-OUT-VISA'
  and (at_server at time zone 'Africa/Cairo')::date = (now() at time zone 'Africa/Cairo')::date
order by at_server desc limit 1;
-- expect the worker's name in payload
```

### 4-C: Refresh persistence — OUT-VISA
1. After step 4-B, refresh + re-login
2. That worker should still appear as `out` on their bus tile

### 4-D: Early departure — without visa (EVT-ATT-OUT-NOVISA)
1. Find a different `in` worker
2. Tap «من غير تأشيرة»
3. Toast fires; worker goes `out`

```sql
select code, payload->>'person_name_ar'
from events
where code = 'EVT-ATT-OUT-NOVISA'
  and (at_server at time zone 'Africa/Cairo')::date = (now() at time zone 'Africa/Cairo')::date
order by at_server desc limit 1;
```

### 4-E: Refresh persistence — OUT-NOVISA
1. Refresh + re-login → worker still `out`

### 4-F: Temporary exit — خروج بإذن (EVT-ATT-BRK)
1. Open an `in` worker card
2. Tap «خروج مؤقت بإذن»
3. Sub-screen opens with reason list (should have 4+ reasons from enum_options)
4. Tap a reason (e.g. «مشوار شغل»)
5. Worker goes to `tout`; appears in محتاج تسجيل «برة بإذن» group

```sql
select code, payload->>'person_name_ar', payload->>'reason'
from events
where code = 'EVT-ATT-BRK'
  and (at_server at time zone 'Africa/Cairo')::date = (now() at time zone 'Africa/Cairo')::date
order by at_server desc limit 1;
```

### 4-G: Return from خروج بإذن (EVT-ATT-BRK-END)
1. From محتاج تسجيل, tap «رجع» next to the worker
2. Worker goes back to `in`; group disappears (if empty)

```sql
select code from events
where code = 'EVT-ATT-BRK-END'
  and (at_server at time zone 'Africa/Cairo')::date = (now() at time zone 'Africa/Cairo')::date
order by at_server desc limit 1;
```

### 4-H: Refresh persistence — BRK / BRK-END
1. During `tout` state, refresh → worker still `tout`
2. After BRK-END, refresh → worker `in`

### 4-I: Outer yard move (EVT-ATT-YARD-OUT)
1. Open an `in` worker card
2. Tap «نقل للساحة الخارجية»
3. Worker goes to `yard`; appears in محتاج تسجيل «في الساحة الخارجية» group

```sql
select code, payload->>'person_name_ar'
from events where code = 'EVT-ATT-YARD-OUT'
  and (at_server at time zone 'Africa/Cairo')::date = (now() at time zone 'Africa/Cairo')::date
order by at_server desc limit 1;
```

### 4-J: Return from yard (EVT-ATT-YARD-IN)
1. Tap «رجع جوه» from محتاج تسجيل
2. Worker back to `in`; group clears

```sql
select code from events where code = 'EVT-ATT-YARD-IN'
  and (at_server at time zone 'Africa/Cairo')::date = (now() at time zone 'Africa/Cairo')::date
order by at_server desc limit 1;
```

### 4-K: Refresh persistence — YARD / YARD-IN
1. During `yard`, refresh → still `yard`
2. After YARD-IN, refresh → `in`

### 4-L: Visa-exempt worker — different button labels
1. Open worker card for a visa-exempt person (check `visa_exemptions` table)
2. Departure buttons should read **انصراف بإذن من رئيسه** / **انصراف من غير إذن** (not «معاه تأشيرة»)

```sql
-- who is visa-exempt?
select p.name_ar
from visa_exemptions ve
join people p on p.code = ve.person_code;
```

---

## 5 · محتاج تسجيل box (Batch J — grouped layout)

### 5-A: Box hidden when empty
- With no active out/yard/visitors: box is NOT visible on home screen

### 5-B: All 4 groups appear correctly
After performing 4-F, 4-I, registering a visitor, and issuing a visa permit:
- Group 1: **برة بإذن ولسه ما رجعوش (N)**
- Group 2: **في الساحة الخارجية (N)**
- Group 3: **معاهم تأشيرة انصراف (N)** (if applicable)
- Group 4: **زوار جوه المصنع (N)**

Each group shows correct worker count in title.

### 5-C: Tap worker name (not action button) → opens worker card
1. In محتاج تسجيل, tap the worker's name text
2. Worker card opens (not the quick action)

### 5-D: Action buttons work correctly per group
- «رجع» in برة بإذن → fires BRK-END, removes from group
- «رجع جوه» in الساحة الخارجية → fires YARD-IN, removes from group
- «خرج» in زوار → fires VIS-OUT, removes from group

---

## 6 · Search by name (Batch I)

### 6-A: Minimum 2 chars to show dropdown
1. Type `م` → no dropdown
2. Type `مح` → dropdown appears

### 6-B: Arabic normalization
1. Type `إبراهيم` → same results as `ابراهيم`
2. Type `ة` as prefix → matches names with هـ prefix too

### 6-C: Results from all sources
- Bus workers appear with bus name + job
- Agency workers appear with «مكتب البراء» subtitle
- Visitors inside appear with «زائر» subtitle

### 6-D: No results
1. Type `ةةةة` → shows **مفيش حد بالاسم ده**

### 6-E: More than 8 results
1. Type `م` (too short, skip) or type `مح` → if >8 results, shows «فيه أسماء تانية، اكتب حروف أكتر»

### 6-F: Tap result → opens card and clears search
1. Type a name, tap a result
2. Worker card opens
3. Search field is now empty; dropdown hidden

### 6-G: Visitor gone → not in results
1. Register a visitor, search their name → appears
2. Log the visitor out, search again → no longer in results

---

## 7 · Agency workers (مكتب البراء)

### 7-A: Register agency worker arrival
1. Tap «مكتب البراء» on home
2. Register one worker arrival
3. Worker appears in «حاضرين النهارده» list

```sql
select code, payload->>'name_ar' as name
from events where code = 'EVT-AG-ARR'
  and (at_server at time zone 'Africa/Cairo')::date = (now() at time zone 'Africa/Cairo')::date
order by at_server desc limit 1;
```

### 7-B: Agency worker break
1. Tap «خروج بإذن» for an agency worker
2. They appear in محتاج تسجيل
3. Tap «رجع» → back to in state

### 7-C: Agency worker departure
1. Tap «انصراف» for an agency worker

```sql
select code from events where code = 'EVT-AG-OUT'
  and (at_server at time zone 'Africa/Cairo')::date = (now() at time zone 'Africa/Cairo')::date
order by at_server desc limit 1;
```

### 7-D: Bulk agency departure
1. Tap «انصراف الكل» button
2. All remaining agency workers marked as departed

```sql
select code from events where code = 'EVT-AG-OUT-ALL'
  and (at_server at time zone 'Africa/Cairo')::date = (now() at time zone 'Africa/Cairo')::date
order by at_server desc limit 1;
```

### 7-E: Refresh persistence — agency
1. Register an agency arrival, refresh + re-login
2. Worker still shows in «حاضرين النهارده»

---

## 8 · Visitors (زوار)

### 8-A: Register visitor entry
1. Tap «زوار» on home
2. Enter visitor name, org, host
3. Submit

```sql
select code, payload->>'name_ar' as name, payload->>'kind' as org
from events where code = 'EVT-VIS-IN'
  and (at_server at time zone 'Africa/Cairo')::date = (now() at time zone 'Africa/Cairo')::date
order by at_server desc limit 1;
```

### 8-B: Visitor appears in محتاج تسجيل
- Visitor shows in «زوار جوه المصنع» group immediately

### 8-C: Visitor exit
1. Tap «خرج» next to visitor

```sql
select code, payload->>'name_ar'
from events where code = 'EVT-VIS-OUT'
  and (at_server at time zone 'Africa/Cairo')::date = (now() at time zone 'Africa/Cairo')::date
order by at_server desc limit 1;
```

### 8-D: Refresh persistence — visitors
1. Register visitor, refresh + re-login → still in محتاج تسجيل
2. Register exit, refresh → no longer shown

---

## 9 · Vehicles (عربية نقل)

### 9-A: Vehicle entry
1. Tap «عربية نقل»
2. Enter plate, select type (توريد/تحميل)
3. Submit

```sql
select code, payload->>'plate' as plate, payload->>'kind' as kind
from events where code = 'EVT-VEH-IN'
  and (at_server at time zone 'Africa/Cairo')::date = (now() at time zone 'Africa/Cairo')::date
order by at_server desc limit 1;
```

### 9-B: Vehicle exit
1. Find the vehicle in the list
2. Tap «خرج»

```sql
select code from events where code = 'EVT-VEH-OUT'
  and (at_server at time zone 'Africa/Cairo')::date = (now() at time zone 'Africa/Cairo')::date
order by at_server desc limit 1;
```

### 9-C: Refresh persistence
1. After vehicle entry, refresh → vehicle still shows as inside

---

## 10 · 3-minute undo (إلغاء)

### 10-A: Undo within window
1. Register a worker arrival (EVT-ATT-ARR)
2. Immediately open the log (سجل الوردية)
3. The entry should show an **إلغاء** button (3-min window)
4. Tap «إلغاء» → entry reversed; worker back to `out`

```sql
select code, cancels_event_id
from events
where code = 'EVT-CANCEL'
  and (at_server at time zone 'Africa/Cairo')::date = (now() at time zone 'Africa/Cairo')::date
order by at_server desc limit 1;
```

### 10-B: Undo window expires
1. Register an event
2. Wait 3+ minutes (or advance sim time by 10 min)
3. Open log → **إلغاء** button no longer shown

---

## 11 · Leave request — Batch K (full calendar UX)

### 11-A: Button visible on home with balance subtitle
1. Log in as رجب حامد
2. Home screen shows «اطلب إجازة لنفسك» button
3. Subtitle reads **الرصيد السنوي: 14 يوم** (since no prior requests)

### 11-B: Navigate to leave screen
1. Tap «اطلب إجازة لنفسك»
2. Leave screen opens
3. «لنفسي» section shows رجب حامد · فرد الأمن

### 11-C: Range calendar — start-only state
1. Select leave type «سنوية»
2. Tap a date on the calendar (e.g. 5 days from now)
3. Calendar head changes to: **بداية: [date] ← اختار يوم النهاية** (amber text)
4. No end date selected yet → submit button not active

### 11-D: Range calendar — start + end selected
1. After picking start, tap a date 2 days later as end
2. Calendar head changes to: **من [start] لـ [end]** (green text)
3. Cells between start and end highlight in light teal
4. Start and end cells are dark green

### 11-E: Days counted correctly (excluding Fridays for سنوية)
1. Pick a start on Saturday, end on the following Saturday (8 calendar days). A Friday cannot be picked as an end.
2. The displayed days count should be 7 (Friday excluded)
3. The balance line should show: **هيفضل من السنوي X يوم** (14 − 7 = 7)

### 11-F: Single-day selection
1. Tap a date as start
2. Tap the same date as end
3. Calendar head: **من X لـ X**; days = 1

### 11-G: Restart range (earlier date)
1. Pick start = day 5, then start picking end
2. Tap day 3 (earlier than start)
3. App resets: start = day 3, end not set (amber prompt again)

### 11-H: Restart range (after both set)
1. Pick full range (start + end both set)
2. Tap a completely different date
3. App resets to that date as new start

### 11-I: Quick pick buttons (النهارده / بكره)
1. Tap «النهارده» → sets start = today
2. Tap «النهارده» again → sets end = today (single day)
3. Calendar head shows today → today range

### 11-J: Friday is greyed out as start
1. Identify the upcoming Friday in the calendar
2. Try tapping it → cell is greyed and shows «الجمعة يوم الراحة» (not selectable as start)

### 11-K: Validation — not enough notice for سنوية
1. Select «سنوية», pick today + tomorrow as range (1 day)
2. Warning banner should show: **السنوية يوم واحد تتطلب من النهارده لبكره على الأقل**
3. Submit button disabled / shows **الطلب مش مستوفي الشروط**

### 11-L: Validation — balance exceeded
1. Try to request 20 days سنوية (pick wide range)
2. Warning banner: **أكتر من الرصيد السنوي: الباقي 14 يوم**

### 11-M: Validation — عارضة same day (no notice needed)
1. Select «عارضة», pick today + today (1 day)
2. No notice error
3. Submit enabled

### 11-N: Substitute picker appears when has subs
1. رجب حامد has substitute رجب خليفة in LV_STAFF
2. After picking type + date range, «مين البديل وقت الإجازة؟» section should appear
3. Must select a substitute before submitting

### 11-O: Approval chain shown
1. Pick type + range → approval chain section appears at bottom
2. For رجب حامد (up: []) with normal leave type: chain shows HR then GM

### 11-P: Successful submission
1. Select «سنوية», pick range 10+ days from now (2 days), select substitute
2. Tap «ابعت طلب الإجازة»
3. Toast confirms
4. Screen returns to home
5. Home button subtitle: **الرصيد السنوي: X يوم · آخر طلب: مستنية ياسمين أشرف**

```sql
select
  payload->>'who'       as who,
  payload->>'type'      as type,
  payload->>'start_day' as start_offset,
  payload->>'days'      as days,
  payload->>'sub'       as substitute,
  payload->>'steps'     as steps,
  at_server
from events
where code = 'EVT-LV-REQ'
  and (at_server at time zone 'Africa/Cairo')::date = (now() at time zone 'Africa/Cairo')::date
order by at_server desc limit 1;
-- expect who=RH, type=سنوية, days=2 (or whatever was picked), steps=[HR,GM]
```

### 11-Q: Back button without submitting
1. Open leave screen, pick a type and range
2. Tap «الرئيسية» back button
3. Returns to home without submitting; form reset

```sql
-- confirm no extra EVT-LV-REQ was inserted
select count(*) from events
where code = 'EVT-LV-REQ'
  and (at_server at time zone 'Africa/Cairo')::date = (now() at time zone 'Africa/Cairo')::date;
-- should be same count as before
```

### 11-R: History list visible after submission
1. After submitting (11-P), re-open leave screen
2. Leave history card appears below the form
3. Card shows: type, dates, status, approval chain progress

### 11-S: Substitute guard sees their own leave
1. Log out, log in as رجب خليفة (substitute)
2. Home → «اطلب إجازة لنفسك»
3. «لنفسي» section shows رجب خليفة, not رجب حامد
4. رجب خليفة's annual balance = 12 (not 14)

---

## 12 · Leave balance persistence across refresh

### 12-A: Balance survives page refresh
1. Log in as رجب حامد
2. Note subtitle: **الرصيد السنوي: 14 يوم**
3. Submit a 3-day سنوية leave (from 11-P or similar)
4. Home subtitle changes: balance reflects deduction
5. **Refresh the page**, log back in
6. Subtitle still shows reduced balance (not reset to 14)

```sql
-- confirm hydrateState has the right data
select
  payload->>'who'  as who,
  payload->>'type' as type,
  (payload->>'days')::int as days
from events
where code = 'EVT-LV-REQ'
order by at_server;
-- sum of days for who=RH, type in (سنوية,عارضة) = balance deducted from 14
```

### 12-B: Multiple submissions accumulate
1. Submit two separate leave requests (each 2 days)
2. Balance should deduct 4 total
3. After refresh, still 4 deducted

---

## 13 · Shift log (سجل الوردية)

### 13-A: Log entries appear
1. After several actions (bus arrival, worker card, leave submit)
2. Open «سجل الوردية»
3. Each event shows timestamp, description, **اتبعت** (sent to Supabase) or **⚠ مش اتبعت**

### 13-B: All events have اتبعت status
- After a successful action, the log entry must show **✓ اتبعت**
- If any entry shows **⚠ مش اتبعت**, it means Sink.log failed — investigate

```sql
-- recent events to match against log
select code, payload->>'person_name_ar' as person, at_server
from events
where (at_server at time zone 'Africa/Cairo')::date = (now() at time zone 'Africa/Cairo')::date
order by at_server desc limit 20;
```

---

## 14 · Cross-feature checks

| # | Scenario | Expected |
|---|---|---|
| X-1 | Search for a worker who is currently «برة بإذن» | Result subtitle shows their current status |
| X-2 | Submit a leave, then search رجب حامد on home | Guard appears as a worker result if in WORKERS list |
| X-3 | Refresh while محتاج تسجيل has items | Box persists after re-login |
| X-4 | Multiple leave requests exist for رجب حامد | History list in leave screen shows all, ordered correctly |
| X-5 | Use app on mobile browser (or DevTools mobile mode) | Calendar cells are touch-friendly; range taps work correctly |
| X-6 | Open in `?sim=07:30` and log in; advance clock past shift start | Bus tiles update state correctly as time progresses |

---

## 15 · Final DB audit

Run after all tests:

```sql
-- all events logged today, by type
select code, count(*) as n
from events
where (at_server at time zone 'Africa/Cairo')::date = (now() at time zone 'Africa/Cairo')::date
group by code
order by n desc;

-- leave requests specifically
select
  payload->>'who'       as guard,
  payload->>'type'      as leave_type,
  payload->>'days'      as days,
  payload->>'start_day' as start_offset,
  payload->>'steps'     as approval_chain,
  at_server
from events
where code = 'EVT-LV-REQ'
order by at_server;

-- no orphaned sessions (all have person_id)
select count(*) from app_sessions where person_id is null;
-- expect 0

-- event_codes FK integrity (no events referencing unknown codes)
select e.code
from events e
left join event_codes ec on ec.code = e.code
where ec.code is null
limit 10;
-- expect 0 rows
```

---

## 16 · Cleanup

`npm run test:pilot` covers these flows on an in-memory database and leaves nothing behind. Use it first.

If you did test on the live database, delete only the rows you created. Never delete by
date: that also removes the real visitors, leave requests and attendance of the day.

```sql
-- list what was logged while you tested, and note the ids that are yours
select id, code, narrative_ar, at_server
from events
where at_server between '<start>' and '<end>'
order by id;

-- cancel rows first, then the events they point to
delete from events where cancels_event_id in (<your ids>);
delete from events where id in (<your ids>);
```
