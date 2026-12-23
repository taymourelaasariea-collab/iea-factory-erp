# Planning and production

```mermaid
flowchart TD
  M[Monthly plan<br>planning + production managers] --> W[Weekly plan, every Thursday<br>production manager]
  W --> D[Daily plan per line]
  D --> C{Fits line hours<br>and owner's stock?}
  C -- no --> R[Reduce batches, request materials<br>or ask the general manager for extra hours]
  R --> D
  C -- yes --> P[Send: EVT-PLN-NEW]
  P --> A[Mixer confirms: EVT-PLN-ACK]
  A --> B[Batches and hourly rounds]
  B --> L{3 batches behind?}
  L -- yes --> G[EVT-PLN-LAG]
  L -- no --> B
  B --> F[Finished goods to warehouse: EVT-FG-IN]
  F --> S[Shift reports: EVT-SHF-RPT]
  S --> Y[Daily summary to general manager: EVT-PRD-DAY]
```

| Step | Who | Status |
| --- | --- | --- |
| Monthly plan | Planning manager with production manager | Not built |
| Weekly and daily plan, carton calculator | Production manager or deputy | Built |
| Read and confirm the plan | Mixer | Built |
| Batches, rounds, stops | Mixer | Built |
| Lag alert | Automatic, from recorded batches | Built in the mixer app |
| Finished goods handover | Packaging supervisor to warehouse | Not built |
| Write a shift report | Supervisor, engineer | Not built |
| Close reports and send the summary | Production manager or deputy | Built, with demo reports |

## Rules that shape the plan

- Materials come from the recipe of each product, multiplied by batches, checked against the stock of **that product's owner**.
- Stops between products follow the moulds: 15 minutes for the same mould, 25 for a different one, 15 on the wafer line.
- Friday or more than 12 hours needs the general manager.
- Sales does not change the plan directly. Every change goes through planning.
- After 5 working days of a product on a line, actual cartons per batch replace the recipe figure.

SOPs: [plan](../sop/PRD-09-production-plan.md), [shift start](../sop/PRD-01-mixer-shift-start.md), [batch](../sop/PRD-02-batch.md), [shift end](../sop/PRD-07-shift-end.md)
