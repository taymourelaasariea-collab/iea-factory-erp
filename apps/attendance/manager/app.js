/* لوحة حضور مدير الإدارة
 * Logic for index.html: data, state and renderVals(), which feeds the template. */
(function () {

class AttendanceManagerBoard extends AppRuntime.View {
  constructor(p) { super(p); this.state = { person: null, hist: [] }; }
  go(next) { const s = this.state; this.setState({ ...next, hist: s.hist.concat([{ person: s.person }]) }); }
  back() { const h = this.state.hist; if (!h.length) return; this.setState({ ...h[h.length - 1], hist: h.slice(0, -1) }); }
  cardFor(n) {
    const C = { g: ['#E8F3EC','#1F6A34'], a: ['#FDF0DC','#8A4500'], r: ['#FBE9E7','#A11E14'], b: ['#E6EEF8','#1D4E89'], n: ['#EFEDE7','#3D3C38'] };
    const base = { code: 'لسه مفيش كشف لعربيته', job: 'عامل', place: '', bus: 'عربية', shift: 'السادة 7:30', st: 'جوه المصنع', stc: 'g', week: 'ححححححح', present: '14 من 14 يوم', late: 'ولا مرة', absent: 'ولا يوم', perms: 'ولا إذن', streak: 0, brk: '30 من 60 دقيقة', pray: '1 من 2', rest: '', early: 'ولا مرة', ot: 'مفيش', ent: 21, absYear: '0 يوم', dedDays: 0, hired: '3/2022', svc: '4 سنين خدمة', sup: 'محمود سلومة (رئيس الوردية)', mgr: 'م. أحمد قطب (مدير الإنتاج)',
      annual: 'اتاخد 6 · باقي 15', casual: 'اتاخد 1 · باقي 6', sick: 'مفيش', monthLeave: 'مفيش', nextLeave: 'مفيش', pens: [], notes: 'مفيش ملاحظات.' };
    const P = {
      'محمد عبد الله عبد الحليم': { ot: '6 ساعات', hired: '8/2016', svc: '10 سنين خدمة', ent: 30, sup: 'محمود عبد الحليم (مشرف المعاجن)', code: 'كشف الشيخ مصطفى · رقم 13', job: 'طحن سكر', place: 'سادة 2 · S2', bus: 'عربية الشيخ مصطفى', st: 'جوه المصنع من 8:22 · جه لوحده (فاتته العربية)', stc: 'a', week: 'حمحغممم', present: '13 من 14 يوم', late: '4 مرات · 156 د اتخصمت', absent: 'يوم (5/12 بلّغ)', perms: 'إذن واحد · علاج', streak: 3, annual: 'اتاخد 9 · باقي 21', monthLeave: 'يوم عارضة 5/12', casual: 'اتاخد 3 · باقي 4', nextLeave: 'سنوية 28–30 ديسمبر · متوافق عليها', pens: [{ d: '24/11', t: 'لفت نظر', why: 'تأخير 3 أيام ورا بعض' }], notes: 'اتنقل من سادة 1 لسادة 2 في 1/11.' },
      'ابتسام شريف السيد': { brk: '72 من 60 · زاد 12 د تتحسب تأخير', pray: '2 من 2', code: 'كشف ابشواي · رقم 5', job: 'تعبئة + تقفيل علب', place: 'صالة التعبئة · PK', bus: 'عربية ابشواي', st: 'جوه المصنع من 7:58 · جه لوحده (ظرف شخصي)', stc: 'a', week: 'حححمححم', present: '14 من 14 يوم', late: '3 مرات · 71 د اتخصمت', perms: '2 · شراء أكل', streak: 2, annual: 'اتاخد 4 · باقي 17', nextLeave: 'طلب 5 أيام مستني المدير العام' },
      'نادر عبد العليم': { rest: '15 د · دوخة · وافق المشرف 9:40', code: 'كشف الحي السادس لسه مجاش', job: 'مسؤول غرفة التوزين', place: 'غرفة التوزين · PREP', bus: 'عربية الحي السادس', st: 'جوه المصنع من 7:51 · فاتته العربية', stc: 'a', week: 'ححححححم', late: 'مرة واحدة · 21 د اتخصمت' },
      'محمود مدحت رمضان': { absYear: '6 أيام', dedDays: 1, hired: '5/2025', svc: 'السنة الأولى', ent: 15, annual: 'اتاخد 2 · باقي 13', code: 'كشف الشيخ مصطفى · رقم 10', job: 'قادوس + رصاص + سير', place: 'سادة 2 · S2', bus: 'عربية الشيخ مصطفى', st: 'غايب النهارده من غير إذن · ما ركبش العربية', stc: 'r', week: 'حححغححغ', present: '12 من 14 يوم', absent: 'يومين من غير إذن', pens: [{ d: '9/12', t: 'خصم يوم', why: 'غياب من غير إذن' }] },
      'عبد الرحمن جمال عبد العظيم': { absYear: '4 أيام', dedDays: 1, code: 'كشف سمير رجب · رقم 6', job: 'تغليف', place: 'صالة التعبئة · PK', bus: 'عربية سمير رجب', st: 'غايب النهارده من غير إذن', stc: 'r', week: 'غحححححغ', present: '12 من 14 يوم', absent: 'يومين من غير إذن', pens: [{ d: '10/12', t: 'خصم يوم', why: 'غياب من غير إذن' }] },
      'ياسر ناجي': { code: 'كشف الحي السادس لسه مجاش', job: 'عامل', place: 'سادة 1 · S1', bus: 'عربية الحي السادس', st: 'غايب النهارده من غير إذن · تليفونه مقفول', stc: 'r', week: 'حححححغ', present: '13 من 14 يوم', absent: 'يوم من غير إذن' },
      'كرم سيد': { mgr: 'محمد مصطفى (مدير الحسابات)', sup: 'محمد مصطفى (مدير الحسابات)', code: 'E-0007', job: 'محاسب الموردين', place: 'الحسابات · FIN', bus: 'جاي لوحده', st: 'إجازة عارضة النهارده (مستنية موافقة المدير)', stc: 'b', week: 'حححححج', monthLeave: 'يوم عارضة النهارده', casual: 'اتاخد 5 · باقي 2', annual: 'اتاخد 11 · باقي 10' },
      'ملك سيد جابر': { code: 'كشف سمير رجب · رقم 11', job: 'تغليف', place: 'صالة التعبئة · PK', bus: 'عربية سمير رجب', st: 'إجازة مرضي · هتجيب الشهادة', stc: 'b', week: 'ححححححج', monthLeave: 'يوم مرضي النهارده', sick: '3 أيام (بشهادة)' },
      'مروان سيد فخري': { early: 'مرة · النهارده', code: 'كشف الروبي · رقم 10', job: 'تقفيل كراتين + تعبئة', place: 'الويفر · WF', bus: 'عربية الروبي', shift: 'الويفر 7:00', st: 'انصرف بدري 10:34 من غير إذن', stc: 'r', pens: [{ d: '16/12', t: 'مستني قرار', why: 'انصراف بدري من غير إذن' }] },
      'محمد احمد سيد': { brk: '45 من 60 · في البريك دلوقتي', code: 'كشف الروبي · رقم 4', job: 'تعبئة + سير + تقفيل علب', place: 'الويفر · WF', bus: 'عربية الروبي', st: 'جوه المصنع من 7:24 · غيّر ورديته للسادة 7:30 · في البريك 10:30–11:00', stc: 'b', notes: 'تغيير وردية النهارده مستني تأكيد المشرف.' }
    };
    const c = { ...base, ...(P[n] || {}), name: n };
    const wd = ['8','9','10','12','13','14','15','16'].slice(-c.week.length);
    const wc = { 'ح': C.g, 'م': C.a, 'غ': C.r, 'ج': C.b };
    c.week = c.week.slice(-6).split('').map((k, i) => ({ k, d: wd[i], bg: (wc[k] || C.n)[0], fg: (wc[k] || C.n)[1] }));
    c.stBg = C[c.stc][0]; c.stFg = C[c.stc][1];
    c.streakOn = c.streak >= 3; c.restOn = !!c.rest; c.brkColor = /زاد/.test(c.brk) ? '#A11E14' : '#1B1B18'; c.noPens = !c.pens.length;
    return c;
  }
  renderVals() {
    const areas = [
      ['سادة 1 · S1', 23, 24, 'ياسر ناجي غايب'],
      ['سادة 2 · S2', 21, 22, 'محمود مدحت رمضان غايب · محمد عبد الله عبد الحليم وصل 8:22'],
      ['الويفر · WF', 24, 24, 'مروان سيد فخري انصرف بدري 10:34'],
      ['صالة التعبئة · PK', 24, 26, 'عبد الرحمن جمال عبد العظيم غايب · ملك سيد جابر مرضية · غير 6 من البراء'],
      ['غرفة التوزين · PREP', 4, 4, 'نادر عبد العليم وصل 7:51']
    ].map(([name, present, expected, note]) => {
      const full = present >= expected, bad = expected - present >= 2;
      return { name, present, expected, note, pct: Math.round(present / expected * 100) + '%',
        bar: full ? '#0E6B63' : (bad ? '#C9372C' : '#E08A1E'), color: full ? '#1B1B18' : (bad ? '#A11E14' : '#8A4500') };
    });
    const red = { bg: '#FBE9E7', fg: '#A11E14' }, amber = { bg: '#FDF0DC', fg: '#8A4500' }, grey = { bg: '#EFEDE7', fg: '#3D3C38' };
    const people = [
      { name: 'محمد عبد الله عبد الحليم', role: 'طحن سكر · عربية الشيخ مصطفى', detail: 'فاتته العربية · وصل 8:22 · 52 دقيقة تتخصم · تالت يوم ورا بعض: عليه جزا', status: 'متأخر', ...amber, detailColor: '#A11E14' },
      { name: 'ابتسام شريف السيد', role: 'تعبئة + تقفيل علب · عربية ابشواي', detail: 'ظرف شخصي · وصل 7:58 · 28 دقيقة تتخصم · تاني يوم ورا بعض', status: 'متأخر', ...amber, detailColor: '#5F5E58' },
      { name: 'نادر عبد العليم', role: 'مسؤول غرفة التوزين · عربية الحي السادس', detail: 'فاتته العربية · وصل 7:51 · 21 دقيقة تتخصم', status: 'متأخر', ...amber, detailColor: '#5F5E58' },
      { name: 'محمد احمد سيد', role: 'تعبئة + سير + تقفيل علب · عربية الروبي', detail: 'تغيير وردية لـ السادة 7:30 · وصل 7:24 · مستني تأكيد المشرف', status: 'تغيير وردية', bg: '#E6EEF8', fg: '#1D4E89', detailColor: '#5F5E58' },
      { name: 'محمود مدحت رمضان', role: 'قادوس + رصاص + سير · عربية الشيخ مصطفى', detail: 'ما ركبش العربية · المشرف اتبلغ', status: 'غايب', ...red, detailColor: '#5F5E58' },
      { name: 'عبد الرحمن جمال عبد العظيم', role: 'تغليف · عربية سمير رجب', detail: 'ما ركبش العربية · تاني مرة الشهر ده', status: 'غايب', ...red, detailColor: '#5F5E58' },
      { name: 'ياسر ناجي', role: 'عامل سادة 1 · عربية الحي السادس', detail: 'ما ركبش العربية · تليفونه مقفول', status: 'غايب', ...red, detailColor: '#5F5E58' },
      { name: 'ملك سيد جابر', role: 'تغليف · عربية سمير رجب', detail: 'بلّغت 6:20 · هتجيب الشهادة', status: 'مرضية', ...grey, detailColor: '#5F5E58' },
      { name: 'مروان سيد فخري', role: 'تقفيل كراتين + تعبئة · عربية الروبي', detail: 'خرج 10:34 من غير إذن · الـ HR اتبلغ', status: 'انصراف بدري', ...red, detailColor: '#5F5E58' }
    ];
    people.forEach((p) => { p.open = () => this.go({ person: p.name }); });
    const pv = !!this.state.person, hl = this.state.hist.length;
    return { areas, people, isDash: !pv, isCard: pv, card: pv ? this.cardFor(this.state.person) : null, goBack: () => this.back(), backLabel: hl ? 'رجوع' : 'القايمة', backFg: hl ? '#0E6B63' : '#5F5E58' };
  }
}

AppRuntime.mount(AttendanceManagerBoard, {});

})();
