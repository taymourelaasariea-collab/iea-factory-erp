# Gate App — Sync from Main · Plan
27 ديسمبر 2026

Porting 4 features from `origin/main` into `feat/pilot` gate app.
Main's gate is hardcoded-data only; our pilot's gate is Supabase-wired.
Every change must respect the pilot's data layer (`Sink`, `WORKERS`, `BUSES` loaded from DB).

---

## Feature Map

| Batch | Feature | Size |
|---|---|---|
| H | «اعتمد» wording fix | XS |
| I | Search by name (البحث بالاسم) | S |
| J | Enhanced محتاج تسجيل box | S |
| K | Self-leave for the guard (اطلب إجازة لنفسك) | L |

---

## Batch H — «اعتمد» wording fix

### What
Replace every occurrence of `اتعتمد` with `اعتمد` across the gate app.
This is a cosmetic text change only — no logic touched.

### Files
| File | Change |
|---|---|
| `apps/gate/app.js` | grep-replace `اتعتمد` → `اعتمد` |
| `apps/gate/index.html` | grep-replace `اتعتمد` → `اعتمد` |

### Smoke test (manual — you)
1. Open gate app `http://localhost:8000/gate/`
2. Log in as رجب حامد (PIN `45678`)
3. Register a worker arrival → check the toast/log message doesn't say `اتعتمد`
4. No visible change expected beyond the word itself

---

## Batch I — Search by name (البحث بالاسم)

### What
A search input on the gate home screen. Guard types 2+ Arabic letters; app shows up to 8 matching names from all sources (buses, agency today, agency known, visitors inside). Tapping a result opens the worker card directly.

Key logic:
- `normA(t)` — normalizes Arabic: أإآ→ا, ة→ه, ى→ي, strips tashkeel, strips م./أ. prefix
- `state.q` — current search text; `setQ` — onChange handler
- Match rule: starts-with OR word-boundary match for 2+ chars; substring match for 3+ chars
- `qRows` — up to 8 results, each with `name`, `sub` (bus · job · status), `open` function
- `hasQ` — true when `normA(q).length >= 2` (controls dropdown visibility)
- `qNone` — true when hasQ but no results
- `qMore` — true when results > 8 (shows "اكتب حروف أكتر")
- Selecting a result sets `q: ''` and navigates to the worker's screen

Sources searched:
1. `WORKERS` array — bus name + job + status from `stOf(w.k).t`
2. `s.agToday` — agency workers present today (role + current status)
3. `s.agKnown` — agency workers known but not arrived today
4. `s.visitors` — visitors currently inside (org + host + arrival time)

### Files
| File | Change |
|---|---|
| `apps/gate/app.js` | Add `normA` function near top; add `state.q: ''`; add `qN`, `qAll`, `qHit` computation + `setQ`/`hasQ`/`qRows`/`qNone`/`qMore` to `renderVals` |
| `apps/gate/index.html` | Add search input + results dropdown on home screen, after the expected-visitor banner and before محتاج تسجيل box |

### HTML structure (from main — copy exactly)
```html
<div style="display: flex; flex-direction: column; gap: 6px">
  <input id="qsearch" class="field" type="search" value="{{q}}" onChange="{{setQ}}"
    placeholder="🔍 ابحث بالاسم" aria-label="ابحث بالاسم" style="border-color: #D9D7D0">
  <sc-if value="{{hasQ}}" hint-placeholder-val="{{ false }}">
    <div style="background: #FFFFFF; border: 1px solid #E3E1DA; border-radius: 16px; padding: 6px; display: flex; flex-direction: column; gap: 4px">
      <sc-for list="{{qRows}}" as="r" hint-placeholder-count="2">
        <button type="button" onClick="{{r.open}}" style="background: #F7F6F2; border: none; border-radius: 12px; padding: 10px 12px; display: flex; flex-direction: column; gap: 2px; color: #1B1B18">
          <span style="font-size: 17px; font-weight: 700">{{r.name}}</span>
          <span style="font-size: 12px; color: #5F5E58">{{r.sub}}</span>
        </button>
      </sc-for>
      <sc-if value="{{qNone}}" hint-placeholder-val="{{ false }}">
        <div style="font-size: 14px; color: #5F5E58; padding: 8px">مفيش حد بالاسم ده</div>
      </sc-if>
      <sc-if value="{{qMore}}" hint-placeholder-val="{{ false }}">
        <div style="font-size: 12px; color: #5F5E58; padding: 4px">فيه أسماء تانية، اكتب حروف أكتر</div>
      </sc-if>
    </div>
  </sc-if>
</div>
```

### Smoke test (manual — you)
1. Open gate home screen (after login)
2. Type `مح` → should show multiple results from different buses
3. Type `إبراهيم` → same as `ابراهيم` (normalization)
4. Type `ةةة` → "مفيش حد بالاسم ده"
5. Type one letter → dropdown stays hidden
6. Tap a result → worker card opens; search field clears
7. Type a known agency worker name → appears with «مكتب البراء» subtitle
8. Type a visitor name (if one is inside) → appears with «زائر» subtitle

---

## Batch J — Enhanced محتاج تسجيل box

### What
Replace the current Batch F/G single-list محتاج تسجيل with main's grouped version.
Four labelled groups, each with an action button:

| Group | Condition | Button |
|---|---|---|
| برة بإذن ولسه ما رجعوش (N) | `P[w.k].st === 'tout'` | «رجع» |
| في الساحة الخارجية (N) | `P[w.k].st === 'yard'` | «رجع جوه» |
| معاهم تأشيرة انصراف (N) | active permit + still inside | «انصرف» |
| زوار جوه المصنع (N) | `v.out == null` | «خرج» |

Box only shows (`hasNotes`) when at least one group is non-empty.
Tapping a name (not the action button) opens the worker card.

### Files
| File | Change |
|---|---|
| `apps/gate/app.js` | Replace `noteRows` computation with `noteGroups` array (4 groups); add `hasNotes` binding |
| `apps/gate/index.html` | Replace محتاج تسجيل section with grouped layout (sc-for over noteGroups, sc-for over group.rows) |

### HTML structure (from main — copy exactly)
```html
<sc-if value="{{hasNotes}}" hint-placeholder-val="{{ false }}">
  <div style="background: #FFFBF4; border: 2px solid #C26A00; border-radius: 22px; padding: 12px 14px; display: flex; flex-direction: column; gap: 8px">
    <div style="font-size: 17px; font-weight: 700; color: #8A4500; text-align: center">محتاج تسجيل</div>
    <sc-for list="{{noteGroups}}" as="g" hint-placeholder-count="1">
      <div style="font-size: 14px; font-weight: 700; color: #5F5E58; text-align: center">{{g.title}}</div>
      <sc-for list="{{g.rows}}" as="r" hint-placeholder-count="2">
        <div style="background: #FFFFFF; border: 1px solid #E3E1DA; border-radius: 14px; padding: 8px 12px; display: flex; justify-content: space-between; align-items: center; gap: 8px">
          <button type="button" onClick="{{r.open}}" style="background: transparent; border: none; padding: 0; display: flex; flex-direction: column; gap: 1px; color: #1B1B18; flex: 1 1 auto">
            <span style="font-size: 16px; font-weight: 700">{{r.name}}</span>
            <span style="font-size: 12px; color: #5F5E58">{{r.sub}}</span>
          </button>
          <button type="button" onClick="{{r.act}}" style="height: 44px; padding: 0 14px; border-radius: 12px; border: 2px solid {{r.bd}}; background: #FFFFFF; color: {{r.bd}}; font-size: 15px; font-weight: 700; white-space: nowrap">{{r.label}}</button>
        </div>
      </sc-for>
    </sc-for>
  </div>
</sc-if>
```

### Smoke test (manual — you)
1. Use sim mode: `http://localhost:8000/gate/?sim=08:00`
2. Log in, confirm arrival for a bus worker
3. Use «خروج بإذن» on that worker → verify they appear in «برة بإذن» group
4. Use «نقل للساحة» on another worker → verify «في الساحة الخارجية» group
5. If a visitor is inside → verify «زوار جوه المصنع» group
6. Tap the worker name (not the action button) → worker card opens
7. Tap «رجع» → worker removed from group, toast appears

---

## Batch K — Self-leave for the guard (اطلب إجازة لنفسك)

### What
The guard (رجب حامد or his substitute رجب أبو خليفة) can request leave for themselves directly from the gate app. This requires porting the full leave module from main.

**How it works:**
- `LV_STAFF` — org chart object: every person who can approve leaves, with their level, role type (`k`), direct reports (`up`), service years, annual balance
- `lvPerson(code)` — returns a person object for the leave form
- `lvForm(self, opts)` — builds the full leave form state: who, type (11 types), start date (calendar picker), days, submission, validation
- Guard identity: `g.sub ? 'RK' : 'RH'` (substitute → رجب أبو خليفة, otherwise رجب حامد)
- Approval chain: guard's chain is `up: []` for RH (goes straight to GM), `up: ['KP', 'WH']` for RK
- `state.lvs` — submitted leave requests array
- `goLeave` — navigates to `screen: 'leave'`
- `isLeave` — controls leave screen visibility
- Leave history shown below the button: last request status or annual balance remaining

**Leave types:** سنوية، عارضة، مرضية، وفاة، أبوة/وضع/رعاية طفل، امتحانات، حج، مخالطة مريض معدي، بدون أجر

**Calendar picker:** always-visible calendar (already in pilot from commit `4051c5d`), «النهارده» and «بكره» quick buttons, Fridays greyed out

**Validation rules (key ones):**
- سنوية 1 day: at least 1 day notice
- سنوية 2-3 days: at least 3 working days notice
- سنوية >3 days: at least 15 days notice
- عارضة/مرضية/وفاة/أبوة: same day, before shift
- Fridays blocked as start day
- Max days per type enforced (e.g. عارضة max 2 days)

### Files
| File | Change |
|---|---|
| `apps/gate/app.js` | Add `LV_STAFF`, all `lv*` helper functions (~120 lines from main); add `state.lvs: []`; add leave bindings to `renderVals` (`lf`, `isLeave`, `goLeave`, `lvHasList`, `lvList`, `myLvSub`, `myLvFg`) |
| `apps/gate/index.html` | Add «اطلب إجازة لنفسك» button on home screen; add full `isLeave` screen section (copy from main's gate HTML) |

### Home screen button placement
After the main action tiles (buses, agency, visitor, vehicle), before the late/inside/log links:
```html
<button type="button" onClick="{{goLeave}}" style="width: 100%; min-height: 72px; border-radius: 18px; border: 1px solid #E3E1DA; background: #FFFFFF; color: #1B1B18; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px">
  <span style="font-size: 18px; font-weight: 700">اطلب إجازة لنفسك</span>
  <span style="font-size: 14px; color: {{myLvFg}}">{{myLvSub}}</span>
</button>
```

### Smoke test (manual — you)
1. Log in as رجب حامد (PIN `45678`)
2. Home screen → tap «اطلب إجازة لنفسك»
3. Leave screen opens; «لنفسي» group shown with رجب حامد
4. Select «سنوية», pick a date 2+ days from now, 1 day → submit
5. Toast confirms + event logged
6. Return to home → button subtitle shows «آخر طلب: في الانتظار»
7. Log out, log in as رجب خليفة (PIN `56789`)
8. Home → «اطلب إجازة لنفسك» → «لنفسي» now shows رجب أبو خليفة
9. Try «عارضة» starting today → should submit without date notice
10. Try «سنوية» starting today → should show validation error

---

## Implementation order

```
H → I → J → K
```
Each batch committed separately. No batch depends on the previous except that K should come last (largest, cleanest diff).

---

## Full smoke test for Claude Desktop

**Pre-conditions:**
- Gate app running at `http://localhost:8000/gate/` (or Cloudflare URL)
- DB seeded with real worker data
- Guard PIN `45678` = رجب حامد, `56789` = رجب خليفة (substitute)
- Use `?sim=08:00` for time simulation if needed

**Setup SQL — run before testing:**
```sql
-- confirm event_codes are seeded (must be > 0, ideally 30+)
select count(*) from event_codes;

-- confirm enum_options are seeded (must have tout_reason rows)
select count(*) from enum_options where category = 'tout_reason';

-- confirm current_worker_status view exists
select count(*) from current_worker_status;

-- check a few workers are present
select code, name_ar, status from current_worker_status limit 5;
```

If event_codes count = 0 → apply migration `20261227130000_seed_event_codes.sql` in SQL Editor.
If tout_reason count = 0 → apply migration `20261227140000_seed_enum_options.sql` in SQL Editor.

**Batch K extra setup — run once before testing leave:**
```sql
-- seed EVT-LV-REQ and EVT-LV-DEC (added after the migration was already applied)
insert into event_codes (code, category, description_ar, description_en, routes_to)
values
  ('EVT-LV-REQ', 'leave', 'طلب إجازة اتبعت للموافقة',           'Leave request submitted for approval',          '{HR-2-MGR,GM-1-GM}'),
  ('EVT-LV-DEC', 'leave', 'قرار على طلب إجازة (موافقة أو رفض)', 'Leave request decision (approved or rejected)', '{HR-2-MGR}')
on conflict (code) do update set description_ar = excluded.description_ar;

-- verify
select code from event_codes where category = 'leave';
-- expect 2 rows: EVT-LV-REQ, EVT-LV-DEC
```

---

### H — «اعتمد» wording

| # | Action | Expected |
|---|---|---|
| H-1 | Log in, trigger any event that previously showed «اتعتمد» | Word now reads «اعتمد» |
| H-2 | Grep gate app.js and index.html for «اتعتمد» | Zero results |

---

### I — Search by name

| # | Action | Expected |
|---|---|---|
| I-1 | Home screen → type `مح` in search box | Dropdown opens with workers matching مح from any bus |
| I-2 | Type `إبراهيم` | Same results as typing `ابراهيم` |
| I-3 | Type `ة` or single letter | Dropdown stays hidden |
| I-4 | Type a name with no match | «مفيش حد بالاسم ده» |
| I-5 | Type a name with >8 matches | «فيه أسماء تانية، اكتب حروف أكتر» |
| I-6 | Tap a worker result | Worker card opens; search field clears |
| I-7 | Register an agency worker via مكتب البراء, return to home, search their name | Appears with «مكتب البراء» subtitle |
| I-8 | Add a visitor, return to home, search visitor name | Appears with «زائر» subtitle while inside |
| I-9 | Visitor exits, search their name again | No longer in results |

---

### J — Enhanced محتاج تسجيل box

| # | Action | Expected |
|---|---|---|
| J-1 | Home with no active actions | محتاج تسجيل box hidden |
| J-2 | Send a worker out on خروج بإذن | «برة بإذن ولسه ما رجعوش» group appears with their name |
| J-3 | Tap «رجع» next to that worker | Worker marked as returned; group disappears if empty |
| J-4 | Move a worker to outer yard via كارت العامل | «في الساحة الخارجية» group appears |
| J-5 | Tap «رجع جوه» | Worker returned inside; group clears |
| J-6 | Register a visitor entry | «زوار جوه المصنع» group appears |
| J-7 | Tap «خرج» next to visitor | Visitor logged out; group clears |
| J-8 | Tap the worker name (not action button) | Worker card opens |
| J-9 | Multiple groups active simultaneously | All 4 groups visible, each with correct count in title |

---

### K — Self-leave for guard

| # | Action | Expected |
|---|---|---|
| K-1 | Log in as رجب حامد (45678) → home | «اطلب إجازة لنفسك» button visible; subtitle shows annual balance |
| K-2 | Tap button | Leave screen opens; «لنفسي» section shows رجب حامد |
| K-3 | Select «سنوية», pick today as start | Validation error: not enough notice |
| K-4 | Select «سنوية», pick a date 2+ days from now, 1 day | No error; submit enabled |
| K-5 | Submit | Toast confirms; event logged (EVT-LV-REQ); screen returns to home |
| K-6 | Home button subtitle | Shows «آخر طلب: في الانتظار» |
| K-7 | Tap button again | Leave screen shows request history card |
| K-8 | Log out → log in as رجب خليفة (56789) | Leave screen «لنفسي» shows رجب أبو خليفة, not رجب حامد |
| K-9 | Select «عارضة» starting today | No notice error; submits fine |
| K-10 | Try Friday as a start date | Date grayed out / validation error «الجمعة يوم الراحة» |
| K-11 | Select «سنوية» for 0 days or over max | Validation error shown |
| K-12 | Back button from leave screen | Returns to home without submitting |

**Balance persistence across refresh (K-13 to K-16):**

| # | Action | Expected |
|---|---|---|
| K-13 | Note the balance shown: «الرصيد السنوي: 14 يوم» | Starting balance = LV_STAFF.RH.ann = 14 |
| K-14 | Submit a سنوية leave for 3 days → check home subtitle | Balance subtitle updates to reflect 3 days deducted |
| K-15 | Refresh page → log back in | Balance still shows 11 يوم (not reset to 14) — hydrated from EVT-LV-REQ in DB |
| K-16 | Verify in DB: `select payload->>'who', payload->>'type', payload->>'days' from events where code = 'EVT-LV-REQ' order by at_server desc limit 5;` | Row exists with who=RH, type=سنوية, days=3 |

---

### D — Departure screen wiring (انصراف / خروج مؤقت / ساحة)

> Tests the 4 buttons visible in the screenshot: معاه تأشيرة، من غير تأشيرة، خروج مؤقت بإذن، نقل للساحة الخارجية — plus DB persistence on refresh.

**Pre-condition:** A worker is in `in` state and it is before their shift end time (so early-departure buttons appear).

| # | Action | Expected |
|---|---|---|
| D-1 | Open worker card for an `in` worker before shift end | Warn banner shows «لسه بدري»; buttons «معاه تأشيرة» and «من غير تأشيرة» visible for visa-required workers |
| D-2 | Tap «معاه تأشيرة» | Worker goes to `out`; toast shows «انصراف بدري معاه تأشيرة»; log entry marked ✓ اتبعت (or ⚠ if DB miss) |
| D-3 | Refresh page, re-login | That worker appears as `out` (not `in`) — DB event EVT-ATT-OUT-VISA restored correctly |
| D-4 | Repeat with a different worker, tap «من غير تأشيرة» | Worker goes to `out`; toast sent; log entry marked ✓ اتبعت |
| D-5 | Refresh page, re-login | That worker still `out` — EVT-ATT-OUT-NOVISA restored |
| D-6 | For a visa-exempt worker (or manager), verify buttons read «انصراف بإذن من رئيسه» and «انصراف من غير إذن» instead | Correct buttons shown per visa-exempt status |
| D-7 | Tap «خروج مؤقت بإذن» for an `in` worker | wMode sub-screen opens; reason grid shows ≥ 4 reasons (مشوار شغل، شراء أكل، علاج، ظرف شخصي، تعبان، أخرى) |
| D-8 | Tap a reason (e.g. «ظرف شخصي») | Worker goes to `tout`; appears in محتاج تسجيل «برة بإذن» group; DB event EVT-ATT-BRK logged |
| D-9 | Refresh page, re-login | Worker still in `tout` — EVT-ATT-BRK correctly hydrated |
| D-10 | Tap «رجع من الإذن» from محتاج تسجيل | Worker returns to `in`; DB event EVT-ATT-BRK-END logged; group disappears |
| D-11 | Refresh after return | Worker in `in` state — BRK-END hydration works |
| D-12 | Tap «نقل للساحة الخارجية» for an `in` worker | Worker goes to `yard`; appears in محتاج تسجيل «في الساحة الخارجية» group; EVT-ATT-YARD-OUT logged |
| D-13 | Refresh page, re-login | Worker still `yard` — EVT-ATT-YARD-OUT hydrated |
| D-14 | Tap «رجع جوه» from محتاج تسجيل | Worker returns to `in`; EVT-ATT-YARD-IN logged; group clears |
| D-15 | Refresh after yard return | Worker in `in` — YARD-IN hydrated |
| D-16 | Check events in DB | `select code, payload->>'person_name_ar' from events where (at_server at time zone 'Africa/Cairo')::date = current_date order by at_server` — all 4 event codes present with correct worker names |

---

### Cross-feature checks

| # | Check | Expected |
|---|---|---|
| X-1 | Search for a worker who is «برة بإذن» | Result subtitle shows their current status |
| X-2 | Submit a leave request then search the guard's own name | Guard appears in WORKERS search result |
| X-3 | Refresh the page while محتاج تسجيل box has items | Box persists (state reloaded from DB / local state) |
| X-4 | Open gate on mobile browser | Search input opens native keyboard; calendar is touch-friendly |

---

## Cleanup SQL (run after testing to reset state)

```sql
-- remove test leave requests (events only — no people table changes needed)
delete from events
where code in ('EVT-LV-REQ', 'EVT-LV-DEC')
  and (at_server at time zone 'Africa/Cairo')::date = current_date;

-- verify clean
select code, count(*) from events
where (at_server at time zone 'Africa/Cairo')::date = current_date
group by code order by count desc;
```
