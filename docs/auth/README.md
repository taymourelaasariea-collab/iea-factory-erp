# Authentication — how people log in

**Audience:** owner, HR, operations. Non-technical.
**Companion:** `docs/auth/implementation.md` (for developers).
**Status:** pilot. What's described below is what ships for the first few weeks. The hardening roadmap is in §5.

---

## 1. The three kinds of users

| User | Example | Where they log in |
|---|---|---|
| **Guard** | رجب حامد (and his substitute رجب خليفة) | The gate phone, with a 5-digit PIN |
| **Manager** | GM, HR, production manager, maintenance manager, etc. | The attendance dashboard on their own device (phone or laptop) |
| **Everyone else** | Workers, agency labour, visitors, truck drivers | **Do not log in.** They are subjects of what the guard records, not users of the system |

---

## 2. What we have today — the pilot

### For the guard

- Gate phone opens the app. The first thing the guard sees is a 5-digit PIN pad.
- Each guard has their own PIN (رجب حامد: `45678`, رجب خليفة: `56789`).
- The PIN is checked on the database server — not on the phone. The PIN itself never leaves the device unless we're online, and the stored version is one-way hashed so no one can read it, not even us.
- If the substitute logs in, the GM, HR, and the regular guard are **automatically notified** (event `EVT-SEC-SUB`). This is not optional; the moment a different PIN unlocks the phone, the alert fires.
- The guard stays logged in for the rest of the shift. At shift end they log out manually (the nightly auto-close is deferred — see §5).
- Every tap the guard makes is **stamped with their name**. HR can see exactly who entered what.

### For managers (dashboard viewers)

**Not yet implemented.** Today, anyone who knows the URL `/attendance/` can see the dashboard. There's no login screen on the attendance apps at all.

Before the pilot opens to real managers, we need to add email login (magic-link). Until then, access is restricted by not sharing the URL.

### For workers, agency, visitors, trucks

They never log in. They appear in the system because the guard records their arrivals, departures, movements, and so on. None of them has a password, PIN, or account.

---

## 3. What the current setup DOES protect against

| Threat | Protection |
|---|---|
| Random person on the street guessing a PIN | PIN pad has 100,000 combinations; three wrong attempts show an error and the gate app doesn't retry automatically |
| Someone reading the PIN out of the app's code | PINs are stored on the database, hashed. The app code only receives a pass/fail answer |
| Substitute guard using the device without telling anyone | Different PIN = immediate alert to GM + HR + regular guard |
| A guard claiming "I didn't record that" | Every event carries the guard's name + a device identifier + a server-side timestamp |
| Someone editing the past to cover tracks | Events are never deleted. Corrections appear as new rows that reference the old row |

---

## 4. What the current setup does NOT protect against — and why that's okay for now

**The honest version:**

> *During the pilot, anyone who knows the gate app's URL can, in principle, use browser developer tools to send fake events to the database — pretending to be any guard or any manager. They'd need some technical knowledge, but it's not a secret attack; the design assumes you trust the one phone that has the URL.*

Why we accept this risk for the pilot:

1. **Only one phone has the URL.** It lives at the gate. No one else is given the link. No public announcement.
2. **The pilot is short** (days to weeks). Narrow window of exposure.
3. **Nothing auto-pays off these events.** HR reviews the data before any salary is affected. A fake entry would be caught by a manager who says *"he wasn't here today."*
4. **Every event leaves fingerprints.** If someone forges a record, we can see the device fingerprint doesn't match the gate phone's, the timing is wrong, or the pattern looks unusual.
5. **Changing the keys takes 5 minutes.** If we suspect the URL has leaked, we rotate the keys in Supabase and redeploy. The old access stops working instantly.

Why this becomes unacceptable **before** scaling or going to production:

- The URL ends up known to more people.
- Events start to drive payroll, discipline, or legal records.
- Discovering a forgery weeks later could damage someone's livelihood.

So before anything consequential depends on this data, we close the gap. The plan is below.

---

## 5. What's coming later — the hardening roadmap

**Tracked in task #11.** Three improvements, in priority order:

### 5.1 Real login for managers

- Manager visits the attendance dashboard URL.
- Types their email. Supabase emails them a one-time link.
- Click the link → they're logged in for a few days.
- The dashboard reads their role and shows them only what they're allowed to see (dept managers see their own dept; GM + HR + sales + accounts see money).

### 5.2 Guard auth that can't be bypassed

Currently, the guard's identity is "trusted" based on what the PIN unlocked on the phone. The database doesn't independently verify each tap came from the authenticated guard. The fix is to tie each event cryptographically to the PIN login — so a tap can only succeed if the database can confirm the guard is still logged in.

Three ways to do this. All of them are standard patterns. The team will pick one based on how much time is available:

- **Easiest:** every event the guard logs goes through an extra "prove it's you" check tied to their PIN session. Half a day to a day of work.
- **Cleanest:** the PIN login issues a cryptographic token that the database verifies on every subsequent request. One day.
- **Strongest:** all events go through a secure server function that itself re-checks the PIN. One to two days.

### 5.3 Nightly session close + audit

- At 7:35 AM and 7:35 PM Cairo time, the database automatically closes any guard session still open. A log entry records why.
- Monthly, HR runs a report: "which days did a substitute log in," "which sessions lasted suspiciously long," "what time of day do most logins happen."

---

## 6. What to do if…

| Situation | What to do |
|---|---|
| **Guard forgot PIN** | HR resets it by issuing a new PIN. Old PIN immediately stops working. |
| **Substitute hasn't been added to the system** | HR adds them via the Supabase dashboard (a new `people` row with their own PIN). Guard app sees the new PIN the next time they open the app. |
| **GM wants to know "did رجب log in today?"** | Any session is visible in the database. HR can query or the GM app will surface this in the future. |
| **Suspicion the URL or anon key has leaked** | (1) Rotate the Supabase anon key via the dashboard. (2) Redeploy to Netlify. (3) The guard logs in once more; everything else continues as before. 5–10 minutes end to end. |
| **A manager says "I didn't do that"** | Check the event's `by_person_id` and `device_fingerprint`. If the fingerprint is from the gate phone, the guard logged it under that manager's name — probably in error. If the fingerprint is unknown, investigate. |
| **Guard disputes an event they did log** | The 3-minute undo window would have handled it in real time. After that, HR writes a correction event — the original stays in the log forever, the correction overrides the current view. |

---

## 7. Quick reference

| Question | Answer |
|---|---|
| How do guards log in? | 5-digit PIN on the gate phone |
| How do managers log in? | Not yet. Email magic-link coming in task #11 (§5.1) |
| Are PINs stored safely? | Yes, one-way hashed with bcrypt, never in app code |
| Can two guards share one PIN? | No. Each PIN maps to one person. Substitute has their own PIN. |
| What stops someone forging an event? | Not much, during the pilot. §4 explains why that's acceptable here, §5.2 explains the fix. |
| Can we tell who did what? | Yes — every event carries the person's ID + a device fingerprint + two timestamps. |
| What does "EVT-SEC-SUB" mean? | Substitute guard logged in. Auto-alerts GM, HR, and the regular guard. |

---

## 8. Where things live

- **PIN definitions & hashes** — `people.pin_hash` column in Supabase (one-way bcrypt).
- **The login RPC** — `validate_pin(pin, device_fingerprint)` function in the database.
- **Session tracking** — `guard_sessions` table — one row per login.
- **Every event the guard logs** — `events` table, with `by_person_id` = whoever is logged in.
- **This document** — the stakeholder-facing version. The developer-facing version is at `docs/auth/implementation.md`.
