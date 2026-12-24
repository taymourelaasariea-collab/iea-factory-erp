/* لوحة متابعة الحضور
 * Logic for index.html: data, state and renderVals(), which feeds the template. */
(function () {

// ===== التقويم: «النهارده» و«بكره» وتحتهم تقويم ظاهر على طول بيتحرك لفوق وتحت، في أي اختيار تاريخ (المالك 24 ديسمبر 2026، قاعدة الدليل لكل الموديولات) =====
// اليوم بيتحسب بعدد الأيام من النهارده (-1 = لسه) · badOf بترجع سبب المنع أو '' · bad = آخر يوم رمادي اتداس عليه، عشان سببه يتكتب
var CAL_WD = ['سبت', 'حد', 'اتنين', 'تلات', 'أربع', 'خميس', 'جمعة'].map(function (n) { return { n: n }; }), CAL_MONTHS = 13;
var FRI_ERR = 'الجمعة يوم الراحة';
function calDate(off) { var d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + off); return d; }
function isFriOff(off) { return calDate(off).getDay() === 5; }
function calText(off) { var d = calDate(off); return DAYS[d.getDay()] + ' ' + d.getDate() + ' ' + MONTHS[d.getMonth()] + (d.getFullYear() !== new Date().getFullYear() ? ' ' + d.getFullYear() : ''); }
function calName(off) { return off === 0 ? 'النهارده' : off === 1 ? 'بكره' : calText(off); }
function calView(ask, cur, bad, badOf, pick, onBad) {
  var t = calDate(0), months = [];
  var cell = function (o, col) {
    var why = o < 0 ? 'اليوم ده فات' : badOf(o), on = o === cur && !why;
    return { n: String(calDate(o).getDate()), full: calText(o) + (why ? ' · مش متاح' : ''), on: on ? 'true' : 'false', col: col || 'auto',
      bg: why ? 'transparent' : on ? '#0E6B63' : '#F4F3EF', fg: why ? '#A3A19A' : on ? '#FFFFFF' : '#1B1B18', bd: on || o === 0 ? '#0E6B63' : 'transparent', why: why,
      pick: function () { if (why) onBad(o); else pick(o); } };
  };
  for (var m = 0; m < CAL_MONTHS; m++) {
    var first = new Date(t.getFullYear(), t.getMonth() + m, 1, 12), n = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate(), o0 = Math.round((first - t) / 864e5), days = [];
    var from = m ? 0 : Math.max(0, t.getDate() - 1 - (t.getDay() + 1) % 7); // الشهر ده بيبدأ من الأسبوع اللي إحنا فيه
    for (var i = from; i < n; i++) days.push(cell(o0 + i, i === from ? String((calDate(o0 + i).getDay() + 1) % 7 + 1) : ''));
    months.push({ title: MONTHS[first.getMonth()] + ' ' + first.getFullYear(), days: days });
  }
  var quick = [0, 1].map(function (o) { var c = cell(o); return Object.assign({ name: calName(o), full: c.full, pick: c.pick }, sel(c.on === 'true'), { on: c.on }, c.why ? { bg: '#F4F3EF', fg: '#A3A19A', bd: '#E3E1DA' } : {}); });
  var badWhy = bad == null ? '' : bad < 0 ? 'اليوم ده فات' : badOf(bad);
  return { quick: quick, wd: CAL_WD, months: months, head: badWhy ? calText(bad) + ': ' + badWhy : cur >= 0 ? calText(cur) : ask, headFg: badWhy ? '#A11E14' : cur >= 0 ? '#0E6B63' : '#1B1B18' };
}
function clock() { var d = new Date(); var m = d.getMinutes(); return d.getHours() + ':' + (m < 10 ? '0' + m : m); }
var DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
var MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
function sel(on) { return on ? { bg: '#0E6B63', fg: '#FFFFFF', bd: '#0E6B63', on: 'true' } : { bg: '#FFFFFF', fg: '#1B1B18', bd: '#D9D7D0', on: 'false' }; }
// ===== الإجازات: اللايحة ومسار الموافقة (المالك 24 ديسمبر 2026) · الجزء ده نفسه بالحرف في كل التطبيقات، أي تعديل فيه يتنقل لها كلها =====
// العمال: المشرف المباشر ← مدير الإدارة (اعتماد نهائي)، إلا بدون أجر أو أكتر من أسبوع. الباقي كله ومعاهم العجانين: رئيسه ← مدير الإدارة ← الموارد البشرية ← المدير العام (اعتماد نهائي دايماً)
// lv = المستوى (الأصغر أعلى) · up = اللي بيوافقوا جوه الإدارة بالترتيب، وآخرهم مدير الإدارة · k: wrk عامل، mix عجان، stf مشرف أو مهندس أو إداري، mgr مدير إدارة
// svc شهور الخدمة وann وcas الأرصدة الباقية: للعرض لحد ما تيجي من الموارد البشرية
var LV_STAFF = {
  QT: { name: 'م. أحمد قطب', job: 'مدير الإنتاج', lv: 2, k: 'mgr', up: [], subs: ['م. إكرامي', 'م. أحمد خالد', 'م. نبيل'], svc: 90, ann: 16 },
  EK: { name: 'م. إكرامي', job: 'نائب مدير الإنتاج', lv: 2.5, k: 'stf', up: ['QT'], subs: ['م. أحمد خالد', 'م. نبيل'], svc: 70, ann: 13 },
  AK: { name: 'م. أحمد خالد', job: 'مهندس الويفر', lv: 3, k: 'stf', up: ['EK', 'QT'], subs: ['م. نبيل', 'م. إكرامي'], svc: 40, ann: 12 },
  NB: { name: 'م. نبيل', job: 'مهندس السادة', lv: 3, k: 'stf', up: ['EK', 'QT'], subs: ['م. أحمد خالد', 'م. إكرامي'], svc: 8, ann: 9 },
  MH: { name: 'محمود عبد الحليم', job: 'مشرف المعاجن', lv: 4, k: 'stf', up: ['EK', 'QT'], subs: ['محمود سلومة', 'م. نبيل', 'م. أحمد خالد'], svc: 60, ann: 11 },
  SL: { name: 'محمود سلومة', job: 'رئيس وردية', lv: 4, k: 'stf', up: ['EK', 'QT'], subs: ['محمود عبد الحليم', 'فاطمة ناصر'], svc: 60, ann: 18 },
  FN: { name: 'فاطمة ناصر', job: 'مشرفة إنتاج وتعبئة', lv: 4.5, k: 'stf', f: true, up: ['SL', 'QT'], subs: ['سهام عبد العاطي', 'محمود سلومة'], svc: 50, ann: 10 },
  SH: { name: 'سهام عبد العاطي', job: 'مشرفة تعبئة الويفر', lv: 4.5, k: 'stf', f: true, up: ['SL', 'QT'], subs: ['فاطمة ناصر', 'محمود سلومة'], svc: 50, ann: 12 },
  AD: { name: 'ادهم محمد عبدالتواب', job: 'مشرف ويفر', lv: 4.5, k: 'stf', up: ['AK', 'QT'], subs: ['محمود سلومة', 'محمود عبد الحليم'], svc: 84, ann: 12 },
  SK: { name: 'سيد خميس', job: 'عجان سادة 1', lv: 5, k: 'mix', up: ['MH', 'QT'], svc: 60, ann: 12 },
  IT: { name: 'إبراهيم طلعت', job: 'عجان سادة 2', lv: 5, k: 'mix', up: ['MH', 'QT'], svc: 48, ann: 8 },
  EM: { name: 'عماد شوقي', job: 'عجان ويفر', lv: 5, k: 'mix', up: ['MH', 'QT'], svc: 36, ann: 12 },
  HM: { name: 'الأسطى حمدان عبد المنعم', job: 'عجان ويفر', lv: 5, k: 'mix', up: ['MH', 'QT'], svc: 130, ann: 20 },
  WH: { name: 'محمد عبد اللطيف', job: 'مدير المخازن', lv: 2, k: 'mgr', up: [], sat: true, subs: ['محمد نصر'], svc: 80, ann: 14 },
  KP: { name: 'محمد نصر', job: 'أمين المخزن', lv: 4, k: 'stf', up: ['WH'], subs: ['رجب أبو خليفة'], svc: 55, ann: 11 },
  RK: { name: 'رجب أبو خليفة', job: 'مساعد أمين المخازن', lv: 5, k: 'stf', up: ['KP', 'WH'], subs: ['محمد نصر'], svc: 40, ann: 12 },
  RH: { name: 'رجب حامد', job: 'فرد الأمن', lv: 5, k: 'stf', up: [], subs: ['رجب أبو خليفة'], svc: 60, ann: 14 },
  PL: { name: 'م. محمد عطية', job: 'مدير التخطيط', lv: 2, k: 'mgr', up: [], sat: true, svc: 60, ann: 15 },
  HD: { name: 'هدير خالد', job: 'مديرة الجودة', lv: 2, k: 'mgr', f: true, up: [], svc: 50, ann: 14 },
  MT: { name: 'متولي أبو رجب', job: 'مدير الصيانة', lv: 2, k: 'mgr', up: [], sat: true, svc: 130, ann: 19 },
  PU: { name: 'أحمد فاروق', job: 'مدير المشتريات', lv: 2, k: 'mgr', up: [], sat: true, svc: 48, ann: 12 },
  SA: { name: 'حسام خفاجة', job: 'مدير المبيعات', lv: 2, k: 'mgr', up: [], sat: true, svc: 90, ann: 17 },
  MM: { name: 'محمد مصطفى', job: 'مدير الحسابات', lv: 2, k: 'mgr', up: [], sat: true, subs: ['كرم سيد'], svc: 72, ann: 13 },
  KS: { name: 'كرم سيد', job: 'محاسب الموردين', lv: 5, k: 'stf', up: ['MM'], subs: ['محمد مصطفى'], svc: 40, ann: 10, cas: 2 },
  HR: { name: 'ياسمين أشرف', job: 'الموارد البشرية', lv: 2, k: 'mgr', f: true, up: [], sat: true, svc: 44, ann: 13 },
  GM: { name: 'أ. تيمور الأعصر', job: 'المدير العام', lv: 1, k: 'mgr', up: [] }
};
var LV_TYPES = ['سنوية', 'عارضة', 'مرضية', 'وفاة', 'أبوة', 'وضع', 'رعاية طفل', 'امتحانات', 'حج', 'مخالطة مريض معدي', 'بدون أجر'];
var LV_MAX = { 'عارضة': 2, 'وفاة': 3, 'أبوة': 1, 'وضع': 120, 'رعاية طفل': 730, 'حج': 30, 'مخالطة مريض معدي': 90, 'مرضية': 30, 'سنوية': 45, 'امتحانات': 15, 'بدون أجر': 30 };
var LV_TODAY = ['عارضة', 'مرضية', 'وفاة', 'أبوة', 'مخالطة مريض معدي']; // طارئة: بتتبلغ في نفس اليوم قبل الوردية
var LV_REST = ['سنوية', 'عارضة']; // أيام الراحة الأسبوعية مابتتحسبش من أيامها
var LV_DOCS = { 'سنوية': 'نموذج طلب الإجازة قبل ما تبدأ', 'عارضة': 'النموذج في أول يوم بعد الرجوع، وإلا اليوم يتحسب غياب', 'مرضية': 'تقرير طبي معتمد خلال يومين من الرجوع', 'وفاة': 'ما يثبت الوفاة خلال أسبوع من الرجوع (3 أيام للدرجة الأولى، يوم للتانية)', 'أبوة': 'شهادة الميلاد خلال أسبوع من الرجوع', 'وضع': 'شهادة طبية بالميعاد المتوقع، وشهادة الميلاد خلال أسبوعين من الولادة', 'رعاية طفل': 'طلب مكتوب بالسبب والمدة', 'امتحانات': 'جدول الامتحانات أو إفادة من جهة الدراسة قبل ما تبدأ', 'حج': 'ما يثبت قبول الحج قبل السفر', 'مخالطة مريض معدي': 'قرار الجهة الطبية بالمخالطة', 'بدون أجر': 'طلب مكتوب بالسبب والمدة' };
function lvStaffByName(n) { n = String(n || ''); for (var c in LV_STAFF) if (n.indexOf(LV_STAFF[c].name) === 0) return c; return ''; }
function lvMan(c) { return LV_STAFF[c].name + ' (' + LV_STAFF[c].job + ')'; }
function lvDays(n) { return n === 1 ? 'يوم' : n === 2 ? 'يومين' : n <= 10 ? n + ' أيام' : n + ' يوم'; }
function lvRest(off, p) { return isFriOff(off) || (!!(p && p.sat) && calDate(off).getDay() === 6); }
// آخر يوم في الإجازة وأول يوم شغل بعدها
function lvLast(type, start, days, p) { if (LV_REST.indexOf(type) < 0) return start + days - 1; var o = start, n = 1; while (n < days) { o++; if (!lvRest(o, p)) n++; } return o; }
function lvBack(type, start, days, p) { var o = lvLast(type, start, days, p) + 1; while (lvRest(o, p)) o++; return o; }
function workDaysBefore(start) { var n = 0; for (var k = 0; k < start; k++) if (!isFriOff(k)) n++; return n; }
function lvNoticeErr(type, days, start, p) {
  if (lvRest(start, p)) return isFriOff(start) ? 'الجمعة يوم الراحة، الإجازة تبدأ من يوم شغل' : 'السبت يوم راحة، الإجازة تبدأ من يوم شغل';
  if (LV_TODAY.indexOf(type) >= 0) return start === 0 ? '' : 'إجازة ' + type + ' بتتبلغ في نفس اليوم قبل الوردية، مش بتتطلب مقدماً';
  if (type === 'سنوية' && days === 1 && start < 1) return 'السنوية يوم واحد تتطلب من النهارده لبكره على الأقل، مش لنفس اليوم';
  if (type === 'سنوية' && days > 1 && days <= 3 && workDaysBefore(start) < 3) return 'السنوية من يومين لـ 3 أيام لازم تتطلب قبلها بـ 3 أيام عمل على الأقل';
  if (type === 'سنوية' && days > 3 && start < 15) return 'السنوية أكتر من 3 أيام لازم تتطلب قبلها بـ 15 يوم على الأقل';
  if (type === 'امتحانات' && start < 10) return 'الامتحانات لازم تتطلب قبلها بـ 10 أيام على الأقل';
  if (type === 'حج' && start < 60) return 'الحج لازم يتطلب قبلها بشهرين على الأقل';
  if ((type === 'بدون أجر' || type === 'رعاية طفل') && start < 15) return type + ' لازم تتطلب قبلها بـ 15 يوم على الأقل';
  return '';
}
// اللي ينفع للشخص ده من الأنواع
function lvTypesOf(p) { return LV_TYPES.filter(function (t) { return p && p.f ? t !== 'أبوة' : t !== 'وضع' && t !== 'رعاية طفل'; }); }
// الطلب: { id, who, name, job, type, start, days, sub, steps, at, no, by, acts: [أكواد اللي وافقوا], hist: [سطور] } · at = الدور على مين في steps، ولو خلصوا يبقى اتوافق عليها
function lvDone(r) { return !r.no && r.at >= r.steps.length; }
function lvWaits(r) { return !r.no && r.at < r.steps.length; }
function lvState(r) { return r.no ? 'اترفضت · ' + r.no : lvDone(r) ? 'اتوافق عليها' : 'مستنية ' + lvMan(r.steps[r.at]); }
function lvBal(p, mine) {
  var sum = function (ts) { return mine.reduce(function (a, r) { return a + (ts.indexOf(r.type) >= 0 ? r.days : 0); }, 0); };
  var ann = Math.max(0, (p.ann == null ? 12 : p.ann) - sum(['سنوية', 'عارضة']));
  return { ann: ann, cas: Math.max(0, Math.min(ann, Math.min(p.cas == null ? 5 : p.cas, 7) - sum(['عارضة']))) };
}
// كل شروط اللايحة. mine = طلبات الشخص التانية اللي ما اترفضتش · again = مراجعة وقت الموافقة (من غير مدة الإخطار)
function lvErrs(p, mine, type, days, start, again) {
  var e = [], b = lvBal(p, mine), svc = p.svc == null ? 36 : p.svc, n = again ? '' : lvNoticeErr(type, days, start, p), his = type === 'سنوية' || type === 'عارضة';
  if (n) e.push(n);
  if (days > LV_MAX[type]) e.push('أقصى مدة لـ ' + type + ' ' + lvDays(LV_MAX[type]));
  if (his && svc < 6) e.push(p.name + ' لسه ماكملش 6 شهور في الشغل، فمالوش رصيد سنوي');
  else if (his && days > b.ann) e.push('أكتر من الرصيد السنوي: الباقي ' + (b.ann ? lvDays(b.ann) + ' بس' : 'صفر'));
  if (type === 'عارضة' && days > b.cas) e.push('رصيد العارضة الباقي ' + (b.cas ? lvDays(b.cas) + ' بس' : 'صفر') + ' (7 في السنة)');
  if ((type === 'أبوة' || type === 'وضع' || type === 'رعاية طفل') && (p.pat || 0) >= 3) e.push('إجازة ' + type + ' اتاخدت 3 مرات قبل كده، وده الحد الأقصى');
  if (type === 'رعاية طفل' && svc < 12) e.push('رعاية الطفل بعد سنة خدمة');
  if (type === 'حج' && svc < 60) e.push('الحج بعد 5 سنين خدمة متصلة');
  if (type === 'حج' && p.hajj) e.push('الحج مرة واحدة بس طول الخدمة');
  if (type === 'بدون أجر' && b.ann > 0) e.push('بدون أجر بس بعد ما الرصيد السنوي يخلص (فاضل ' + lvDays(b.ann) + ')');
  var last = lvLast(type, start, days, p);
  if (mine.some(function (r) { return r.start <= last && start <= lvLast(r.type, r.start, r.days, p); })) e.push('فيه إجازة تانية في نفس الأيام');
  return e;
}
// الخطوات حسب الشخص ومين اللي بيطلب: اللي بيطلب مابيوافقش على طلبه، فالطلب بيبدأ من اللي فوقه. مدير الإدارة بيفضل موجود دايماً
// ليه الإجازة دي لازم توصل للمدير العام، أو '' لو مدير الإدارة كفاية. الأسبوع = 7 أيام إجازة
var LV_WEEK = 7, LV_UNPAID = ['بدون أجر', 'رعاية طفل'];
function lvWhyGM(p, type, days) {
  if (p.k !== 'wrk') return p.k === 'mix' ? 'إجازة العجان' : 'الإجازة دي';
  return LV_UNPAID.indexOf(type) >= 0 ? 'الإجازة بدون أجر' : days > LV_WEEK ? 'الإجازة اللي أكتر من أسبوع' : '';
}
function lvSteps(p, by, type, days) {
  var lim = by && by !== p.id && LV_STAFF[by] ? LV_STAFF[by].lv : 9;
  var up = p.up.filter(function (c, i) { return i === p.up.length - 1 || LV_STAFF[c].lv < lim; });
  return !lvWhyGM(p, type, days) ? up : up.concat(p.id === 'HR' ? ['GM'] : ['HR', 'GM']);
}
function lvPerson(c) { return Object.assign({ id: c }, LV_STAFF[c]); }
function lvYes(r, code, t) { return Object.assign({}, r, { at: r.at + 1, acts: (r.acts || []).concat([code]), hist: r.hist.concat([LV_STAFF[code].name + (LV_STAFF[code].f ? ' وافقت ' : ' وافق ') + t]) }); }
function lvNope(r, code, why, t) { return Object.assign({}, r, { no: why, hist: r.hist.concat([LV_STAFF[code].name + (LV_STAFF[code].f ? ' رفضت ' : ' رفض ') + t + ' · ' + why]) }); }
var LV_WHYNOT = ['الموقع محتاجه', 'ضغط شغل في الأيام دي', 'مفيش بديل', 'ياخدها في ميعاد تاني'];
var EVT_LVREQ = 'EVT-LV-REQ', EVT_LVDEC = 'EVT-LV-DEC';
// التوجيه: كل موافقة بتبعت الطلب للي بعده، وآخر موافقة (أو أي رفض) بترجع بالقرار
// المدير والمشرف حسب شغله في الكشف (تصحيحات المالك 24 ديسمبر)
function rosterBoss(n, R) {
  const j = R.job, GM = 'المدير العام (تيمور الأعصر)';
  if (n === 'تيمور الأعصر') return { mgr: '—', sup: '—', code: 'إدارة ومهندسين', bus: 'جاي لوحده' };
  if (R.bus === 'إدارة ومهندسين') return { mgr: GM, sup: /^(مدير|مديرة)/.test(j) ? GM : 'محمد مصطفى (مدير الحسابات)', bus: 'جاي لوحده' };
  if (/^(مدير|مديرة|مسؤولة)/.test(j)) return { mgr: GM, sup: GM };
  if (/^نائب مدير الإنتاج/.test(j)) return { mgr: 'م. أحمد قطب (مدير الإنتاج)', sup: 'م. أحمد قطب (مدير الإنتاج)' };
  if (/^مهندس/.test(j)) return { mgr: 'م. أحمد قطب (مدير الإنتاج)', sup: 'م. إكرامي (نائب مدير الإنتاج)' };
  if (/صيانة/.test(j)) return { mgr: 'متولي أبو رجب (مدير الصيانة)', sup: 'متولي أبو رجب (مدير الصيانة)', place: 'الصيانة · MNT' };
  if (/الجودة/.test(j)) return { mgr: 'هدير خالد (مديرة الجودة)', sup: /^مشرف/.test(j) ? 'هدير خالد (مديرة الجودة)' : 'سعد البحراوي (مشرف الجودة)', place: 'الجودة · QCA' };
  if (/^نظافة/.test(j)) return { mgr: 'هدير خالد (مديرة الجودة)', sup: 'هدير خالد (مديرة الجودة)' };
  if (/مخزن|مخازن/.test(j)) return { mgr: 'محمد عبد اللطيف (مدير المخازن)', sup: /^أمين/.test(j) ? 'محمد عبد اللطيف (مدير المخازن)' : 'محمد نصر (أمين المخزن)', place: 'المخازن · WH' };
  if (/توزين|عجان|فران|معجن/.test(j)) return { mgr: 'م. أحمد قطب (مدير الإنتاج)', sup: 'محمود عبد الحليم (مشرف المعاجن)' };
  return { mgr: 'م. أحمد قطب (مدير الإنتاج)' };
}
function lvRouteTo(r) { return lvWaits(r) ? { code: EVT_LVREQ, to: lvMan(r.steps[r.at]) } : { code: EVT_LVDEC, to: r.name + ' ورئيسه، الموارد البشرية (ياسمين أشرف)' }; }
// شاشة طلب الإجازة (نفسها في كل التطبيقات): o = { me: كود اللي داخل, groups: [{ name, list }] أو [{ name, parts: [{ name, list }] }] لو الناس متقسمة على مواقع, leaves, crowd(p, type, start, days), send(r, p) }
var LF0 = { g: 0, part: -1, who: '', type: '', start: -1, days: 1, sub: '', err: '', bad: null };
function lvForm(self, o) {
  var f = self.state.lf, set = function (x) { self.setState({ lf: Object.assign({}, self.state.lf, { err: '' }, x) }); };
  var g0 = o.groups[f.g] || o.groups[0], g = g0.parts ? g0.parts[f.part] || { list: [] } : g0, one = !g0.parts && g.list.length === 1, p = one ? g.list[0] : g.list.filter(function (x) { return x.id === f.who; })[0], self1 = !!p && p.id === o.me;
  var mine = p ? o.leaves.filter(function (r) { return r.who === p.id && !r.no; }) : [], b = p ? lvBal(p, mine) : null;
  var ready = !!p && !!f.type && f.start >= 0, errs = ready ? lvErrs(p, mine, f.type, f.days, f.start).concat(o.crowd ? o.crowd(p, f.type, f.start, f.days) : []) : [];
  var big = f.type === 'وضع' || f.type === 'رعاية طفل' ? 30 : 1, subs = p && p.subs || [], steps = p ? lvSteps(p, o.me, f.type, f.days) : [];
  var fits = function (t, d, st) { return st >= 0 && lvNoticeErr(t, d, st, p) ? -1 : st; };
  return {
    groups: o.groups.map(function (x, i) { return Object.assign({ name: x.name, pick: function () { set({ g: i, part: -1, who: '', type: '', start: -1, days: 1, sub: '', bad: null }); } }, sel(f.g === i)); }), many: o.groups.length > 1,
    split: !!g0.parts, parts: (g0.parts || []).map(function (x, i) { return Object.assign({ name: x.name, pick: function () { set({ part: i, who: '', type: '', start: -1, days: 1, sub: '', bad: null }); } }, sel(f.part === i)); }),
    list: !one && g.list.length > 0, people: g.list.map(function (x) { return Object.assign({ name: x.name + ' · ' + x.job, pick: function () { set({ who: x.id, type: '', start: -1, days: 1, sub: '', bad: null }); } }, sel(!!p && p.id === x.id)); }),
    has: !!p, who: p ? p.name + ' · ' + p.job : '', bal: b ? 'الرصيد الباقي: سنوي ' + b.ann + ' · عارضة ' + b.cas + ' من 7' : '',
    types: lvTypesOf(p).map(function (t) { return Object.assign({ name: t, pick: function () { var d = t === 'وضع' ? 120 : t === 'رعاية طفل' ? 90 : Math.min(f.type === 'وضع' || f.type === 'رعاية طفل' ? 1 : f.days, LV_MAX[t]); set({ type: t, days: d, start: fits(t, d, f.start), bad: null }); } }, sel(f.type === t)); }),
    cal: calView('اختار يوم البداية من التقويم', f.start, f.bad, function (x) { return f.type ? lvNoticeErr(f.type, f.days, x, p) : lvRest(x, p) ? 'يوم راحة' : ''; }, function (x) { set({ start: x, bad: null }); }, function (x) { set({ bad: x }); }),
    days: f.days, minus: function () { set({ days: Math.max(1, f.days - big) }); }, plus: function () { set({ days: Math.min(LV_MAX[f.type] || 30, f.days + big) }); },
    back: ready && !errs.length ? 'أول يوم شغل بعدها: ' + calName(lvBack(f.type, f.start, f.days, p)) + (f.type === 'سنوية' || f.type === 'عارضة' ? ' · هيفضل من السنوي ' + lvDays2(b.ann - f.days) : '') : '',
    hasSubs: subs.length > 0, subs: subs.map(function (n) { return Object.assign({ name: n, pick: function () { set({ sub: n }); } }, sel(f.sub === n)); }),
    warn: errs.join(' · '), docs: f.type ? 'المطلوب: ' + LV_DOCS[f.type] : '',
    steps: steps.map(function (c, i) { var end = i === steps.length - 1; return { n: String(i + 1), name: LV_STAFF[c].name, job: LV_STAFF[c].job + (end ? ' · الاعتماد النهائي' : ''), bg: end ? '#0E6B63' : '#FFFFFF', fg: end ? '#FFFFFF' : '#0E6B63' }; }),
    after: !p ? '' : (p.k === 'mix' || (p.k === 'wrk' && lvWhyGM(p, f.type, f.days)) ? lvWhyGM(p, f.type, f.days) + ' لازم المدير العام يعتمدها في الآخر. ' : '') + (LV_TODAY.indexOf(f.type) >= 0 ? 'لحد ما الاعتماد يكمل، اليوم بيتسجل «إجازة طارئة تحت الاستكمال» مش غياب.' : (self1 ? 'ماتبدأش الإجازة قبل ما القرار النهائي يوصلك.' : 'الإجازة ماتبدأش قبل ما القرار النهائي يوصل.')),
    err: f.err, btn: errs.length ? 'الطلب مش مستوفي الشروط' : 'ابعت طلب الإجازة', btnBg: errs.length ? '#6F6D66' : '#0E6B63',
    send: function () {
      var miss = [!p && 'مين', !f.type && 'نوع الإجازة', f.start < 0 && 'يوم البداية', p && subs.length && !f.sub && 'البديل'].filter(Boolean);
      if (errs.length) { set({ err: 'مايتبعتش: ' + errs[0] }); return; }
      if (miss.length) { set({ err: 'ناقص: ' + miss.join(' و') }); return; }
      var r = { id: Date.now(), who: p.id, name: p.name, job: p.job, type: f.type, start: f.start, days: f.days, sub: f.sub, steps: steps, at: 0, no: '', by: o.me, acts: [], hist: [(self1 ? 'طلب شخصي ' : 'طلبها ' + LV_STAFF[o.me].name + ' ') + clock()] };
      o.send(r, p, 'طلب إجازة ' + r.type + ' ' + lvDays(r.days) + ' من ' + calName(r.start) + ' · ' + p.name + (r.sub ? ' · البديل ' + r.sub : ''), lvRouteTo(r));
    }
  };
}
function lvDays2(n) { return n > 0 ? lvDays(n) : 'صفر'; }
// كارت طلب: act = كود اللي داخل لو الدور عليه، وإلا ''. decide(r الجديد, النص, التوجيه)
function lvCard(self, r, p, mine, act, crowd, decide) {
  var warn = act && p ? lvErrs(p, mine, r.type, r.days, r.start, true).concat(crowd ? crowd(p, r.type, r.start, r.days) : [])[0] || '' : '', b = p ? lvBal(p, mine) : null, last = r.at === r.steps.length - 1;
  var c = r.no ? ['#FBE6E3', '#A11E14', '#E3E1DA'] : lvDone(r) ? ['#E8F3EC', '#1F6A34', '#E3E1DA'] : ['#FDF0DC', '#8A4500', act ? '#C26A00' : '#E3E1DA'], his = r.type === 'سنوية' || r.type === 'عارضة';
  var what = 'إجازة ' + r.type + ' ' + lvDays(r.days) + ' · ' + r.name;
  return {
    who: r.name, job: r.job, what: 'إجازة ' + r.type + ' · ' + lvDays(r.days) + ' · من ' + calName(r.start), sub: r.sub ? 'البديل: ' + r.sub : '',
    state: act ? 'مستنية موافقتك' : lvState(r), sbg: c[0], sfg: c[1], bd: c[2], hist: r.hist.join(' ← '),
    next: lvWaits(r) ? 'المسار: ' + r.steps.slice(r.at).map(function (x) { return LV_STAFF[x].name; }).join(' ← ') + ' (اعتماد نهائي)' : '',
    bal: act && b ? (his ? 'الرصيد السنوي: ' + b.ann + ' دلوقتي · ' + Math.max(0, b.ann - r.days) + ' بعد الإجازة' : 'مش بتتخصم من السنوي (الباقي ' + b.ann + ')') : '',
    open: !!act, warn: warn ? 'مش مستوفي الشروط: ' + warn : '', okBg: warn ? '#6F6D66' : '#0E6B63', okLabel: warn ? 'مش مستوفي الشروط' : !act || last ? 'وافق (اعتماد نهائي)' : 'وافق وابعتها لـ ' + LV_STAFF[r.steps[r.at + 1]].name,
    ok: function () { if (warn) return; var n = lvYes(r, act, clock()); decide(n, 'وافق على ' + what, lvRouteTo(n)); },
    no: function () { self.setState({ lvRej: self.state.lvRej === r.id ? 0 : r.id }); }, rejecting: !!act && self.state.lvRej === r.id,
    reasons: LV_WHYNOT.map(function (w) { return { name: w, pick: function () { var n = lvNope(r, act, w, clock()); decide(n, 'رفض ' + what + ' · السبب: ' + w, lvRouteTo(n)); } }; })
  };
}
function lvNextDay(o, p) { while (lvRest(o, p)) o++; return o; }
// عامل مالوش كود في LV_STAFF
var LV_WRK = { W3: { name: 'مصطفي عوف عبدالناصر', job: 'طحن سكر + معجن', k: 'wrk', up: ['MH', 'QT'], svc: 52, ann: 16 } };
function lvP(c) { return LV_WRK[c] ? Object.assign({ id: c }, LV_WRK[c]) : lvPerson(c); }
function lvDemo(id, who, type, start, days, at, sub, hist) { var p = lvP(who), steps = lvSteps(p, '', type, days); return { id: id, who: who, name: p.name, job: p.job, type: type, start: start, days: days, sub: sub, steps: steps, at: at, no: '', by: who, acts: steps.slice(0, at), hist: hist }; }
class AttendanceDashboard extends AppRuntime.View {
  constructor(p) { super(p); this.state = { tab: 'today', gf: 'all', shift: 'day', person: null, bus: null, hist: [], askOut: false, out: false, lvRej: 0, lvOpen: false, lvToast: '', lvPrev: null,
    lvs: [lvDemo(1, 'FN', 'سنوية', lvNextDay(12), 1, 3, 'سهام عبد العاطي', ['طلب شخصي امبارح', 'محمود سلومة وافق', 'م. أحمد قطب وافق', 'ياسمين أشرف وافقت 9:20 (الرصيد والمستندات تمام)']),
      lvDemo(2, 'PL', 'سنوية', lvNextDay(11, LV_STAFF.PL), 2, 1, '', ['طلب شخصي امبارح', 'ياسمين أشرف وافقت 9:35 (الرصيد والمستندات تمام)']),
      lvDemo(3, 'KS', 'عارضة', 0, 1, 0, '', ['طلب شخصي 7:05']),
      lvDemo(4, 'AK', 'سنوية', lvNextDay(20), 3, 1, 'م. نبيل', ['طلب شخصي 8:10', 'م. إكرامي وافق 8:50']),
      lvDemo(5, 'IT', 'سنوية', lvNextDay(18), 2, 3, '', ['طلب شخصي امبارح', 'محمود عبد الحليم وافق', 'م. أحمد قطب وافق', 'ياسمين أشرف وافقت 9:40 (الرصيد والمستندات تمام)']),
      lvDemo(6, 'W3', 'سنوية', lvNextDay(25), 10, 3, '', ['طلبها محمود عبد الحليم امبارح', 'محمود عبد الحليم وافق', 'م. أحمد قطب وافق', 'ياسمين أشرف وافقت 9:45 (الرصيد والمستندات تمام)'])] }; }
  roster() { return {"الشيخ مصطفى":[["ادهم محمد عبدالتواب","مشرف ويفر"],["زياد رضا كمال","معجن"],["امير تامر كمال","معجن"],["طه احمد سلطان","رصاص"],["مصطفي منصور عبدالعزيز","رصاص"],["يوسف عوض عبدالعزيز","رصاص"],["محمد عوض عبدالعزيز","رصاص"],["مصطفي عوف عبدالناصر","طحن سكر + معجن"],["ممدوح احمد عبدالمنعم","اسانسير"],["محمود مدحت رمضان","قادوس + رصاص + سير"],["احمد محمد رزق","رصاص + معجن + سير"],["احمد سلومه","مخزن"],["محمد عبد الله عبد الحليم","طحن سكر"],["محمود عيد عبدالباري","تغليف"],["يوسف محمد جمعه","تغليف"],["ايمان ماجد محمود","تغليف"],["سما شعبان جمعه","تغليف"],["جني خميس فاروق","تغليف"],["ملك محمود عبدالتواب","تغليف"],["ريم ياسر","تغليف + رصاص"]],"سمير رجب":[["علي سالم عبدالرازق","معجن"],["عبدالله سالم عبدالرازق","معجن"],["احمد محمود عوض","تغليف (تعبئة)"],["مصطفي محمود عوض","تغليف"],["محمد حجاج عبدالهادي","تغليف"],["عبد الرحمن جمال عبد العظيم","تغليف"],["محمود وليد سلطان","مخزن"],["عمر عوض محمد","مخزن"],["ندا محمد عبدالله","تغليف"],["ملك ممدوح احمد","تغليف"],["ملك سيد جابر","تغليف"],["حبيبه حجاج عيد","تغليف"],["رحمه علاء شعبان","تغليف"],["صابرين مصطفي سلومه","تغليف"],["مريم ثابت","تغليف"],["هند محمود عبدالحافظ","تغليف"]],"ابشواي بنات":[["شروق عطيه","قادوس + سير + تعبئة"],["حبيبه عبدالتواب","قادوس + سير + تعبئة + رصاص"],["بسمه عوض","قادوس + سير + تعبئة"],["فاطمه ناصر","مشرفة إنتاج وتعبئة"],["ابتسام شريف السيد","تعبئة + تقفيل علب"],["مريم طلبه","قادوس + سير + تعبئة + رصاص"],["اميره جمعه","قادوس + سير + تعبئة"],["شروق نصر الله","قادوس + سير + تعبئة"],["ندي هاني","قادوس + سير + تعبئة"],["شهد هاني","قادوس + سير + تعبئة"],["نعمه ناصر","قادوس + سير + تعبئة + رصاص"],["حنين عبدالتواب","قادوس + سير + تعبئة"],["ياسمين عجمي","تعبئة + سير"],["ليلي عبدالتواب","تقفيل علب + اسكارتة"],["هاجر محمود عطيه","تعبئة + تقفيل علب"]],"الروبي":[["احمد ايمن عويس","تقفيل كراتين"],["امير رمضان عبدالرحيم","قادوس + سير + تعبئة + رصاص"],["محمد لطفي طحاوى","معجن"],["محمد احمد سيد","تعبئة + سير + تقفيل علب"],["حسن ياسر شحاته","تعبئة + سير + تقفيل علب"],["كريم احمد دياب","تقفيل كرتون + علب"],["احمد عبداللاه فتحي","رصاص + قادوس + سير"],["محمد عبدالرحيم عبدالصمد","تعبئة + تقفيل علب + سير + تقفيل كرتون"],["أحمد حسين عبد العال","نظافة ساحة"],["مروان سيد فخري","تقفيل كراتين + تعبئة"],["محمد ابو بكر قرني","تقفيل كرتون + علب"],["احمد محمد فتحي","رصاص + قادوس + سير"],["محمود محمد محمود","تقفيل علب + كرتون"],["محمود احمد عبدالرحيم","مخازن"],["محمد سلامة حلمي","رصاص + قادوس + سير + تعبئة"],["احمد سيد عبدالرحيم","رصاص + قادوس + سير + تعبئة"],["محمد مجدي يوسف","معجن + حشاية ويفر"],["سعد محمد عبدالعزيز","ختامة + تقفيل علب (طباعة)"]],"إبراهيم":[["م. أحمد خالد","مهندس خط الويفر"],["سامح زينهم الطوخي","فني صيانة ماكينات التغليف"],["الأسطى حمدان عبد المنعم","عجان"],["أمير طلعت عبد المنعم","فران"],["إيهاب علي حسن","مشغل تغليف + منشار الويفر"],["عبد المنعم سعد","مساعد في خط الويفر"],["محمد زكي محمد زكي","مساعد في خط الويفر"],["م. إكرامي","نائب مدير الإنتاج"]],"الحي السادس":[["محمد أحمد ناصر","لسه مش معروف"],["حازم عثمان عبد العاطي","لسه مش معروف"],["إسلام علي","فريق الجودة"],["محمد عبد الناصر","فريق الجودة"],["حسام الدين قنديل","مسؤول غرفة التوزين"],["أحمد محسن حسين","لسه مش معروف"],["محمود سلامة","مساعد عجان (ويفر وسادة)"],["ياسر ناجي","فني صيانة (التغليف)"],["سعد البحراوي","مشرف الجودة"],["محمد سيد رضوان","نظافة، مسؤول منطقة المخلفات"],["نادر عبد العليم","فني صيانة (التغليف)"],["إسلام كمال عبد الفتاح","لسه مش معروف"],["آية محمد أبو المعاطي","تغليف أو رصاص"],["سهام عبد العاطي «أم أحمد»","مشرفة تعبئة"],["نور محمد أبو المعاطي","تعبئة أو رصاص"],["محمد نصر","أمين مخزن"]],"الحي الـ 12":[["رجب خليفة","مساعد أمين المخازن"],["محمد أيمن عبد العزيز","لسه مش معروف"],["أحمد صلاح سالم","فني صيانة"],["محمد رفعت سعيد","لسه مش معروف"],["محمد مصطفى محمد","لسه مش معروف"],["سمير علي يونس","فني صيانة"],["فتحي عبد العزيز","فني صيانة"],["نبيل ياسر","لسه مش معروف"],["رميساء أيمن عبد العزيز","لسه مش معروف"],["أميرة فتحي توفيق","لسه مش معروف"],["لطيفة حماد","لسه مش معروف"],["فايزة أحمد","لسه مش معروف"],["شيماء فتحي","لسه مش معروف"],["ياسمين أشرف","مسؤولة الموارد البشرية"]],"إدارة ومهندسين":[["تيمور الأعصر","المدير العام"],["م. أحمد قطب","مدير الإنتاج"],["م. نبيل","مهندس خطوط السادة"],["م. محمد عطية","مدير التخطيط"],["هدير خالد","مديرة الجودة"],["متولي أبو رجب","مدير الصيانة"],["محمد عبد اللطيف","مدير المخازن"],["أحمد فاروق","مدير المشتريات"],["حسام خفاجة","مدير المبيعات"],["محمد مصطفى","مدير الحسابات"],["كرم سيد","محاسب الموردين"]]}; }
  findR(n) { const R = this.roster(); for (const b in R) { const i = R[b].findIndex((x) => x[0] === n); if (i >= 0) return { bus: b, no: i + 1, job: R[b][i][1] }; } return null; }
  busView(b) {
    const L = this.roster()[b] || [];
    const S = { 'ايمان ماجد محمود': ['متوقفة عن الحضور من 21/12', 'b'], 'سما شعبان جمعه': ['متوقفة عن الحضور من 21/12', 'b'], 'محمود مدحت رمضان': ['غايب من غير إذن', 'r'], 'محمد عبد الله عبد الحليم': ['فاتته · جه 8:22', 'a'], 'عبد الرحمن جمال عبد العظيم': ['غايب من غير إذن', 'r'], 'محمود وليد سلطان': ['مرضي', 'b'], 'عمر عوض محمد': ['فاتته · جه 7:58', 'a'], 'مروان سيد فخري': ['انصرف بدري 10:34', 'r'], 'أحمد حسين عبد العال': ['غيّر ورديته', 'b'] };
    const C = { g: ['#E8F3EC', '#1F6A34'], a: ['#FDF0DC', '#8A4500'], r: ['#FBE9E7', '#A11E14'], b: ['#E6EEF8', '#1D4E89'] };
    const rows = L.map(([name, job], i) => { const s = S[name] || ['حاضر', 'g']; return { no: i + 1, name, job, st: s[0], bg: C[s[1]][0], fg: C[s[1]][1], open: () => this.go({ person: name }) }; });
    return { title: 'عربية ' + b, sub: L.length + ' في كشف العربية · الأسامي والشغل من الكشف', rows };
  }
  cardFor(n) {
    const C = { g: ['#E8F3EC','#1F6A34'], a: ['#FDF0DC','#8A4500'], r: ['#FBE9E7','#A11E14'], b: ['#E6EEF8','#1D4E89'], n: ['#EFEDE7','#3D3C38'] };
    const base = { code: 'لسه مفيش كشف لعربيته', job: 'عامل', place: '', bus: 'عربية', shift: 'السادة 7:30', st: 'جوه المصنع', stc: 'g', week: 'ححححححح', present: '14 من 14 يوم', late: 'ولا مرة', absent: 'ولا يوم', perms: 'ولا إذن', streak: 0, brk: '30 من 60 دقيقة', pray: '1 من 2', rest: '', early: 'ولا مرة', ot: 'مفيش', ent: 21, absYear: '0 يوم', dedDays: 0, hired: '3/2022', svc: '4 سنين خدمة', sup: 'محمود سلومة (رئيس الوردية)', mgr: 'م. أحمد قطب (مدير الإنتاج)',
      annual: 'اتاخد 6 · باقي 15', casual: 'اتاخد 1 · باقي 6', sick: 'مفيش', monthLeave: 'مفيش', nextLeave: 'مفيش', pens: [], notes: 'مفيش ملاحظات.' };
    const P = {
      'محمد عبد الله عبد الحليم': { ot: '6 ساعات', hired: '8/2016', svc: '10 سنين خدمة', ent: 30, sup: 'محمود عبد الحليم (مشرف المعاجن)', code: 'كشف الشيخ مصطفى · رقم 13', job: 'طحن سكر', place: 'سادة 2 · S2', bus: 'عربية الشيخ مصطفى', st: 'جوه المصنع من 8:22 · جه لوحده (فاتته العربية)', stc: 'a', week: 'حمحغممم', present: '13 من 14 يوم', late: '4 مرات · 156 د اتخصمت', absent: 'يوم (5/12 بلّغ)', perms: 'إذن واحد · علاج', streak: 3, annual: 'اتاخد 9 · باقي 21', monthLeave: 'يوم عارضة 5/12', casual: 'اتاخد 3 · باقي 4', nextLeave: 'سنوية 28–30 ديسمبر · متوافق عليها', pens: [{ d: '24/11', t: 'لفت نظر', why: 'تأخير 3 أيام ورا بعض' }], notes: 'اتنقل من سادة 1 لسادة 2 في 1/11.' },
      'عمر عوض محمد': { brk: '72 من 60 · زاد 12 د تتحسب تأخير', pray: '2 من 2', code: 'كشف سمير رجب · رقم 8', job: 'مخزن', place: 'المخازن · WH', bus: 'عربية سمير رجب', st: 'جوه المصنع من 7:58 · جه لوحده (ظرف شخصي)', stc: 'a', week: 'حححمححم', present: '14 من 14 يوم', late: '3 مرات · 71 د اتخصمت', perms: '2 · شراء أكل', streak: 2, annual: 'اتاخد 4 · باقي 17', nextLeave: 'طلب 5 أيام مستني محمد عبد اللطيف (مدير المخازن)' },
      'حسام الدين قنديل': { rest: '15 د · دوخة · وافق المشرف 9:40', code: 'كشف الحي السادس · رقم 5', job: 'مسؤول غرفة التوزين', place: 'غرفة التوزين · PREP', sup: 'محمود عبد الحليم (مشرف المعاجن)', bus: 'عربية الحي السادس', st: 'جوه المصنع من 7:51 · فاتته العربية', stc: 'a', week: 'ححححححم', late: 'مرة واحدة · 21 د اتخصمت' },
      'محمود مدحت رمضان': { absYear: '6 أيام', dedDays: 1, hired: '5/2025', svc: 'السنة الأولى', ent: 15, annual: 'اتاخد 2 · باقي 13', code: 'كشف الشيخ مصطفى · رقم 10', job: 'قادوس + رصاص + سير', place: 'سادة 2 · S2', bus: 'عربية الشيخ مصطفى', st: 'غايب النهارده من غير إذن · ما ركبش العربية', stc: 'r', week: 'حححغححغ', present: '12 من 14 يوم', absent: 'يومين من غير إذن', pens: [{ d: '9/12', t: 'خصم يوم', why: 'غياب من غير إذن' }] },
      'ايمان ماجد محمود': { st: 'متوقفة عن الحضور من 21/12 · مش بتتحسب غياب', stc: 'b', week: 'ححغغغغ', notes: 'متوقفة عن الحضور بتأكيد المالك (24 ديسمبر). لو رجعت، الأمن بيسجل «رجع للشغل».' },
      'سما شعبان جمعه': { st: 'متوقفة عن الحضور من 21/12 · مش بتتحسب غياب', stc: 'b', week: 'ححغغغغ', notes: 'متوقفة عن الحضور بتأكيد المالك (24 ديسمبر). لو رجعت، الأمن بيسجل «رجع للشغل».' },
      'عبد الرحمن جمال عبد العظيم': { absYear: '4 أيام', dedDays: 1, code: 'كشف سمير رجب · رقم 6', job: 'تغليف', place: 'صالة التعبئة · PK', bus: 'عربية سمير رجب', st: 'غايب النهارده من غير إذن', stc: 'r', week: 'غحححححغ', present: '12 من 14 يوم', absent: 'يومين من غير إذن', pens: [{ d: '10/12', t: 'خصم يوم', why: 'غياب من غير إذن' }] },
      'محمود سلامة': { code: 'كشف الحي السادس · رقم 7', job: 'مساعد عجان (ويفر وسادة)', place: 'سادة 1 · S1 النهارده (مش متثبت على خط)', sup: 'محمود عبد الحليم (مشرف المعاجن)', bus: 'عربية الحي السادس', st: 'غايب النهارده من غير إذن · تليفونه مقفول', stc: 'r', week: 'حححححغ', present: '13 من 14 يوم', absent: 'يوم من غير إذن' },
      'كرم سيد': { mgr: 'محمد مصطفى (مدير الحسابات)', sup: 'محمد مصطفى (مدير الحسابات)', code: 'E-0007', job: 'محاسب الموردين', place: 'الحسابات · FIN', bus: 'جاي لوحده', st: 'إجازة عارضة النهارده (مستنية محمد مصطفى، وبعده الموارد البشرية والمدير العام)', stc: 'b', week: 'حححححج', monthLeave: 'يوم عارضة النهارده', casual: 'اتاخد 5 · باقي 2', annual: 'اتاخد 11 · باقي 10' },
      'محمود وليد سلطان': { code: 'كشف سمير رجب · رقم 7', job: 'مخزن', place: 'المخازن · WH', bus: 'عربية سمير رجب', st: 'إجازة مرضي · هيجيب الشهادة', stc: 'b', week: 'ححححححج', monthLeave: 'يوم مرضي النهارده', sick: '3 أيام (بشهادة)' },
      'مروان سيد فخري': { early: 'مرة · النهارده', code: 'كشف الروبي · رقم 10', job: 'تقفيل كراتين + تعبئة', place: 'الويفر · WF', bus: 'عربية الروبي', shift: 'الويفر 7:00', st: 'انصرف بدري 10:34 من غير إذن', stc: 'r', pens: [{ d: '16/12', t: 'مستني قرار', why: 'انصراف بدري من غير إذن' }] },
      'أحمد حسين عبد العال': { brk: '45 من 60 · في البريك دلوقتي', code: 'كشف الروبي · رقم 9', job: 'نظافة ساحة', place: 'الساحة', bus: 'عربية الروبي', st: 'جوه المصنع من 7:24 · غيّر ورديته للسادة 7:30 · في البريك 10:30–11:00', stc: 'b', notes: 'تغيير وردية النهارده مستني تأكيد المشرف.' }
    };
    const R = this.findR(n);
    const c = { ...base, ...(R ? { code: 'كشف ' + R.bus + ' · رقم ' + R.no, job: R.job, place: '', bus: 'عربية ' + R.bus, shift: (R.bus === 'الروبي' || R.bus === 'إبراهيم') ? 'الويفر 7:00' : R.bus === 'إدارة ومهندسين' ? 'مواعيد الإدارة' : 'السادة 7:30', ...rosterBoss(n, R) } : {}), ...(P[n] || {}), name: n };
    const wd = ['8','9','10','12','13','14','15','16'].slice(-c.week.length);
    const wc = { 'ح': C.g, 'م': C.a, 'غ': C.r, 'ج': C.b };
    c.week = c.week.slice(-6).split('').map((k, i) => ({ k, d: wd[i], bg: (wc[k] || C.n)[0], fg: (wc[k] || C.n)[1] }));
    c.stBg = C[c.stc][0]; c.stFg = C[c.stc][1];
    c.streakOn = c.streak >= 3; c.restOn = !!c.rest; c.brkColor = /زاد/.test(c.brk) ? '#A11E14' : '#1B1B18'; c.noPens = !c.pens.length;
    return c;
  }
  go(next) { const s = this.state; this.setState({ ...next, askOut: false, hist: s.hist.concat([{ tab: s.tab, shift: s.shift, gf: s.gf, person: s.person, bus: s.bus }]) }); }
  back() { const h = this.state.hist; if (!h.length) return; this.setState({ ...h[h.length - 1], hist: h.slice(0, -1), askOut: false }); }
  home() { this.setState({ tab: 'today', gf: 'all', shift: 'day', person: null, bus: null, lvToast: '', hist: [], askOut: false }); }
  lvVals() {
    const s = this.state, wait = s.lvs.filter((r) => lvWaits(r) && r.steps[r.at] === 'GM'), way = s.lvs.filter((r) => wait.indexOf(r) < 0), going = way.filter(lvWaits).length;
    const decide = (n, text, ev) => this.setState({ lvs: s.lvs.map((r) => r.id === n.id ? n : r), lvPrev: s.lvs, lvRej: 0, lvToast: text + ' · ' + ev.code + ' ← ' + ev.to });
    const others = (r) => s.lvs.filter((x) => x.who === r.who && x.id !== r.id && !x.no);
    return {
      lvIn: wait.map((r) => lvCard(this, r, lvP(r.who), others(r), 'GM', null, decide)),
      lvHead: wait.length ? 'إجازات مستنية موافقتك النهائية (' + wait.length + ')' : 'مفيش إجازات مستنية موافقتك', lvHeadFg: wait.length ? '#8A4500' : '#1F6A34',
      lvAct: wait.length ? 'إجازات مستنية موافقتك النهائية: ' + wait.map((r) => r.name).join('، ') + '. الكروت فوق في أول الصفحة.' : '',
      lvOpen: s.lvOpen, lvToggle: () => this.setState({ lvOpen: !s.lvOpen }), lvWayLabel: s.lvOpen ? 'اقفل باقي الطلبات' : 'باقي الطلبات · في الطريق ليك ' + going + ' · خلصانة ' + (way.length - going),
      lvWay: way.map((r) => lvCard(this, r, null, [], '', null, null)),
      lvToast: s.lvToast, lvUndo: () => this.setState({ lvs: s.lvPrev, lvPrev: null, lvToast: '' })
    };
  }
  renderVals() {
    const tab = this.state.tab, gf = this.state.gf, shift = this.state.shift;
    const day = shift === 'day'; const pv = !!this.state.person; const bv = !!this.state.bus && !pv; const open = (n) => () => this.go({ person: n });
    const shifts = [['day','نهار'],['night','ليل']].map(([id, label]) => ({ label, on: shift === id,
      bg: shift === id ? '#FFFFFF' : 'transparent', fg: shift === id ? '#0E6B63' : '#5F5E58', pick: () => this.go({ shift: id, person: null, bus: null }) }));
    const tabDefs = [['today','النهارده'],['late','التأخير والغياب'],['gate','البوابة'],['month','الشهر']];
    const tabs = tabDefs.map(([id, label]) => ({ label, on: tab === id, bg: tab === id ? '#0E6B63' : 'transparent', fg: tab === id ? '#FFFFFF' : '#3D3C38', pick: () => this.go({ tab: id, person: null, bus: null }) }));
    const ok = { bg: '#E8F3EC', fg: '#1F6A34' }, mid = { bg: '#E6F0EF', fg: '#0B5A53' }, red = { bg: '#FBE9E7', fg: '#A11E14' }, amber = { bg: '#FDF0DC', fg: '#8A4500' }, grey = { bg: '#EFEDE7', fg: '#3D3C38' };
    const busRaw = [
      ['إبراهيم', 'بلتان · ويفر', '6:35', 8, 8, '', '6:45'],
      ['الروبي', 'الفيوم · ويفر', '6:43', 18, 18, '', '6:45'],
      ['الشيخ مصطفى', 'الفيوم · سادة', '7:08', 16, 18, 'إيمان ماجد وسما شعبان متوقفتين عن الحضور (مش محسوبين) · محمود مدحت رمضان غايب · محمد عبد الله عبد الحليم فاتته العربية ووصل 8:22', '7:15'],
      ['ابشواي بنات', 'الفيوم · سادة', '7:11', 15, 15, '', '7:15'],
      ['الحي السادس', 'أكتوبر · سادة', '7:14', 14, 16, 'محمود سلامة غايب من غير إذن · حسام الدين قنديل فاتته العربية', '7:15'],
      ['الحي الـ 12', 'أكتوبر · سادة', '7:18', 14, 14, '', '7:15'],
      ['سمير رجب', 'الفيوم · سادة', '7:43', 13, 16, 'عبد الرحمن جمال عبد العظيم غايب · محمود وليد سلطان مرضي · عمر عوض محمد فاتته العربية', '7:15'],
      ['إدارة ومهندسين', 'بيجوا لوحدهم', '', 10, 11, 'كرم سيد عارضة', '']
    ];
    const toMin = (t) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
    const buses = busRaw.map(([name, from, time, present, expected, note, due]) => {
      let st, c;
      if (!time) { st = 'كل واحد بوقته'; c = grey; }
      else { const d = toMin(time) - toMin(due);
        if (d <= 0) { st = 'وصلت ' + time + ' في المعاد'; c = ok; }
        else if (d <= 5) { st = 'وصلت ' + time + ' في السماح'; c = mid; }
        else { st = 'وصلت ' + time + ' · متأخرة ' + d + ' د'; c = red; } }
      return { name, from, present, expected, note, hasList: !!this.roster()[name], open: () => this.go({ bus: name }), status: st, bg: c.bg, fg: c.fg, countColor: present < expected ? '#A11E14' : '#1B1B18' };
    });
    const areaRaw = [
      ['سادة 1','S1',23,24,'محمود سلامة غايب'],
      ['سادة 2','S2',21,22,'محمود مدحت رمضان غايب · محمد عبد الله عبد الحليم وصل 8:22'],
      ['الويفر','WF',24,24,''],
      ['صالة التعبئة','PK',24,25,'عبد الرحمن جمال عبد العظيم غايب · غير 11 من البراء'],
      ['التحضير والمخازن','PREP · WH',7,8,'محمود وليد سلطان مرضي'],
      ['الصيانة والورشة','MNT · WS',6,6,''],
      ['الإدارة والمكاتب','GM · HRM · FIN',2,3,'كرم سيد عارضة']
    ];
    const areas = areaRaw.map(([name, code, present, expected, note]) => {
      const full = present >= expected, bad = expected - present >= 2;
      return { name, code, present, expected, note, pct: Math.round(present / expected * 100) + '%',
        bar: full ? '#0E6B63' : (bad ? '#C9372C' : '#E08A1E'), color: full ? '#1B1B18' : (bad ? '#A11E14' : '#8A4500') };
    });
    const absent = [
      { name: 'محمود مدحت رمضان', role: 'قادوس + رصاص + سير', bus: 'عربية الشيخ مصطفى', detail: 'ما ركبش العربية · اتعلّم غياب · المشرف اتبلغ', status: 'من غير إذن', ...red },
      { name: 'عبد الرحمن جمال عبد العظيم', role: 'تغليف', bus: 'عربية سمير رجب', detail: 'ما ركبش العربية · تاني مرة الشهر ده', status: 'من غير إذن', ...red },
      { name: 'محمود سلامة', role: 'مساعد عجان (ويفر وسادة)', bus: 'عربية الحي السادس', detail: 'ما ركبش العربية · تليفونه مقفول', status: 'من غير إذن', ...red },
      { name: 'كرم سيد', role: 'محاسب الموردين', bus: 'جاي لوحده', detail: 'بلّغ 7:05 · طلب عارضة مستني محمد مصطفى', status: 'عارضة', ...amber },
      { name: 'محمود وليد سلطان', role: 'مخزن', bus: 'عربية سمير رجب', detail: 'بلّغ 6:20 · هيجيب الشهادة', status: 'مرضي', ...grey }
    ];
    absent.forEach((p) => { p.open = open(p.name); });
    const late = [
      ['محمد عبد الله عبد الحليم','طحن سكر · عربية الشيخ مصطفى · السبب: فاتته العربية','8:22',52,'تالت يوم تأخير ورا بعض · عليه جزا حسب اللايحة'],
      ['عمر عوض محمد','مخزن · عربية سمير رجب · السبب: ظرف شخصي','7:58',28,'تاني يوم ورا بعض · لو اتأخر بكرة ياخد جزا'],
      ['حسام الدين قنديل','مسؤول غرفة التوزين · عربية الحي السادس · السبب: فاتته العربية','7:51',21,'أول مرة']
    ].map(([name, role, time, mins, rep]) => ({ name, role, time, mins, rep,
      open: open(name), minColor: mins >= 30 ? '#A11E14' : '#8A4500', repColor: /جزا/.test(rep) ? '#A11E14' : '#5F5E58' }));
    const K = {
      bus: { kind: 'عربية عمال', bg: '#E8F3EC', fg: '#1F6A34', t: 'b' },
      busLate: { kind: 'عربية متأخرة', bg: '#FBE9E7', fg: '#A11E14', t: 'b' },
      temp: { kind: 'البراء', bg: '#F0E9F7', fg: '#5B2D86', t: 'b' },
      lateIn: { kind: 'حضور متأخر', bg: '#FDF0DC', fg: '#8A4500', t: 'w' },
      out: { kind: 'خروج بإذن', bg: '#E6EEF8', fg: '#1D4E89', t: 'w' },
      early: { kind: 'انصراف بدري', bg: '#FBE9E7', fg: '#A11E14', t: 'w' },
      vis: { kind: 'زائر', bg: '#F0E9F7', fg: '#5B2D86', t: 'v' },
      car: { kind: 'نقل', bg: '#EFEDE7', fg: '#3D3C38', t: 'c' }
    };
    const gateAll = [
      ['10:41', K.car, 'GATE-T1 · دخول', 'عربية سكر · ع ن ط 4821', 'توريد خامة · 20 طن · رايحة مخزن الخامات'],
      ['10:34', K.early, 'GATE-P', 'مروان سيد فخري · تقفيل كراتين + تعبئة', 'انصراف بدري من غير إذن · رئيسه والـ HR اتبلغوا'],
      ['10:32', K.out, 'GATE-P', 'سيد عبد اللطيف · عامل تعبئة', 'إذن ربع ساعة · شراء أكل · رجع 10:44'],
      ['10:30', K.out, 'GATE-P', 'خالد مجدي · فني ميكانيكا', 'إذن نص ساعة · علاج · يرجع 11:00'],
      ['10:22', K.vis, 'GATE-P · دخول', 'م. طارق · مندوب مورد الفيلم', 'فرد واحد · رايح للمشتريات · لسه جوه'],
      ['9:40', K.car, 'GATE-T2 · خروج', 'تريلا منتج تام · ق ب ل 7390', 'تحميل منتج تام · إذن خروج متسجل'],
      ['8:22', K.lateIn, 'GATE-P', 'محمد عبد الله عبد الحليم · طحن سكر', 'جه لوحده · متأخر 52 دقيقة'],
      ['7:58', K.lateIn, 'GATE-P', 'عمر عوض محمد · مخزن', 'جه لوحده · متأخر 28 دقيقة'],
      ['7:43', K.busLate, 'GATE-P', 'عربية سمير رجب · الفيوم', '13 من 16 · متأخرة 28 دقيقة · خصم 325 ج'],
      ['7:05', K.temp, 'GATE-P', 'عمالة مكتب البراء', '11 من 11 · 3 نظافة · 6 جداد اتسجلوا بالبطاقة'],
      ['7:18', K.bus, 'GATE-P', 'عربية الحي الـ 12', '13 من 13 · في السماح (ميعادها 7:15)'],
      ['7:08–7:14', K.bus, 'GATE-P', '3 عربيات سادة في المعاد', 'الشيخ مصطفى، ابشواي بنات، الحي السادس'],
      ['6:35–6:43', K.bus, 'GATE-P', 'عربيتين الويفر في المعاد', 'إبراهيم (بلتان)، الروبي'],
    ];
    const gateRows = gateAll.filter(r => gf === 'all' || r[1].t === gf).map(([time, k, gate, title, detail]) => ({ time, kind: k.kind, bg: k.bg, fg: k.fg, gate, title, detail }));
    const filters = [['all','الكل'],['b','عربيات العمال'],['w','الأفراد'],['v','الزوار'],['c','النقل']].map(([id, label]) => ({ label, on: gf === id,
      bg: gf === id ? '#0E6B63' : '#FFFFFF', fg: gf === id ? '#FFFFFF' : '#3D3C38', border: gf === id ? '#0E6B63' : '#D9D7D0', pick: () => this.go({ gf: id }) }));
    const dv = [[1,95],[2,96],[3,94],[5,88],[6,95],[7,96],[8,95],[9,94],[10,93],[12,89],[13,94],[14,95],[15,94],[16,96]];
    const sat = { 5: 1, 12: 1 };
    const days = dv.map(([d, v]) => ({ day: d, h: Math.round((v - 70) / 30 * 130) + 'px', bg: sat[d] ? '#E08A1E' : (d === 16 ? '#9FC7C2' : '#0E6B63') }));
    const daysLabel = 'نسبة الحضور: ' + dv.map(([d, v]) => d + ' ديسمبر ' + v + '%').join('، ');
    const watch = [
      { name: 'عربية سمير رجب', role: 'الفيوم · 16 فرد', stat: '4 تأخير · 41 د · 1,025 ج' },
      { name: 'محمد عبد الله عبد الحليم', role: 'عامل سادة 2', stat: '4 تأخير · 156 د' },
      { name: 'عبد الرحمن جمال عبد العظيم', role: 'عامل تعبئة', stat: 'يومين غياب' },
      { name: 'عمر عوض محمد', role: 'عامل تعبئة', stat: '3 تأخير · 71 د' }
    ];
    return { ...this.lvVals(), shifts, isDay: day, isNight: !day, tabs, isToday: day && !pv && !bv && tab === 'today', isLate: day && !pv && !bv && tab === 'late', isGate: day && !pv && !bv && tab === 'gate', isMonth: day && !pv && !bv && tab === 'month', isBus: day && bv, busV: bv ? this.busView(this.state.bus) : null, isCard: day && pv, card: pv ? this.cardFor(this.state.person) : null,
      goLate: () => this.go({ tab: 'late' }), goBack: () => this.back(),
      isOut: this.state.out, inApp: !this.state.out, backTo: '', backAria: 'رجوع خطوة',
      backOff: !this.state.hist.length ? 'true' : 'false', backBd: !this.state.hist.length ? '#E3E1DA' : '#D9D7D0', backBg: !this.state.hist.length ? '#F4F3EF' : '#FFFFFF', backFg: !this.state.hist.length ? '#77756D' : '#1B1B18',
      homeOff: !this.state.hist.length ? 'true' : 'false', homeBd: !this.state.hist.length ? '#E3E1DA' : '#D9D7D0', homeBg: !this.state.hist.length ? '#F4F3EF' : '#FFFFFF', homeFg: !this.state.hist.length ? '#77756D' : '#1B1B18',
      exitAsk: this.state.askOut, askExit: () => this.setState({ askOut: true }), exitNo: () => this.setState({ askOut: false }), comeIn: () => this.setState({ out: false }),
      navHome: () => this.home(), logout: () => { this.home(); this.setState({ out: true }); }, buses, areas, absent, late, gateRows, filters, days, daysLabel, watch };
  }
}

AppRuntime.mount(AttendanceDashboard, {});

})();
