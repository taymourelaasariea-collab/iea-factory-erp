# Events and alerts

An event is recorded once, where it happens. The system then alerts the roles concerned. This page is an English index; the Arabic routing table in the [factory guide](../reference/factory-apps-guide.md) is the authority for recipients and escalation.

> Nothing is sent today. The prototypes only show which code would go out and to whom.

## Life of an alert

New → seen → in progress → closed. The first specialist to open it is shown to the others. An alert that stays too long in one state moves up a level. Every change is logged with its time, which later gives response times.

## Codes

| Code | Meaning | Recorded by | Sent in prototype |
| --- | --- | --- | --- |
| `EVT-ATT-ABS` | Absence or lateness | Gate, mixer | Mixer. The gate describes it in words, without the code |
| `EVT-ATT-BRK` | Break or prayer over the limit | Mixer, supervisor | Mixer |
| `EVT-ATT-NOP` | Worker left the station without permission (sent again on return with the time out), or anyone below department manager (workers included) left the factory early without an approved exit permit | Mixer, any hall supervisor, gate | Mixer, gate |
| `EVT-ATT-XRQ` | Early-exit permit requested; direct boss is informed, department manager decides | Mixer, supervisor, engineer; for a worker, their supervisor or engineer | Mixer, production manager |
| `EVT-ATT-XOK` | Exit permit approved; shown at the gate as a visa, copied to HR | Department manager | Production manager, manager board |
| `EVT-ATT-XNO` | Exit permit refused, with the reason | Department manager | Production manager, manager board |
| `EVT-ATT-XOUT` | Gate confirmed an exit with an approved permit | Gate | Gate |
| `EVT-SEC-SUB` | Substitute guard logged in | Gate | Gate |
| `EVT-BUS-SCH` | Bus day off or special hours | Production manager | Production manager |
| `EVT-LINE-HRS` | Working days and hours of lines | Production manager | Production manager |
| `EVT-PLN-NEW` | New or changed plan | Production or planning manager | Production manager |
| `EVT-PLN-ACK` | Mixer confirmed the plan | Mixer | Mixer |
| `EVT-PLN-LAG` | Line is 3 or more batches behind | Automatic | Mixer |
| `EVT-LINE-STOP` | Line stopped | Mixer | Mixer |
| `EVT-FLT-MEC`, `-ELC`, `-CTL`, `-GAS`, `-UNK` | Fault: mechanical, electrical, control, gas, unknown | Mixer, supervisor, engineer | Mixer |
| `EVT-MNT-PLN` | Planned maintenance stop | Maintenance | Production manager (reply) |
| `EVT-PUR-REQ` | Material or spare part needed | Production, maintenance, warehouse | Production manager |
| `EVT-QC-OOR` | Reading outside limits | Automatic, from the round | Mixer |
| `EVT-QC-HOLD` | Batch held or line stopped for quality | Quality | Production manager (reply) |
| `EVT-CLN-CHK`, `EVT-CLN-NOK` | Cleaning checked; cleaning needed | Mixer and above | Mixer, production manager |
| `EVT-STK-LOW` | Low stock in the preparation room | Automatic, mixer | Mixer |
| `EVT-STK-REQ` | Materials requested | Mixer, production manager | Both |
| `EVT-STK-LND` | Material lent between owners | Production, warehouse | Production manager |
| `EVT-FG-IN` | Finished goods handed to warehouse | Packaging, shift head | Not built |
| `EVT-LAB-REQ` | Workers requested | Supervisor, engineer, mixer | Mixer |
| `EVT-LAB-ASG`, `EVT-LAB-MOV` | Person assigned; person moved | Production manager | Production manager; mixer confirms moves |
| `EVT-LAB-WHS` | Labour shared with the warehouse | Warehouse, production | Production manager |
| `EVT-BRK-SET` | Break times set | Production manager | Production manager |
| `EVT-HR-LAB`, `EVT-HR-HIRE` | Labour request; new hire | Production manager | Production manager |
| `EVT-HR-ACK` | HR received the request | HR | Demo button |
| `EVT-LV-REQ` | Leave request, sent to each approver in turn | Anyone for themselves; supervisor, engineer or manager for their people | Mixer, production manager, gate, attendance |
| `EVT-LV-DEC` | Leave decision | Department manager for workers' paid leave up to a week; general manager for the rest; any approver who refuses | Mixer, production manager, attendance |
| `EVT-PN-REQ`, `EVT-PN-DEC`, `EVT-PN-RED` | Violation; decision; reduction request | Mixer; production manager; mixer | Mixer; production manager; mixer |
| `EVT-GM-REQ` | Needs general manager approval | Any manager | Production manager |
| `EVT-GM-DEC`, `EVT-GM-DSC` | Decision; wants to discuss | General manager | Demo buttons |
| `EVT-SHF-RPT` | Shift report | Supervisor, engineer | Production manager closes demo reports |
| `EVT-PRD-DAY` | Daily production summary | Automatic, with the manager's note | Production manager |

## Adding a code

1. Name it `EVT-TOPIC-DETAIL`.
2. Decide who records it, who receives it, its priority and its escalation.
3. Add it to the routing and links tables in the factory guide, to this page, and to the `EVT` list in each app that sends it.
