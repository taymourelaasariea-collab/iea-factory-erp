# Gate app — 7 feature upgrades

**Date:** 2026-12-26
**Scope:** `apps/gate/` only. Attendance, admin, mixer, production-manager are untouched.
**Context:** `feat/pilot` rewrote the gate for Supabase but didn't port every piece of logic from `main`'s prototype. This plan ports the missing pieces and adds the new business rules the owner decided on.

---

## The 7 features, in plain English

### 1. Managers & department heads — attendance only, no file
Managers and department heads get their arrival and departure recorded like anyone else. But when the guard taps their card, the card shows only name + status; it does **not** show leave balance, penalty history, or personal details.

**Who counts as "manager/head":** anyone on the `إدارة ومهندسين` bus (self-transport, non-stay), i.e. `kind='manager'` or `role_code` starts with `MGR`/`SUP` for department heads. Final list comes from `people.kind`.

**Guard sees:** name, department, current status (in / out / outside with permission), buttons to record arrival/departure. Nothing else.

### 2. Exit visa — engineers, supervisors, shift heads, mixers
Engineers, supervisors, shift heads, and mixers (الإنتاج department staff) leaving the factory **before shift end** need an approved exit visa. Three exceptions: **م. أحمد قطب**, **هدير خالد**, **م. محمد عطية** — they don't need a visa.

**How it works:** the guard sees two buttons when one of those people tries to leave early:
- **"معاه تأشيرة"** → records normal early departure
- **"من غير تأشيرة"** → records `انصراف بدون إذن رئيسه` and alerts the supervisor + HR

The visa itself is a **paper form** (pilot decision — no app for it yet). Guard just confirms visually before tapping "معاه تأشيرة".

### 3. Remove "موظف لوحده" button from home screen
Today the home screen has a "موظف لوحده" button that opens a free-form worker picker. Remove it. Every worker's card must be reached by:
- Tap bus on home → tap worker in bus list → worker card
- Agency: tap agency tile on home → tap worker in agency list → worker card
- "رجوع" on the worker card returns to the bus/agency page they came from (already works via `wFrom`)

### 4. "محتاج تسجيل" box on home screen
A new box at the top of the home screen listing everyone waiting for the guard's next tap:
- **"رجع"** — person went out with permission (`st='tout'`); tap records their return
- **"رجع جوه"** — person in outer yard; tap moves them inside
- **"انصرف"** — person showed exit visa earlier but didn't actually leave yet
- **"خرج"** — visitor who checked in but not out yet

Tapping a row opens the person's card (or commits the action inline if obvious).

### 5. "في الساحة الخارجية" status
New state between `in` and `out`. A worker (or agency worker) can be marked "في الساحة الخارجية" — still counts as inside the factory, no fine, but visible as a different status.

Button appears on the worker card: **"في الساحة الخارجية"**. From there, **"رجع جوه"** returns them to normal "in", **"انصرف"** records departure.

### 6. Exit visa applies to workers too (not just engineers/managers)
Remove the old "انصراف بإذن من رئيسه" button from worker cards (the guard used to decide verbally). Replace with the same two-button visa flow as in feature #2 for all workers who leave before shift end.

### 7. Warehouses, maintenance, quality workers — verbal check (pilot carve-out)
These three departments don't have an app yet. For them, the guard still asks verbally: "معاه إذن من رئيسه؟" The worker card shows a hint banner reminding the guard to ask. Post-app rollout, this reverts to the standard visa flow.

**Who counts:** anyone whose `role_code` starts with `WHS-` / `MNT-` / `QC-` in `people.role_code` (or equivalent department code).

---

## Files that will change

### Code
- `apps/gate/app.js` — all 7 features land here. State additions: `yardSet` (who's in outer yard), `visaSet` (who has shown a visa), existing `wFrom` reused for navigation.
- `apps/gate/index.html` — template changes: new `محتاج تسجيل` box on home, outer-yard button on worker card, visa buttons on exit flow, hide file sections when manager.

### Data (minor)
- `supabase/seed-data/event_codes.json` — add new event codes:
  - `EVT-ATT-YARD-OUT` (moved to outer yard)
  - `EVT-ATT-YARD-IN` (moved back inside from yard)
  - `EVT-ATT-OUT-VISA` (left with visa)
  - `EVT-ATT-OUT-NOVISA` (left without visa)
- `supabase/seed-data/app_settings.json` — add `visa_exempt_people` setting (comma-separated list of codes) so the 3 exempt names are not hardcoded.

### Docs
- `docs/user-guides/gate.md` — update the Arabic user guide
- `docs/apps/gate.md` — update developer notes
- `docs/changelogs/gate.md` — append an entry

---

## Implementation batches

Each batch is self-contained — the app keeps working between batches. Commit after every batch. If something breaks, you can revert one batch without losing the others.

### Batch A — data & constants (no UI change)
1. Add new event codes to `supabase/seed-data/event_codes.json`.
2. Add `visa_exempt_people` to `supabase/seed-data/app_settings.json` with the 3 codes.
3. Run `apply_seed.mjs` to upsert.
4. Add two helpers in `apps/gate/app.js`:
   - `isManagerKind(w)` — true if `w.kind === 'manager'` OR role is department head
   - `needsVisa(w)` — true if production dept AND not in visa-exempt list
5. Load `visa_exempt_people` at roster-load time.

**Gate:** no visible change; everything still works as before.

### Batch B — feature #1 — manager card hides file sections
1. In `apps/gate/index.html`, wrap the file-section blocks (leave balance, penalty history, personal data) in `sc-if value="{{ wShowFile }}"`.
2. In `apps/gate/app.js`, compute `wShowFile = !isManagerKind(W)` and expose on state.

**Gate:** managers get a minimal card.

### Batch C — feature #3 — remove "موظف لوحده" from home
1. Delete the home-screen button and its screen handler.
2. Remove the `homeSoloOpen` action / state variable.
3. Make sure bus→worker and agency→worker nav still works (it does — unchanged).

**Gate:** home is cleaner; worker cards still reachable from bus/agency pages.

### Batch D — feature #5 — outer-yard status
1. Add new person state `yardAt` alongside `arr` / `outAt` / `toutAt`.
2. Add "في الساحة الخارجية" button to worker card when `st='in'`.
3. Add "رجع جوه" button to worker card when `st='yard'`.
4. Update `wStText` logic to show "في الساحة الخارجية" when `st='yard'`.
5. Emit `EVT-ATT-YARD-OUT` / `EVT-ATT-YARD-IN`.

**Gate:** workers can be moved to outer yard and back. No fines.

### Batch E — feature #2 + #6 — exit visa flow
1. Replace the old "انصراف بإذن من رئيسه" / "انصراف من غير إذن" buttons with:
   - If `needsVisa(W)` AND before shift end: show **"معاه تأشيرة"** + **"من غير تأشيرة"**
   - If worker is in visa-exempt list OR after shift end: show normal "انصراف"
2. Emit `EVT-ATT-OUT-VISA` / `EVT-ATT-OUT-NOVISA`.
3. Make sure the event payload includes the supervisor code so alerts route.

**Gate:** early departure now has a visa gate for the right people.

### Batch F — feature #7 — verbal-check hint banner
1. Add `needsVerbalCheck(w)` — true for WHS/MNT/QC role codes.
2. In worker card, show a yellow banner **"اسأله إذا كان معاه إذن من رئيسه"** when true.
3. The buttons are the standard visa flow from Batch E (the banner is just a reminder).

**Gate:** guard sees the reminder for 3 departments.

### Batch G — feature #4 — "محتاج تسجيل" box on home
1. Compute a flat list of pending-registration rows from state:
   - Everyone with `st='tout'` → "رجع" row
   - Everyone with `st='yard'` → "رجع جوه" row
   - Everyone with `visaShown` and not yet out → "انصرف" row (new transient state)
   - Every visitor currently inside → "خرج" row
2. Render at the top of home screen above the bus list.
3. Tapping a row opens the person's card (same as bus→worker nav).

**Gate:** guard has a single place to see what's outstanding.

### Batch H — docs + changelog
1. Update `docs/user-guides/gate.md` (Arabic) with all 7 features.
2. Update `docs/apps/gate.md` with developer notes on new state shape.
3. Append entry in `docs/changelogs/gate.md`.

---

## Open questions (clarify before Batch E)

1. **Visa approval source:** confirmed as **paper form** for pilot. Guard eyeballs it before tapping "معاه تأشيرة". No app flow needed.
2. **"محتاج تسجيل" box position:** at the top of the home screen, above the bus list. Hidden when empty.
3. **Visa-exempt list storage:** will live in `app_settings.visa_exempt_people` as comma-separated person codes, so the admin can edit without redeploying.

---

## Done = all of these

- [ ] Batches A–H committed, one commit per batch
- [ ] No regression in existing tests (`npm test`)
- [ ] Manual smoke test on the gate in a phone-sized window:
  - [ ] Log in, record arrival for a worker
  - [ ] Try early departure for a production worker → visa buttons appear
  - [ ] Try early departure for م. أحمد قطب → normal "انصراف"
  - [ ] Try early departure for a WHS worker → yellow banner + visa buttons
  - [ ] Move a worker to outer yard → appears in "محتاج تسجيل"
  - [ ] Return from outer yard → disappears from pending box
  - [ ] Manager card shows only status, no file sections
- [ ] Changelog + user guide updated
