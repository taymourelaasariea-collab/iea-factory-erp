# Mixer app (`PRD-5-MIX`)

For the mixers on lines S1, S2 and WF, and their supervisor. It was the first app and sets the layout for the others. Source: [`apps/mixer/`](../../apps/mixer/). User guide: [Arabic](../user-guides/mixer.md). History: [change log](../changelogs/mixer.md).

Demo PINs: 12345 opens on this device. The other PINs in `USERS` show the "registered on another phone" and first-login cases.

## Screens

| `state.screen` | Purpose | Events |
| --- | --- | --- |
| `login`, `register` | PIN, then bind the phone on first use | — |
| `line` | Choose S1, S2 or WF | — |
| `home` | Tiles, line status, net running time, stops, log, preparation room balance | — |
| `plan` | Today's plan (`planTab: 'day'`) and the week; confirm; request materials | `EVT-PLN-ACK`, `EVT-STK-REQ`, `EVT-PLN-LAG` |
| `batch` | Weigh the batch materials, record the batch and its scrap | `EVT-STK-LOW` |
| `change` | Change product, and what happened to old portions | — |
| `round` | Oven zones, speed, weight, cleaning, sweepings | `EVT-QC-OOR`, `EVT-CLN-CHK`, `EVT-CLN-NOK` |
| `count`, `stock` | Count three times a day; adjust a balance | `EVT-STK-LOW` |
| `stop`, `fix` | Record a stop or fault; mark it repaired or restarted | `EVT-LINE-STOP`, `EVT-FLT-*` |
| `crew` | Attendance, leave, penalties, labour requests | `EVT-ATT-*`, `EVT-LV-REQ`, `EVT-PN-*`, `EVT-LAB-*` |
| `log` | Everything recorded in the shift | — |

## Data and rules in `app.js`

| Name | Content |
| --- | --- |
| `PRODUCTS` | Per product: code, target weight and tolerance, rows, reference zones and speed, materials the mixer weighs. **Typed in by hand**, unlike the production manager's stock constants |
| `LINES`, `BIS_PRODUCTS`, `WF_PRODUCTS` | Lines, start times and allowed products |
| `MATS` | Units and steps for each material |
| `MOULDS`, `MOULD_OF`, `CHG`, `autoChg()` | Stop type and length between two products |
| `PLAN`, `WEEK`, `planSegs()`, `expAt()` | Demo plan, its timeline, and batches expected by a given minute |
| `LAG_N` | Batches behind before the lag alert (3) |
| `MACHS`, `machKinds()`, `FK`, `EVT` | Machines, possible fault types, event codes and recipients |
| `CREW`, `BUS_POOL`, `OUT_KINDS`, `NOPERM`, `BREAK_MAX` | Crew, riders who can be added, break types and limits, and the "without permission" exit |
| `LV_STAFF`, `lvErrs()`, `lvSteps()`, `lvForm()`, `lvCard()` | Leave: people and their managers, regulation checks, approval path, form and card. Shared with the other three apps; change all copies together. See [leave](../processes/leave-and-penalties.md) |
| `calView()`, `calText()`, `calName()`, `isFriOff()` | The date picker. Dates are day offsets from today. The same code is in the production manager app; keep both equal |
| `PN_TYPES`, `PN_LADDER` | Violations and the placeholder penalty ladder |
| `DAY_MIN`, `SHIFT_MIN`, `OT_RATE` | 480, 720 and 1.35 |

## Behaviour to know

- **Crew attendance starts as absent.** `state.att` holds `غايب` for everyone except people on approved leave (`null`), and the mixer marks each person present. Someone added from a bus or the labour pool enters as present. Once present, a worker cannot go back to absent: the chip is grey and only shows a message. A mistaken tap is reversed with the undo that appears right after it. The gate app works the other way: bus riders start as present.
- **Scale photos.** Every weighing needs one before it can be saved. `state.shots` holds them by key: `b:` batch, `r:` round, `a:` balance change, `c:` count. `shotOf()` builds the button and `dropShots()` clears a group after saving. `PACK_KG` marks full packs, which are counted instead of weighed. The prototype only marks the photo as taken; it does not open the camera.
- **Leaving without permission** (`NOPERM`) counts entirely as lateness, unlike the other exits, which count only the time over the limit. It sends `EVT-ATT-NOP` on leaving and on return.
- The PIN pad logs in on the fifth digit, with no enter button. The gate and production manager apps do the same.
- `checkAlerts()` runs every 10 seconds. It decides when a round or count is due and plays the sounds.
- `isWeighHour()` and `isLastHour()` decide when sweepings and leftover dough are asked for.
- `renderVals()` holds nearly all validation, next to the values it affects.
- Undo restores the last snapshot from `snap()`.
- Offline is simulated: the log marks entries unsent and flips them when the browser reports a connection.

## Dashboard

`apps/mixer/dashboard/` is a **static** mock-up for a wide screen. Its class returns nothing and every figure is written in the template. Rebuild it from real events.

## Demo parts

Plan, batch times, stock balances in the preparation room, past penalties and leave are invented. The reference zones and speeds are starting values. The wafer measurements for each round are not defined.

## To make it real

1. Load products, people and plan from the database.
2. Replace `commit()` with an event written to an offline queue.
3. Move the stock, lag and range checks to the server and keep a copy on the phone for immediate feedback.
4. Open the camera, and store oven, moulding and scale photos.
