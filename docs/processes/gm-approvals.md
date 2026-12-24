# General manager approvals

```mermaid
stateDiagram-v2
  [*] --> Waiting: EVT-GM-REQ
  Waiting --> Approved: EVT-GM-DEC
  Waiting --> Refused: EVT-GM-DEC
  Waiting --> Discuss: EVT-GM-DSC
  Discuss --> Waiting: discussion finished
  Approved --> [*]
  Refused --> [*]
```

While a request is in **Discuss**, an orange bar stays on every screen of the requester until they go and mark the discussion finished.

**Needs approval:**

- New hires
- All leave except a worker's paid leave of up to one week, after HR has checked it
- Referral to investigation
- Friday work, or more than 12 hours in a day
- Changing a product recipe
- Stopping a line for more than half a shift
- Disposing of a held batch or selling it as second grade

**Escalates to the general manager on its own:** a long stop, 6 batches behind plan, an unresolved material shortage, an HR request not received the same day. The times are *estimates*.

**Status:** requests and replies are built in the production manager app, where demo buttons play the general manager. Leave is approved on the general manager board of the attendance app. There is no separate general manager app.
