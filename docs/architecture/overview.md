# Architecture

## Today: static prototypes

```mermaid
flowchart LR
  subgraph Browser
    H[index.html<br>template] --> R[shared/runtime.js]
    J[app.js<br>data, state, logic] --> R
    R --> X[React 18, local copy] --> UI[Screen]
  end
  MD[data/master-data.json] -- scripts/embed_master_data.py --> PM[production-manager/app.js]
```

- Plain HTML, CSS and JavaScript. There is no build step, framework setup or backend.
- React and the font are stored in `apps/shared/`, so nothing is fetched from the internet.
- Each app is independent and holds its own copy of people, products and demo events.
- State is lost on reload. No request leaves the browser.

See [how the apps are built](../apps/README.md).

## Target: one system

This is a proposal. The platform has not been chosen; see [open decisions](../handover.md#decisions-still-open).

```mermaid
flowchart TD
  A[Gate] & B[Mixer] & C[Production manager] & D[Dashboards] & E[Future apps] --> Q[Offline queue on the phone]
  Q --> API[API: identity, permissions by role code]
  API --> EV[(Append-only event log)]
  EV --> RT[Alert routing and escalation]
  EV --> ST[(Current state: attendance, stock, plan)]
  RT --> N[Push notifications]
  API --> MD[(Master data: employees, products, recipes)]
```

What the design demands of any platform:

| Requirement | Reason |
| --- | --- |
| Works offline, then syncs | Factory Wi-Fi is weak |
| Server time as well as phone time on each event | Lateness and charges depend on it |
| Alerts addressed to a role, resolved to people when sent | Substitutes and transfers are frequent |
| Permissions from role code and place | One rule set for every app |
| Money fields filtered on the server | Hiding them on screen is not enough |
| Owner on every stock movement | Customers' materials are kept separately |
| Recipe versions | A past batch must keep its recipe |

Further reading: [data model](data-model.md), [events and alerts](events-and-alerts.md).
