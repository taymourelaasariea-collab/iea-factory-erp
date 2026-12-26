# Security gate app (`SEC-5-GRD`)

One guard covers the staff gate and both truck gates. Source: [`apps/gate/`](../../apps/gate/). User guide: [Arabic](../user-guides/gate.md). History: [change log](../changelogs/gate.md).

Demo PINs: 45678 for the guard, 56789 for his substitute. Add `?nightShift=true` to the address to try the night option.

## Screens

| `state.screen` | Purpose |
| --- | --- |
| `login`, `register` | PIN and phone binding |
| `home` | Counts inside, expected visit, tiles, and the «محتاج تسجيل» notes box (`noteGroups`: out with permission, in the yard, approved exit visas, visitors inside, each with a one-tap action) and a name search (`state.q`, `qRows`, Arabic letters normalised by `normA`). There is no «موظف لوحده» tile any more: a person's card opens from their bus page, the agency page, or the notes box |
| `bus` | Bus list, arrival, absentees, force majeure with proof, departure, overtime |
| `worker` | One person: arrival alone, permission out and back, outer yard and back, leaving, shift change, file. `wFrom` is `bus`, `agency` or empty and decides where back goes |
| `newW` | Register a new worker or employee |
| `agency` | El Baraa agency: required, arrived, lateness |
| `visitor`, `vehicle` | Entry and exit, with companies and vehicles remembered |
| `late` | Late buses, absentees, late individuals |
| `inside` | Everyone on site, for emergencies |
| `leave` | The guard's own leave request and its status |
| `log` | Shift log with undo |

## Data and rules in `app.js`

| Name | Content |
| --- | --- |
| `BASE`, `SHIFT_LEN`, `shiftStart()`, `busDue()`, `busEnd()` | Shift starts (7:00 and 7:30), length, bus due and departure times |
| `BUS_EARLY`, `GRACE` | 15 minutes before the shift, 5 minutes' tolerance |
| `DEP_NOCHK`, `DEP_CUT`, `depInfo()` | Late or missing departure: 30 minutes counted, decided after 60 |
| `BUS_FINE_HOUR`, `busFine()`, `AG_WAGE`, `agFine()` | Charge formulas. Results are **not shown** on this app |
| `BUSES`, `WORKERS`, `ROLES`, `MGR` | Riders. Four buses are real; three are generated |
| `GUARDS`, `SEC_HEAD` | Guard and substitute |
| `V_BOOK`, `VH_BOOK` | Remembered visitors and vehicles (demo) |
| `AG_ROLES`, `agReq`, `NEW_JOBS` | Agency job types (production, cleaning, stores), how many were requested of each today, and the jobs offered for a new worker |
| `DEPT_MGR`, `PLACE_SUP`, `supOf()` | Who is told about a person |
| `wFile()` | Builds the worker file shown on the card (demo history) |

`state.P` holds the status of each person (`out`, `in`, `tout` for out with permission, and so on; `yard` holds the time a person who is `in` went to the outer yard, and `yards` the finished yard trips) and `state.B` the status of each bus. Both are indexed like `WORKERS` and `BUSES`.

## Undo

Each `commit()` stores the state before and after. For 3 minutes any entry can be cancelled, not only the last. `revert3()` compares before, after and current: it restores only what that entry changed, and refuses if a later entry touched the same thing. The entry stays in the log, struck through.

## Simulated clock

`SIM` starts at 6:38 every time the page loads. The button on the home screen moves it forward 10 minutes. Use real time in production.

## Demo parts

Riders of three buses, worker history, known visitors and vehicles, and `prevLates()`, which invents past lateness. Photos are only marked as taken.

## To make it real

1. Use server time and sign each event with the guard's account.
2. Take and store photos; they are the evidence for charges. Decide how long to keep them.
3. Send attendance to the mixer, HR and dashboard.
4. Receive line and bus schedules from the production manager, and approved early-exit permits (`EVT-ATT-XOK`) from the department managers. The demo permits live in `state.permits`, keyed by worker; the gate sets `outAt` when it confirms the exit.
5. Compute money on the server only.
