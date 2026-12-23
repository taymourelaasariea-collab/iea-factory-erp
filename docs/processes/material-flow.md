# Material flow and stock ownership

```mermaid
flowchart LR
  SUP[Supplier or customer truck] --> GATE[Gate records truck] --> WH[Warehouse]
  WH -- raw materials --> PREP[Preparation room]
  WH -- materials to weigh --> WGT[Weigh room] -- pre-weighed portions --> PREP
  PREP --> MIX[Mixer] --> LINE[Line] --> PACK[Packaging] -- EVT-FG-IN --> WH
  WH -- exit permit --> OUT[Gate checks cartons, truck leaves]
  MIX -. biscuit scrap .-> MIX
```

## Requests

1. The mixer's plan screen compares the plan with the preparation room balance.
2. A shortage is requested with `EVT-STK-REQ`. The warehouse supplies materials; the weigh room prepares portions.
3. If the balance runs low first, `EVT-STK-LOW` goes to the weigh room, warehouse and production managers.
4. The production manager can also request materials for a whole plan.

Status: requests are built in the mixer and production manager apps. Warehouse, weigh room and preparation room screens are not built.

## Ownership

Every movement carries an owner: the factory, Smash, Friday, Exclusive or Hajj Faisal.

```mermaid
sequenceDiagram
  participant P as Production or warehouse
  participant W as Warehouse manager
  participant A as Accounts
  P->>W: Loan: material, from owner, to owner, quantity (EVT-STK-LND)
  P->>A: Same alert
  Note over P,A: Stays open. Reminder after 7 days (estimate)
  P->>W: Marked returned
```

- A loan cannot exceed the lender's balance.
- A negative owner balance is a debt. A negative **physical** total is a counting error.

## Counting

The preparation room is counted three times a day. The count replaces the calculated balance and the difference is reported. The main warehouse balance in `data/master-data.json` is one manual count from 22 December 2026.

SOPs: [supply](../sop/WHS-01-material-supply.md), [finished goods](../sop/WHS-02-finished-goods.md), [customer stock](../sop/WHS-03-customer-owned-stock.md), [counting](../sop/PRD-06-preparation-room-stock.md)
