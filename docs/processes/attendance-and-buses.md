# Attendance and buses

```mermaid
flowchart TD
  A[Bus arrives, guard taps arrival] --> B[Riders listed as present]
  B --> C[Guard marks absentees and confirms]
  C --> D[EVT-ATT-ABS to supervisor and HR]
  A --> E{More than 5 min<br>after due time?}
  E -- yes --> F[Bus marked late, HR informed]
  F --> G{Force majeure<br>with proof?}
  G -- yes --> H[Charge on hold: HR and general manager decide]
  G -- no --> I[Charge from shift start, on the driver]
  C --> N[Mixer marks each worker present at the station<br>everyone starts as absent]
  N --> D
  N --> J[Breaks recorded by mixer or supervisor]
  J --> K[Over the limit: EVT-ATT-BRK]
  N --> O[Left without permission: EVT-ATT-NOP<br>whole time out counts as lateness]
  C --> L[Bus departure recorded at shift end]
  L --> M[Hours, lateness, overtime on the dashboard]
```

| Step | Who | Status |
| --- | --- | --- |
| Buses, individuals, agency, undo | Guard | Built |
| Station attendance, one worker at a time | Mixer | Built in the mixer app |
| Breaks, and leaving without permission | Mixer or supervisor | Built in the mixer app |
| Confirm new workers | HR | Not built |
| Decide force majeure cases | HR and general manager | Not built |
| Dashboard | General manager, HR, sales, accounts; other managers see their own staff | Built, with fixed demo figures |
| Line and bus schedule reaching the gate (`EVT-LINE-HRS`, `EVT-BUS-SCH`) | Production manager | Built at the sender only |

## How lateness is calculated

| Case | Who carries it | Counted from | Rate |
| --- | --- | --- | --- |
| Bus arrives late | Driver | Shift start | 1,500 EGP per hour, by the minute |
| Bus departs late | Driver | Scheduled departure | Same as arrival |
| Bus never checks out | Driver | — | Counted as 30 minutes |
| Worker arrives late alone | Worker | Shift start | Minutes off hours worked |
| Worker misses the bus and is absent | Worker | — | Bus daily fare ÷ 14 |
| Agency workers late | Agency | Shift start | 400 EGP ÷ 12 per hour, per worker |

Example: a plain-line bus due at 7:15 arrives at 7:40. It is late, and is charged for the 10 minutes after 7:30, which is 250 EGP.

Factory screens never show these amounts.

SOPs: [buses](../sop/SEC-01-staff-buses.md), [individuals](../sop/SEC-02-individual-movement.md), [daily review](../sop/HR-03-daily-attendance-review.md)
