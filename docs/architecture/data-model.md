# Data model

## Codes

The [factory guide](../reference/factory-apps-guide.md) defines every code. Keep them as stable keys.

| Kind | Pattern | Example |
| --- | --- | --- |
| Role | department-level-job | `PRD-5-MIX` |
| Place | line or line-station | `S1`, `S1-OVN`, `GATE-P` |
| Machine | place-machine-number | `S1-OVN-01` |
| Employee | `E-` + number | `E-0012` |
| Screen, dashboard | `SCR-` or `DSH-` + role | `DSH-PRD-2-MGR` |
| Event | `EVT-` topic-detail | `EVT-FLT-MEC` |
| Request | `REQ-` type-year-serial | `REQ-LV-2026-0001` |
| Raw material | `RM-` group-number | `RM-FLR-01` |
| Packaging | `PM-` type-brand-flavour, with `-L` local or `-E` export where they differ | `PM-BOX-KW-VAN-L` |
| Recipe | `SF-DGH`, `SF-BAT` or `SF-CRM` + brand-flavour | `SF-DGH-RB-BTR` |
| Finished product | `FG-` brand-flavour | `FG-RB-BTR` |
| Mould | `MLD-` name | `MLD-RB-RND` |

Workers from the bus lists have no employee code yet. The prototypes identify them by bus and row number in `data/source/bus-staff-lists.xlsx`.

## `data/master-data.json`

The canonical machine-readable data. `data/source/master-data.xlsx` is the same content for reading.

| Key | Content |
| --- | --- |
| `raw_material_groups`, `raw_materials` | 41 materials with unit and, where known, `pack_unit` and `pack_kg` |
| `recipes` | 20 recipes; `ingredients` lists `rm` and `kg` per batch |
| `products` | 24 products with line, brand, recipes, mould, owner and packaging codes |
| `moulds`, `changeover` | Moulds, and stop times in minutes |
| `owners` | `F` the factory, `SM` Smash, `FR` Friday, `EX` Exclusive, `FS` Hajj Faisal |
| `packaging_materials` | 46 items |
| `stock_snapshot` | Balances per owner on 22 December 2026, plus physical totals |
| `open_questions` | Gaps still waiting for the owner |

Read before using it:

- A batch is based on 150 kg of flour for biscuits and 50 kg for wafer batter. All wafer products share the batter recipe `SF-BAT-WF`.
- `yield` is **assumed** to mean cartons per batch. The owner has not confirmed it.
- Five products have no recipe: the three Kimitzo products, My More and Planet coconut.
- `pack_per_carton` (boxes and film per carton) is supported by the production manager app but not filled in for any product.
- Product owners were inferred from the brand. Confirm them.
- `stock_snapshot` is a manual count, not a live balance.

## Source spreadsheets

In `data/source/`:

| File | Content | Original name |
| --- | --- | --- |
| `recipes-source.xlsx` | Recipes per batch | Recipes Nov 17.xlsx |
| `stock-count-source.xlsx` | Stock count per owner | قائمة الخامات ومواد التعبئة والتغليف والمنتج التام.xlsx |
| `org-chart.xlsx` | Structure, roles, deputies, permissions, names in each app | الهيكل الوظيفي للمصنع.xlsx |
| `bus-staff-lists.xlsx` | Workers and jobs for 4 of the 7 buses | كشوف عمال العربيات.xlsx |
| `pending-inputs.xlsx` | Form for everything still needed; yellow cells are to be filled | بيانات مطلوبة للاستكمال.xlsx |

## Proposed entities

A starting point drawn from what the screens record. Nothing here has been implemented.

| Area | Entities |
| --- | --- |
| People | employee, role, place, assignment (employee + role + place + dates), device, substitution |
| Attendance | shift, bus, bus trip (arrival, departure, proof), attendance record, exit and return, break, agency worker, visitor, truck visit |
| Requests | leave request, leave balance, violation and penalty, labour request, labour move, general manager request; each with an approval history |
| Production | line, plan, plan item, batch, hourly round, stop, fault, scrap weighing, changeover, shift report |
| Materials | material, packaging item, stock owner, stock movement (always with an owner), loan between owners, stock count, recipe, recipe line |
| Quality and cleaning | quality hold, corrective action, cleaning check |
| Platform | event, alert (new, seen, in progress, closed), alert recipient, audit entry |

Four design points matter most:

1. **Events are append-only.** An undo or correction adds a record and keeps the original.
2. **Alerts go to roles, not people.** Resolve the recipients from current assignments when the event happens, then escalate by role.
3. **Recipes need versions.** A past batch must keep the recipe it was made with.
4. **Every weighing keeps its scale photo**, stored with the value, time and person.
