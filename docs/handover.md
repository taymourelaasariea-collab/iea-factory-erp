# Handover

State as of 25 December 2026. (Previous snapshot: 23 Dec; updates below under "Since 23 Dec".)

## Since 23 Dec — what changed in the last 48 hours

Tasks #7 through #12 landed. The pilot is now **end-to-end wired to Supabase**, not just visual prototypes:

### Auth + RLS (task #9)
- New auth stack: `app_sessions` + `app_login` / `app_logout` / `app_current_session` / `app_current_role` / `app_extend` RPCs.
- Guard PIN login flows through `app_login` → token in `x-app-session-token` header → RLS verifies on every write.
- Manager role added: `kind='manager'` in `people` + PIN. Seeded manager: تيمور (`code=MGR-PILOT-01`, PIN `12345`).
- Attendance dashboard now login-gated (was URL-accessible).
- New admin app at `/admin/` with full CRUD on people, buses, events, settings.
- RLS: anon has SELECT-only everywhere; guards can INSERT events + reference books; managers have full CRUD.

### DB-first data (task #12)
- Gate stopped reading hardcoded JS arrays for roster, buses, visitors, vehicles, agency, break reasons, business constants.
- All now loaded on login from Supabase tables.
- 7 new reference tables added: `agency_roles`, `visit_orgs`, `vehicle_kinds`, `material_kinds`, `gates`, `enum_options`, `app_settings`.
- Admin's Settings tab lets the manager CRUD all of them + edit the 15 business constants (fines, grace minutes, shift windows) without redeploying.
- `+ new worker` flow on the gate now persists via `guard_add_worker` SECURITY DEFINER RPC (`is_pending_hr=true`); admin sees these rows marked for HR confirmation.
- `apply_seed.mjs` extended to populate the new tables from JSON files under `supabase/seed-data/`.

### Attendance dashboard upgrades (task #8)
- Full wiring to the views created in `supabase/migrations/20261225120000_attendance_views.sql`.
- Last-known-good cache in localStorage (`att_lkg_v1`) — KPIs stay visible for 24h offline.
- Offline overlay: full-screen red banner + dim that blocks clicks, shared with gate and admin.
- Monthly chart grows one bar per active day (no zero-padding), with % label per bar.
- Person-card drill-in with week grid + month summary.

### What's hardcoded still
The honest residual list:
- `V_HOSTS` (visitor host dropdown) in gate's JS.
- `MISSED_BUS` sentinel string in gate's JS.
- `DEPT_MGR` / `PLACE_SUP` supervisor lookup tables (cosmetic, person-card only).
- `MONTHS` Arabic month-name array (localization, not business data).
- `FN`/`LN`/`ROLES`/`ROLES_W` fallback name/role generators — dead code, safe to delete post-pilot.

### Tasks still open
- #10 Netlify deploy pipeline (blocked on #12 completion — done; now unblocked).
- #11 Post-pilot hardening: audit log for admin writes, rate limiting on PIN, session cleanup cron, substitute-guard auto-emit, role granularity, drop legacy `guard_sessions`.

---

## What exists

| Module | Prototype | State |
| --- | --- | --- |
| Mixer, lines S1, S2 and WF | Phone app and dashboard | Broadest coverage of production entry: batches, hourly rounds, stops and faults, stock count, crew, leave and penalty requests, daily plan. The dashboard is a static mock-up |
| Security gate | Phone app | Staff buses, individual arrivals, agency labour, visitors, trucks, bus departures, undo. **Live-wired to Supabase since task #7; reads roster from DB since task #12.** |
| Attendance dashboard | Logged-in managers | Today, lateness and absence, gate movements, month. **Live-wired to Supabase views; login-gated since task #9.** |
| Admin | Pilot manager (تيمور) | CRUD on people, buses, events, settings. **New in task #9/#12.** |
| Production manager | Phone app | Labour distribution, approvals, plan entry, carton calculator, per-owner stock, maintenance, quality holds, reports. Still prototype (not wired). |

Not built: HR, general manager, warehouse, weigh room, maintenance, quality, packaging, planning, purchasing, sales and finance apps, and the supervisor and engineer screens. The prototypes stand in for those users with demo buttons.

## What is real and what is demo

| Real, from the owner | Demo or estimated |
| --- | --- |
| Recipes for 19 products, raw material codes, moulds, changeover times | Production plan, batch minutes, KPIs, machine readings |
| Stock balances dated 22 December 2026 | Penalty ladder, until the penalties regulation arrives |
| Department heads, engineers, supervisors, mixers | Leave balances, attendance history |
| 69 workers on 4 of the 7 staff buses | Riders of the Baltan, 6th District and 12th District buses |
| Shift times, bus rules, overtime rules, leave regulation | Most alert escalation times (marked «تخمين» in the guide) |

Demo PINs are hard-coded in the prototypes. They are not real credentials and must not be reused.

## How the prototypes work

Each app is plain HTML, CSS and JavaScript on a small local runtime over React 18. There is no build step and nothing is fetched from the internet. See [how the apps are built](apps/README.md).

Things to know:

- **The gate + attendance + admin apps now share one database.** Changes in admin propagate to gate/attendance on their next refresh (gate = manual reload, attendance = 30s poll). Mixer and production-manager remain prototype-only.
- **Master data for the gate is in Supabase.** Admin's Settings tab edits the 7 reference tables + 15 app settings; no redeploy required. Recipes and production master data (`PRODUCTS`, `RCP`) still JS-embedded — covered by `npm run data:embed` for stock/packaging updates.
- **The clocks differ.** The gate starts at 6:38 and has a button to advance 10 minutes, the attendance dashboard is fixed at 10:45 on 16 December, and the other two apps use the real clock with demo fallbacks.
- **Offline entry is only simulated.** The pages work without internet, but nothing is saved or synced. Factory Wi-Fi is weak, so real offline entry with later sync is a core requirement.

Treat the prototypes as the visual and behavioural specification. Reuse the logic where it helps, but plan to rebuild the code: single files of up to 180 KB are not a base for production.

## Decisions still open

1. **Platform (owner's decision, pending).** Two routes have been discussed:
   - *Custom build.* The original mixer plan in [the mixer log](changelogs/mixer.md) used Supabase for data and Netlify for hosting.
   - *Hybrid on Odoo Community.* Odoo as the backbone (inventory with stock owners, bills of materials, purchasing, sales, employees), these screens kept as a custom front end, and custom modules for buses, payroll rules, event routing and approvals. The advice given to the owner was that he can pilot first and migrate later, provided the data is structured for it now. Check the current Community edition's limits before relying on it, especially payroll, accounting and Egyptian e-invoicing.
2. **Missing inputs.** The full list is `data/source/pending-inputs.xlsx`. These block accurate planning now: packaging per product, real batch minutes and the meaning of the recipe "yield", a real weekly plan, and three bus lists.
3. **Penalties regulation.** Not received. Do not finalise penalty logic.
4. **Wafer line.** The measurements a wafer mixer records each round are not defined.

## Suggested order of work

1. Settle the platform with the owner, and get the blocking inputs.
2. Build the foundation: employees, roles, places, PIN plus device login, permissions by role code, event log, alert routing, offline sync.
3. Load `data/master-data.json` and make it the only source for every quantity.
4. Build the gate and mixer first. They are where data enters; the dashboards depend on them.
5. Pilot for a week with real users, then add the production manager app and the attendance dashboard.
6. Continue with warehouse and HR, since most unfinished links in the guide end there.

## Known inconsistencies

- The guide's login section and the user guides say the app greets the user by name. This is out of date: the owner later banned greetings on every screen (principle 10).
- The guide's overtime rule limits money to HR and the general manager. The later rule adds the sales manager and accounts.
- The guide's module table still lists security as "next", although the gate prototype is built.
- The production manager log lists the deputy as undecided. He has since been named: Eng. Ekramy.
- The substitute guard appears as both «رجب خليفة» and «رجب أبو خليفة». Confirm the name with the owner.
- The leave regulation asks for 3 working days' notice for one day of annual leave. The owner later relaxed it to the day before, and the mixer app follows that.
- The leave regulation calls the labour agency «مكتب أسامة»; everything else says «مكتب البراء». It also names the maintenance manager «متولي رجب», elsewhere «متولي أبو رجب». Confirm both.
- The leave regulation allows one mixer absent out of six. The app applies only the 10% rule.
- Stock contains negative physical totals for fructose, lecithin and whey. These are count errors awaiting correction.

## Working agreements with the owner

- Talk to him in Modern Standard Arabic. App text is in Egyptian colloquial Arabic.
- Every app change is also recorded in its module log and its user guide.
- Any new link between departments is added to the links table in the factory guide.
- When a product or recipe number changes, update the source spreadsheet as well as the master data.

## SOPs still need sign-off

The [SOPs](sop/README.md) were compiled from recorded decisions and are drafts. Their gap list includes safety items, such as gas leaks and energy isolation, that only the factory can supply.

## Where the documents came from

The project was designed in Claude in December 2026. The Arabic documents were exported on 23 December 2026 and their links now point inside this repository, so no Claude account is needed to use, run or change anything here. **Treat this repository as the master copy.** If the owner keeps editing his originals, agree with him how changes reach the repository.
