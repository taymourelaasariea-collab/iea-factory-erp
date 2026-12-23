# Quality and cleaning

## Readings outside the limits

1. The mixer records the hourly round.
2. Any zone beyond ±10°, speed beyond ±3, or average weight outside target − 0.1 g to target raises `EVT-QC-OOR` to the line engineer, quality and the supervisor.
3. Two rounds in a row raise it to the production manager.

The reference values are meant to be the long-term average of recorded rounds per product. The prototypes contain starting values.

## Hold

```mermaid
flowchart LR
  Q[Quality places hold<br>EVT-QC-HOLD] --> P[Production manager writes corrective action]
  P --> D{Quality decision}
  D -- release --> S[Stock available]
  D -- reject --> G[General manager approves disposal or second grade]
```

Production must write the corrective action before it can reply. The warehouse must not issue a held batch.

## Cleaning

Everyone answers for the area at their level: worker, mixer, supervisor, engineer, deputy, production manager. General building cleaning belongs to quality.

- `EVT-CLN-CHK` records a check and alerts nobody.
- `EVT-CLN-NOK` goes to the area's supervisor and line engineer, and rises one level for each hour it stays open (*estimate*).

| Step | Status |
| --- | --- |
| Round, out-of-range alert, cleaning item | Built in the mixer app |
| Hold reply, factory cleaning round | Built in the production manager app, with demo holds |
| Quality screens | Not built |

SOPs: [quality](../sop/QCA-01-out-of-range-and-hold.md), [round](../sop/PRD-03-hourly-round.md), [cleaning](../sop/PRD-10-cleaning.md)
