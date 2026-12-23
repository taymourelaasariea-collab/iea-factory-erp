# Leave and penalties

## Leave

```mermaid
flowchart LR
  R[Request recorded by supervisor or mixer<br>EVT-LV-REQ] --> S[Direct supervisor]
  S --> M[Department manager]
  M -- casual, annual up to 3 days, bereavement --> H1[HR records]
  M -- sick up to 3 days --> H2[HR approves after medical report]
  M -- longer or other types --> H3[HR checks balance] --> G[General manager]
```

The app rejects a request before it is sent if notice is too short, the balance is not enough, it starts on a Friday, or more than 10% of the station would be away. Decisions return as `EVT-LV-DEC`.

| Step | Status |
| --- | --- |
| Request | Built in the mixer app |
| Production manager decision | Built |
| HR and general manager steps | Not built |

The [leave regulation](../policies/leave-regulation.md) is the source. Two differences are known: one-day annual leave now needs only the day before, and the "one mixer absent out of six" limit is not enforced separately from the 10% rule.

## Penalties

```mermaid
flowchart LR
  V[Violation recorded<br>EVT-PN-REQ] --> H[Worker heard] --> D[Production manager decides<br>EVT-PN-DEC]
  D -- approved --> HR[HR carries out]
  D -- investigation --> GM[General manager]
  HR --> T[14 days without repeat] --> X[Reduction request<br>EVT-PN-RED] --> D
```

**Blocked:** the penalties regulation has not been received. The ladder in the apps (verbal notice, written warning, quarter day, half day, one day, investigation) is a placeholder. The step where the worker is heard is described in the guides and has no screen.

SOPs: [leave](../sop/HR-01-leave.md), [violations](../sop/HR-02-violations.md)
