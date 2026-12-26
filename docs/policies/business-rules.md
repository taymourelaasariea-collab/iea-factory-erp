# Business rules

Confirmed by the owner in December 2026 unless marked **estimate**. The [factory guide](../reference/factory-apps-guide.md) and [leave regulation](leave-regulation.md) hold the full Arabic text.

## Shifts and rest days

- Wafer line 7:00 to 7:00, plain biscuit lines 7:30 to 7:30. Each shift is 12 hours. Only the day shift runs now; keep night as an option.
- Friday is the rest day. Running a line on Friday, or beyond 12 hours, needs the general manager's approval.
- Production and quality managers work 6 days. Other managers work 5, with Friday and Saturday off.

## Pay and hours

- A working day is 8 hours. Each hour after that counts as 1.35 hours.
- Basic salary is 70% of total salary, paid over 30 days.
- Hourly rate = total salary × 0.70 ÷ 30 ÷ 8. Overtime hour = hourly rate × 1.35.
- A 12-hour shift is therefore 8 basic hours plus 4 overtime hours.
- Managers (all `-2-MGR` roles) have fixed salaries, with no overtime.
- Allowed breaks are paid: 60 minutes a day split freely, two 10-minute prayer breaks, 10 minutes per toilet exit, and up to three 5-minute cigarette breaks. Anything beyond counts as lateness.

## Staff buses

Seven buses. Ibrahim (Baltan) and El Roby serve the wafer shift and are due at 6:45. The other five are due at 7:15.

- A bus is marked late more than 5 minutes after its due time.
- The lateness charge goes to the driver, not the riders: 1,500 EGP per hour, charged per minute and counted **from the start of the shift**, not from the due time.
- Force majeure (accident, fog and similar) is not charged, but needs a photo or a witness from the bus.
- A bus must also check out at the end of the shift. Late departure is charged like late arrival. No check-out counts as 30 minutes late. **Estimate:** 5 minutes' grace, and "no check-out" decided 60 minutes after the shift ends.
- A rider who misses the bus and is absent pays for the seat: the bus's daily fare ÷ 14. Fares are not known yet.
- A rider who misses the bus but arrives another way does not pay for the seat, but the lateness is deducted.

## Lateness and agency labour

- At a workstation everyone starts as **absent**, and the person in charge marks each worker present one by one (owner, 23 December 2026). At the gate, riders of a bus that has arrived start as present.
- Once marked present, a worker cannot be changed back to absent. Someone who walks off is recorded as out **without permission**, and the whole time out counts as lateness. The supervisor, production manager and HR are alerted. This applies to every hall (owner, 24 December 2026).
- Workers have no grace period. Late minutes are deducted from hours worked.
- Three **consecutive** late days trigger a penalty under the penalties regulation, which has not been received.
- **Stores is always one of the job types** (owner, 24 December 2026). Wherever a worker's job or a labour request is chosen, including agency workers, offer production, cleaning and stores.
- El Baraa agency supplies 10 to 15 temporary workers a day, about 5 of them cleaners. The people change often and each must be registered.
- When agency workers are late, the agency is charged 400 EGP ÷ 12 hours × hours late × number of workers late.

## Who may see what

- Money amounts, rates and deduction formulas are visible only to the general manager, HR, the sales manager (the owner's partner) and accounts. Factory screens show times, counts, reasons and proof only.
- The general manager and HR see all attendance. Other managers see headcounts for the whole factory, and names only for their own department.
- Permissions follow the role code and place, not the person. A supervisor or engineer can record anything the people below them can, within their own area.
- A substitute always logs in with their own PIN.
- The person who files a request never approves it.
- **Leave** (owner, 24 December 2026): everyone with an app requests their own leave in it; workers' leave is filed by their supervisor or engineer. Requests climb from the direct manager. The department manager is final for a worker's paid leave of up to one week. The general manager is final for everything else: unpaid or longer leave for workers, and all leave for mixers, supervisors, engineers, office staff and managers. No request may exceed the annual balance. See [leave](../processes/leave-and-penalties.md).
- Early exit: mixers, supervisors and engineers must request a permit in their app before leaving ahead of the end of the shift. The department manager's approval is final and shows at the gate. Without it the gate records an exit without the boss's permission. Department managers are exempt. Since 26 December 2026 (owner) workers need one too: their supervisor or engineer files it and the department manager approves it (approver is our reading, not yet confirmed). The guard no longer decides on a production worker's word. Workers of stores, maintenance and quality have no request screen yet, so for now the guard asks them and records permit or no permit (owner, 26 December 2026). Supervisors file from the mixer app; engineers will all get their own app and use the mixer app only until it exists.
- Department heads and managers (the «إدارة ومهندسين» group except engineers, plus HR): the gate records only their arrival and departure. It offers them no temporary exit, no early-leave choices, and does not show their file (owner, 25 December 2026).

## Production

- Every material or quantity calculation, anywhere, comes from the master recipes. Never hard-code quantities or averages.
- Theoretical figures such as cartons per batch are replaced by the actual average after 5 working days of data for that product on that line.
- Changing product: washing takes 15 minutes and a mould change 25, done in parallel, so the stop is 25 minutes, or 15 if the mould stays the same. End-of-day cleaning takes 15 minutes.
- The target piece weight is a maximum; up to 0.1 g below is accepted. Saib products have no weight check.
- Oven zone and speed references are the long-term average of recorded values per product, with limits of ±10° and ±3.
- Dough scrap is weighed only in the last round of the day, and becomes the next day's opening balance. Floor sweepings are weighed every 4 hours.
- **Every weighing needs a photo of the scale reading** (owner, 24 December 2026), in every module: scrap, sweepings and waste, materials, packaging film, cartons and anything else. The weight cannot be saved without it. A zero weight needs no photo. Full sealed packs are counted, not weighed (our reading, not yet confirmed).
- The mixer sees only materials he weighs himself from the preparation room, not the full recipe. Missing materials are requested from the warehouse.
- Material flow: warehouse → preparation room → mixer. Pre-weighed portions: warehouse → weigh room → preparation room → mixer.
- The production manager sets the required and minimum headcount per station. No move or break may take a station below its minimum.
- The production manager has no spending authority. A spare part or material need is sent as an alert (`EVT-PUR-REQ`).
- New hires need the general manager's approval before HR receives the request.
- Substitution chain in production: Ahmed Qotb → Ekramy → Ahmed Khaled → Nabil. Ekramy has the same powers even when Ahmed Qotb is present.

## Customer-owned stock

The factory also manufactures for customers who supply their own materials: Smash, Friday (Planet), Exclusive (Kimitzo) and Hajj Faisal (Ghazl). Stock is kept **per owner and per material**. When one owner's material is used for another, the loan stays open (`EVT-STK-LND`) until it is returned or settled. A negative owner balance means that owner owes material.

## Screen rules

- Right-to-left, phone first at 390 × 844, large touch targets, text centred.
- A fixed back button on every screen, one step at a time. After saving, stay on the same screen.
- No greetings on any screen.
- Never put an inner scroll area inside a fixed-height layout: it renders blank on iPhones until touched. Let the page scroll and use `position: sticky`.
- A request that breaks its regulation cannot be sent: the button is grey and the reason is shown in red.
- **Every date is picked the same way** (owner, 24 December 2026): two buttons, today and tomorrow, with an always-visible calendar under them that scrolls up and down. No other preset dates. Fridays, past days and days the regulation forbids are grey, and tapping one shows why. Our reading, not yet confirmed: Friday stays selectable for daily labour (a Friday run approved by the general manager) and for maintenance. The calendar is a short scroll box inside a page that itself scrolls, so the rule above on inner scroll areas still holds.
- At the gate, any action can be cancelled within 3 minutes. The cancellation is logged and the original stays visible.
- Use Western digits (1 2 3), and convert Arabic-Indic digits on input.
