# Labour allocation

```mermaid
sequenceDiagram
  participant S as Supervisor or mixer
  participant P as Production manager or deputy
  participant A as Releasing supervisor
  participant H as HR
  S->>P: EVT-LAB-REQ: number, reason, duration
  P->>P: Choose people by name from the pool, then surplus stations
  P->>A: EVT-LAB-MOV
  A->>S: Handed over / received
  P->>H: Hours now count at the new station
```

- **Stations** have a required and a minimum headcount, set by the production manager. No move or break may go below the minimum.
- **The pool** holds people with no station today: surplus, line closed, agency, or lent by the warehouse.
- **Warehouse exchange** (`EVT-LAB-WHS`) works both ways: extra hands on delivery days, spare workers on quiet days.
- **More people from HR:** daily or weekly labour goes straight to HR (`EVT-HR-LAB`). A new hire goes to the general manager first and reaches HR only after approval (`EVT-HR-HIRE`).
- **Breaks** are flexible by default. The production manager can fix a time, or approve a supervisor's proposal (`EVT-BRK-SET`).

| Step | Status |
| --- | --- |
| Distribution, requests, pool, breaks | Built in the production manager app |
| Request from the mixer, handed over and received | Built in the mixer app |
| Supervisor, engineer, warehouse and HR screens | Not built (demo entries) |

If the production manager is away: Ekramy, then Ahmed Khaled, then Nabil.

SOP: [labour distribution](../sop/PRD-08-labour-distribution.md)
