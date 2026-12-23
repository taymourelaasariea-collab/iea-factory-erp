# Handover

State as of 23 December 2026.

## What exists

| Module | Prototype | State |
| --- | --- | --- |
| Mixer, lines S1, S2 and WF | Phone app and dashboard | Broadest coverage of production entry: batches, hourly rounds, stops and faults, stock count, crew, leave and penalty requests, daily plan. The dashboard is a static mock-up |
| Security gate | Phone app | Staff buses, individual arrivals, agency labour, visitors, trucks, bus departures, undo |
| Attendance dashboard | GM/HR view and manager view | Today, lateness and absence, gate movements, month |
| Production manager | Phone app | Labour distribution, approvals, plan entry, carton calculator, per-owner stock, maintenance, quality holds, reports |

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

- **The apps do not talk to each other.** Each holds its own copy of people, products and demo events. In the real system these must come from one database.
- **Master data is embedded in the apps.** `npm run data:embed` refreshes the production manager's stock and packaging. Recipes (`PRODUCTS` in the mixer, `RCP` in the production manager app) are edited by hand.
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
