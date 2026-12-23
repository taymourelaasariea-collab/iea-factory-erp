# Standard operating procedures (SOPs)

Written in Arabic for factory staff, grouped by the department that owns the work. File names carry the code.

> **Status: draft for approval.** They were compiled from the owner's recorded decisions, the [factory guide](../reference/factory-apps-guide.md), the user guides and the [leave regulation](../policies/leave-regulation.md). No department head has signed them yet. Nothing was invented to fill gaps: a missing piece is marked «نقص يحتاج».

| Code | Procedure | Owner | App support |
| --- | --- | --- | --- |
| [SEC-01](SEC-01-staff-buses.md) | استقبال عربيات الموظفين وانصرافها | Security | Gate app |
| [SEC-02](SEC-02-individual-movement.md) | دخول الأفراد وخروجهم وعمالة مكتب البراء | Security | Gate app |
| [SEC-03](SEC-03-visitors-and-trucks.md) | الزوار وعربيات النقل | Security | Gate app |
| [SEC-04](SEC-04-substitute-and-emergency.md) | بديل فرد الأمن، والعدّ في الطوارئ | Security | Gate app |
| [PRD-01](PRD-01-mixer-shift-start.md) | بداية وردية العجان | Production | Mixer app |
| [PRD-02](PRD-02-batch.md) | تسجيل العجنة | Production | Mixer app |
| [PRD-03](PRD-03-hourly-round.md) | جولة الساعة | Production | Mixer app |
| [PRD-04](PRD-04-stops-and-faults.md) | توقف الخط والأعطال | Production | Mixer app |
| [PRD-05](PRD-05-product-changeover.md) | تغيير المنتج والإسطمبة | Production | Mixer app |
| [PRD-06](PRD-06-preparation-room-stock.md) | رصيد غرفة التحضير وجردها | Production | Mixer app |
| [PRD-07](PRD-07-shift-end.md) | نهاية الوردية والتقارير | Production | Partly |
| [PRD-08](PRD-08-labour-distribution.md) | توزيع العمالة ودعمها | Production | Production manager app |
| [PRD-09](PRD-09-production-plan.md) | إعداد خطة الإنتاج ونشرها | Production | Production manager app |
| [PRD-10](PRD-10-cleaning.md) | متابعة نظافة أماكن العمل | Production | Mixer and production manager apps |
| [HR-01](HR-01-leave.md) | طلب الإجازة واعتمادها | HR | Partly |
| [HR-02](HR-02-violations.md) | المخالفات والجزاءات | HR | Partly; blocked by the missing regulation |
| [HR-03](HR-03-daily-attendance-review.md) | المراجعة اليومية للحضور | HR | Attendance dashboard |
| [WHS-01](WHS-01-material-supply.md) | صرف الخامات والوزنات للخطوط | Warehouse | Not built |
| [WHS-02](WHS-02-finished-goods.md) | استلام المنتج التام وتحميله | Warehouse | Not built |
| [WHS-03](WHS-03-customer-owned-stock.md) | خامات العملاء والسلف بينها | Warehouse | Production manager app |
| [QCA-01](QCA-01-out-of-range-and-hold.md) | القراءات خارج المدى وحجز الدفعات | Quality | Partly |
| [MNT-01](MNT-01-fault-response.md) | الاستجابة للأعطال والصيانة المخططة | Maintenance | Not built |
| [SYS-01](SYS-01-accounts-and-alerts.md) | الحسابات والأجهزة والتنبيهات | HR | All apps |

## Gaps to close before approval

Safety and food-safety gaps come first.

| Gap | Who can supply it |
| --- | --- |
| Gas leak shutdown and evacuation; assembly point | Maintenance, safety |
| Energy isolation before repair | Maintenance |
| Washing method and allergen control between products | Quality |
| Metal detector checks, sampling plan, laboratory tests | Quality |
| Mixing order, times and dough temperature | Production |
| Penalties regulation | Owner |
| Reorder levels and expiry rules | Warehouse |

## Adding or changing an SOP

Use the next free number in the department's series and keep the same shape: header table, steps, limits, reference. When an app screen changes, update the SOP and the [user guide](../user-guides/) in the same commit.
