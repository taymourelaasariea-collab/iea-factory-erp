# Faults and maintenance

```mermaid
flowchart TD
  F[Fault recorded: machine, type, line stopped?] --> T{Type}
  T -- mechanical --> M[Mechanics]
  T -- electrical or control --> E[Electricians]
  T -- gas --> G[Maintenance, safety, production, general manager]
  T -- unknown --> U[Maintenance manager decides] --> M & E
  M & E --> W[Repair] --> R[Reporter marks repaired] --> K[Downtime added to line record]
  F -. nobody takes it .-> X[Maintenance manager, production manager, general manager]
```

The mixer, supervisors and engineers can all record a fault. The type is limited to what each machine can have, plus "not sure".

**Planned maintenance:** maintenance proposes a time (`EVT-MNT-PLN`), production accepts or suggests another, and the stop enters the line plan.

**Spare parts:** `EVT-PUR-REQ` is an alert with a status (new, under review, approved, refused). It is not an approval by the production manager, who has no spending authority.

| Step | Status |
| --- | --- |
| Record and close faults | Built in the mixer app |
| See open faults, answer planned maintenance, request parts | Built in the production manager app, with demo data |
| Technician and maintenance manager screens | Not built |

SOPs: [recording](../sop/PRD-04-stops-and-faults.md), [response](../sop/MNT-01-fault-response.md)
