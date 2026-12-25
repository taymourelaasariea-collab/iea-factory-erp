# Attendance Dashboards — Explained

**For:** anyone who wants to understand how the attendance dashboards work — the owner, HR, ops.
**Companion:** `docs/task-8-tracker.md` (the developer-facing working notes).

This document grows as we wire the dashboards up. If you're reading it before we finish, some sections will say "coming soon."

---

## 1. What the dashboards are

Two web pages that show attendance in near-real time:

| Page | Who it's for | URL |
|---|---|---|
| **Factory dashboard** | GM, HR, sales, accounts — people who should see the whole factory | `/attendance/` |
| **Manager dashboard** | Department managers — see only their own department | `/attendance/manager/` |

They are **read-only**. The guard's gate app is the one creating data; these dashboards just display it.

---

## 2. What they used to show (before task #8)

**Hand-typed fake data.** Every bus arrival time, every absent name, every percentage — written into the JavaScript file as a string. The dashboards showed the same demo state every time you loaded them, forever.

Why it was that way: when the dashboards were first built, the gate app didn't talk to any database. There was nothing real to show. The demo gave us a design to review.

---

## 3. What they will show (after task #8 finishes)

The actual events the guard records, in real time.

- Guard taps "عربية الروبي وصلت" → within a second or two, HR's dashboard shows الروبي arrived.
- Guard marks someone absent → the absent list on the dashboard updates.
- Guard registers a visitor → that visitor appears in the "inside" tab.
- Guard logs out → that's recorded.

Everything the gate app does is a **row in Supabase's `events` table**. The dashboards are nothing more than **views over that table** — filtered, sorted, counted, and dressed up.

---

## 4. The five pieces we're building

| # | Piece | Status | What it means |
|---|---|---|---|
| **8A. Design** | ✅ Done | We agreed on 6 decisions about how the dashboards should behave. See §6 below. |
| **8B. Database views** | ✅ Done & verified | Supabase now knows 6 saved queries + 1 function. All tested against live data. See §7 below for what each answers. |
| **8C. Main dashboard** | ✅ Done — awaiting your visual verification | Factory dashboard JS rewritten. Each hand-typed array replaced with a live call to one of the 10 Supabase views. Red banner appears if Supabase is unreachable. Manual refresh button in the header. "قريباً" chips on sections that need the HR app. |
| **8D. Manager dashboard** | Not started | Same thing for the manager version. Smaller, almost identical work. |
| **8E. Live updates** | Not started | Make the page auto-refresh when new events come in, so HR doesn't have to hit F5. |

---

## 5. Important things to know before we start

### 5.1 No login yet

Right now, anyone who knows the dashboard URL can see everything — including money numbers (fines, bus fares). Task #9 adds manager email login, which will scope who sees what. Until then, treat the dashboard URL like a password: don't share it broadly.

### 5.2 Historical data is sparse

Events only started landing in Supabase yesterday during the smoke test. So:
- Monthly chart will look empty-ish until we've run the gate for a week or two.
- Person cards for workers who've never had the gate record them will show "no data yet."

This is normal and expected. It fills in as the pilot runs.

### 5.3 What gets shown vs computed vs missing

| Category | Where it comes from |
|---|---|
| **Who arrived today, when, on what bus** | Directly from events — we have this now. |
| **Who's absent** | Computed: compare today's arrivals to bus rosters. |
| **Who's late** | Computed: compare arrival time to due time, apply grace window. |
| **Current headcount in each department** | Computed: who has arrived minus who has departed. |
| **Who's on the gate "inside" list** | Computed from entry/exit events. |
| **Leave balances, penalties, 6-day week history** | **Not yet** — those systems aren't built. We'll show placeholders. |
| **Monthly attendance %** | Computed per day from events. Sparse until we have history. |

---

## 6. Design decisions (locked in 8A)

### 6A. "Today" = Cairo calendar day

Midnight to midnight, Cairo time. An event logged at 23:50 is today's; at 00:10 it's tomorrow's. Simple rule HR can follow. Night shifts that straddle midnight will split across two days — accepted quirk.

### 6B. Money visibility

**Important to know.** The dashboard shows all money numbers (fines, bus fares, overtime amounts) to anyone who can open its URL. There is no in-dashboard permission layer. **Until task #9 adds manager login, treat the dashboard URL like a password.**

Why this choice: keeping the dashboard "simple and open" avoids writing per-column hiding logic that we'd have to replace anyway when real auth lands. The dashboard URL stays off public channels during the pilot; task #9 makes it formal.

### 6C. Person card — show only what exists

The person card today will show:
- Today's arrival time and bus
- Today's lateness (if any)
- Today's departure
- Name, code, job, bus, supervisor (from reference tables)

It will **NOT** show (yet — these need apps that aren't built):
- **Leave balances** (annual / casual / sick) — needs the HR app to record leave decisions.
- **Penalty history** — same.
- **6-day attendance grid** — needs ~a week of event history (will auto-populate).
- **Monthly attendance percentage** — same.
- **Break minutes used today** — needs the supervisor/mixer app to record breaks.

We're not showing placeholder fake values. The sections just aren't there. When the HR/supervisor apps come online, these sections get added.

### 6D. Gate stream filters

Keeping the current 4 chips (Buses / Workers / Visitors / Trucks), mapped to event code prefixes. Agency labour goes under Workers; security sub-events only visible when "All" is selected.

### 6E. Monthly chart with little data

Chart only shows days we have data for. First few days of the pilot = 1-3 bars. Grows as the pilot runs. No fake zeros for empty days.

### 6F. When Supabase is unreachable

Dashboard shows an **empty state with a loud red banner** ("فيه مشكلة في الاتصال بالقاعدة · كلّم الـ IT"). No fake demo data. Matches the gate app's philosophy: when broken, be obviously broken.

### 6G. Realtime refresh behavior

**Coming in 8E.** Options: re-fetch everything on any event (simple, maybe slow), or patch the UI based on which rows changed (fast, complex). Deferred to the realtime sub-task.

---

## 7. What the database now knows how to answer (8B)

Each of these is a **saved query** in Supabase. They look like tables when you query them — but under the hood, they run their SELECT against the live `events` table. The dashboard just asks the saved query by name and gets back fresh answers every time.

| Query name | In plain English, answers: |
|---|---|
| `v_events_today` | *"Everything that happened today, with the guard's name attached, skipping anything that was undone."* The foundation under the next five. |
| `v_buses_today` | *"For each of the 7 real buses — did it arrive yet, when, how late, how many riders got on, how many were missing, and how much fine (if any) is on the driver."* |
| `v_absent_today` | *"Names of everyone the guard marked absent today."* |
| `v_late_today` | *"Names of everyone who arrived today but was late — with how many minutes."* |
| `v_gate_timeline` | *"A time-ordered log of today's gate activity, with a category tag so the dashboard can show chips (buses / workers / visitors / trucks)."* |
| `v_monthly_attendance` | *"For each day in the last month that had any attendance data, what percentage of expected workers arrived."* |
| `person_card(person_id)` | A **function** that takes one worker's ID and returns a JSON bundle with: their basic info (name, job, bus, supervisor), today's events for them, a summary of whether they arrived/were absent/left/are currently on break. Used when HR drills into a specific person. |

### Four more queries added after a KPI review

Before writing the dashboard code, we checked what managers would want at a glance that wasn't in the original list. Four more saved queries landed (same migration file — one file, 10 views + 1 function, cleanly organized):

| Query name | In plain English, answers: |
|---|---|
| `v_areas_today` | *"For each department (Production, Quality, Warehouse, etc.) — how many of its people are inside right now vs how many are expected."* |
| `v_inside_now` | *"Right this second — how many workers are inside the factory, how many were expected, how many agency workers are in, how many visitors are still here, how many trucks."* This drives the big header strip of the dashboard. |
| `v_agency_today` | *"For each role we asked the agency to send (production / cleaning / warehouse) — how many did they actually send and how many are missing."* HR uses this to call the agency when under-delivered. |
| `v_on_break_now` | *"Who's currently on a break or temporary exit — hasn't come back yet."* Supervisors use this to spot people who've been out too long. |

### What's intentionally NOT answered yet

These would make the dashboards more complete, but they can't exist until other apps are built or we have more data:

- **Leave balances** (how many annual/casual days taken + remaining) — needs an HR app that records leave decisions.
- **Penalty history** — same.
- **Last 6-day attendance grid** on person card — will populate naturally after a week of pilot usage.
- **Monthly attendance %** on person card — same.
- **Break minutes used today** — needs the supervisor/mixer app to record breaks.
- **Place-level breakdown** (not just dept — specific stations like S1-OVN, PK-S) — needs the HR app to maintain per-person place assignments, or a mapping migration. Dept-level is enough for pilot.
- **"Watch list" of repeat offenders** (`v_watch_list`) — needs a week+ of history to be meaningful. Revisit mid-pilot.
- **Trends & comparisons** (today vs 7-day average) — same, needs history.
- **Total overtime hours** — the gate records OT as a flag but not structured minutes. Would need shift-end calculations.

Nothing's blocking the pilot. Just gaps to track.

---

## 8. What we're NOT building (bigger picture)

- **Manager login + money-column scoping** — task #9.
- **Admin edit UI** for correcting an attendance record — task #11.
- **Push notifications** when something urgent happens — task #11.
- **Deep analytics** (trends, comparisons, exports) — would be built atop task #8 later.

---

## 8. How to tell if it's working

Once 8C + 8D are done, you'll be able to:

1. Open the dashboard.
2. Have the guard do something in the gate (arrive a bus, mark someone absent).
3. Within 1–2 seconds the dashboard reflects it, without touching anything.

If the dashboard shows "no data" and the gate is active, something's wrong. The developer tracker (`task-8-tracker.md`) has a troubleshooting checklist.
