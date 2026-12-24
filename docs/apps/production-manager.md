# Production manager app (`PRD-2-MGR`)

For the production manager and his deputy, who has the same powers. Source: [`apps/production-manager/`](../../apps/production-manager/). User guide: [Arabic](../user-guides/production-manager.md). History: [change log](../changelogs/production-manager.md). Design basis: [operating model](../reference/production-manager-operating-model.md) and the [owner's review notes](../reference/production-manager-review-notes.md).

Demo PINs: 22222 manager, 33333 deputy.

## Screens

| `state.screen` | Purpose | Events sent |
| --- | --- | --- |
| `home` | Urgent items, decisions waiting, lines now, attendance, department tiles | — |
| `team` | Entry to all people screens | — |
| `dist`, `station`, `person` | Headcount per station; add people; set place and task | `EVT-LAB-ASG`, `EVT-LAB-MOV` |
| `sup` | Labour requests from supervisors and the warehouse | `EVT-LAB-MOV`, `EVT-LAB-REQ`, `EVT-LAB-WHS` |
| `lv`, `pn` | Leave: approve, request for self or team, track. Penalty decisions | `EVT-LV-REQ`, `EVT-LV-DEC`, `EVT-PN-DEC`, `EVT-PN-REQ` |
| `att` | Attendance, other managers, coming leave | — |
| `hr` | Ask for labour or a new hire | `EVT-HR-LAB`, `EVT-HR-HIRE` |
| `hrs` | Working days and hours per line, bus exceptions | `EVT-LINE-HRS`, `EVT-BUS-SCH` |
| `brk` | Break times and proposals | `EVT-BRK-SET` |
| `plan` | Tabs `day`, `week`, `calc` (carton calculator) | `EVT-PLN-NEW`, `EVT-STK-REQ` |
| `line` | One line in detail | — |
| `whs` | Tabs for stock, packaging, finished goods, loans, requests, labour | `EVT-STK-LND`, `EVT-STK-REQ` |
| `mnt` | Tabs `open`, `plan`, `parts` | `EVT-MNT-PLN`, `EVT-PUR-REQ` |
| `qc` | Out-of-range readings, holds | `EVT-QC-HOLD` |
| `cln` | Open cleaning issues, factory round, responsibilities | `EVT-CLN-CHK`, `EVT-CLN-NOK` |
| `rep` | Tabs `shift`, `day`, `kpi` | `EVT-SHF-RPT`, `EVT-PRD-DAY` |
| `sec` | Bus arrivals from the gate | — |
| `gm` | Requests to the general manager and replies | `EVT-GM-REQ` |
| `log` | Everything done today | — |

`open(screen)` pushes onto `state.nav`; `back()` pops one step.

## Data and rules in `app.js`

| Name | Content |
| --- | --- |
| `EVT` | Codes and recipients |
| `STATIONS`, `ST_ORDER`, `HALLS`, `TASKS` | Stations with needed and minimum headcount, and tasks by role |
| `BUS_LISTS`, `makePeople()`, `homeOf()` | Real riders placed at a station by the first job in their list entry; demo people for the rest |
| `LEADS`, `MANAGERS`, `ME` | Engineers and supervisors, department heads, the two users |
| `hrN` | Labour requested from HR by type: `PRD` production, `PK` packaging, `CLN` cleaning, `WHS` stores |
| `calView()`, `calText()`, `calName()`, `isFriOff()` | The date picker, used for labour, hiring and maintenance dates (`hrOff`, `hireOff`, `mntAlt`). The same code is in the mixer app; keep both equal |
| `PRODS`, `MOULDS`, `chgOf()` | Products with line, mould, minutes per batch and owner; stop between products |
| `RCP` | Recipe per product. **Edited by hand** |
| `RMN`, `STOCK_ASOF`, `STOCK`, `PKG`, `FGS`, `PKUSE` | Generated from master data |
| `ACT`, `CALC_MIN_DAYS` | Demo "learned" output per product and line, used after 5 days |
| `LINE_DEMO`, `KPI`, `QC_OOR`, `BUS_ARR` | Demo figures |

## Calculations

- **Materials:** `recipeUse(product, batches)`. For wafers it adds the shared batter and the cream in proportion to their yields.
- **Packaging:** `packUse(product, batches)`: batches × cartons per batch × quantity per carton. An unknown quantity stays "unknown"; it is never treated as zero.
- **Shortages** compare need and stock **per owner**. A later day first subtracts what the earlier days will use.
- **Calculator:** cartons ÷ cartons per batch, using actual output after 5 days and otherwise the recipe yield.

## Updating stock and packaging

Edit `data/master-data.json`, then:

```sh
npm run data:embed
npm run data:check
npm test
```

## Demo parts

Line status, KPIs, requests, holds, faults, reports and learned output. Replies from HR, the general manager and other departments are demo buttons. Minutes per batch are estimates.

## To make it real

This app reads from almost every other module, so build it after the gate and mixer. Start with labour distribution and the plan, which work without other departments' screens. Two managers can act at once, so decisions need a check that the request is still open.
