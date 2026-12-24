# Leave and penalties

## Leave

Owner's decision, 24 December 2026. The path depends mainly on **who** is taking the leave.

```mermaid
flowchart LR
  R[Request EVT-LV-REQ<br>self, or filed by the supervisor or engineer] --> S[Direct manager]
  S --> M[Department manager]
  M -- worker, paid, up to 7 days --> H1[Final. HR records]
  M -- everyone else --> H2[HR checks balance and documents] --> G[General manager: final]
```

- Workers have no app, so their supervisor or engineer files for them. Mixers, supervisors, engineers, managers and the gate guard file for themselves in their own app. An engineer can also file for a supervisor.
- Nobody approves their own request or one they filed.
- A worker's leave also goes to the general manager when it is unpaid or longer than one week (counted as more than 7 leave days). A mixer's leave always does.
- Supervisors, engineers and office staff name a substitute. Substitutes for department managers are not defined yet.

The app rejects a request before it is sent if it exceeds the annual balance, notice is too short, service is under six months, it starts on a rest day, more than 10% of the station would be away, or another mixer is already away that day. The rules are checked again at each approval. Every step raises `EVT-LV-REQ` to the next approver; the final decision returns as `EVT-LV-DEC`.

| Step | Where |
| --- | --- |
| Request, supervisor and engineer approval | Mixer app, crew tile, «إجازة» tab. «لنفسي» is the first choice |
| Production manager decision, own and team requests | Production manager app, «فريقي» then «الإجازات» |
| Gate guard's own request | Gate app, button on the home screen (it has no leave section) |
| Other department managers and HR | Attendance app, manager board |
| General manager's final decision | Attendance app, general manager board |

All of this is built as prototypes. Each app holds its own demo data, so a request does not yet travel between apps. Balances and service dates are invented until HR supplies them. The shared code (`LV_STAFF`, `lvErrs`, `lvWhyGM`, `lvSteps`, `lvForm`, `lvCard`) is copied into each app; change it in all of them together.

The [leave regulation](../policies/leave-regulation.md) is the source.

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
