# Attendance dashboard

Two pages: attendance is read-only, leave requests and approvals are interactive. Source: [`apps/attendance/`](../../apps/attendance/). User guide: [Arabic](../user-guides/attendance.md). History: [change log](../changelogs/attendance.md). No PIN.

| Page | For | Shows |
| --- | --- | --- |
| `attendance/` | General manager, HR, sales manager, accounts | Whole factory, with money amounts |
| `attendance/manager/` | Any other department manager (production is the example) | Headcount for every department, names only for their own |

## Structure

The main page keeps `tab` (`today`, `late`, `gate`, `month`), `shift`, `gf` (gate log filter), `bus`, `person` and `hist`. `go()` pushes the current view onto `hist` and `back()` pops it, which gives one-step back everywhere.

| Method | Purpose |
| --- | --- |
| `roster()` | Real rider lists of four buses |
| `findR(name)` | Finds a person's bus, row number and job |
| `busView(bus)` | Rider list of a bus with today's status |
| `cardFor(name)` | Worker card: demo defaults, overridden for selected people |

Most cards, bars and lists on the four tabs are written directly in `index.html`.

## Leave

The main page shows requests waiting for the general manager's final decision. The manager page lets any department manager approve their people's requests and file their own; a demo switch chooses which manager is viewing, including HR. The code is shared with the other apps. See [leave](../processes/leave-and-penalties.md).

## Demo parts

**All attendance figures are demo data**, fixed at 10:45 on 16 December 2026. Only names, jobs, rider lists and department heads are real. The totals do not come from the gate app.

## To make it real

1. Feed it from gate and break events.
2. Enforce the two views on the server. The manager page must never receive other departments' names or any amount.
3. Calculate consecutive lateness, leave balances and overtime from recorded data.
4. Replace the written insight on the month tab with a calculated one.
