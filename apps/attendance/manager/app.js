/* لوحة حضور مدير الإدارة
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
// عمال الإنتاج اللي عندهم طلبات في العرض ده
var LV_WRK = {
  W1: { name: 'ابتسام شريف السيد', job: 'تعبئة + تقفيل علب', k: 'wrk', f: true, up: ['FN', 'QT'], svc: 48, ann: 17 },
  W2: { name: 'محمد احمد سيد', job: 'تعبئة + سير + تقفيل علب', k: 'wrk', up: ['SH', 'QT'], svc: 30, ann: 9 }
};
var LV_MGRS = { QT: 'PRD-2-MGR · إدارة الإنتاج', PL: 'PLN-2-MGR', HD: 'QCA-2-MGR', MT: 'MNT-2-MGR', WH: 'WHS-2-MGR', PU: 'PUR-2-MGR', SA: 'SAL-2-MGR', MM: 'FIN-2-MGR', HR: 'HRM-2-MGR' };
function lvP(id) { return LV_WRK[id] ? Object.assign({ id: id }, LV_WRK[id]) : lvPerson(id); }
function lvDemo(id, who, type, start, days, at, sub, hist) { var p = lvP(who), steps = lvSteps(p, '', type, days); return { id: id, who: who, name: p.name, job: p.job, type: type, start: start, days: days, sub: sub, steps: steps, at: at, no: '', by: LV_WRK[who] ? p.up[0] : who, acts: steps.slice(0, at), hist: hist }; }
// ===== إذن الانصراف (المالك 25 ديسمبر 2026) · الجزء ده نفسه بالحرف في تطبيق العجان وتطبيق مدير الإنتاج ولوحة مدير الإدارة =====
// العجانين والمشرفين والمهندسين لازم يطلبوا إذن قبل ما يمشوا بدري. الموافقة بتقف عند مدير الإدارة، وبعدها التأشيرة بتظهر عند الأمن.
// العامل كمان لازم له تأشيرة (المالك 26 ديسمبر): المشرف أو المهندس بيطلبها له من تطبيقه، ومدير إدارته بيوافق
// مديرين الإدارات (م. أحمد قطب، هدير خالد، م. محمد عطية وباقي المديرين) مش محتاجين إذن
// الطلب: { id, k: كود الشخص أو اسم العامل, up: [رؤساء العامل بالكود، آخرهم مدير الإدارة], name, job, from: ساعة الانصراف بالدقايق, reason, reqBy, approver, st, at, rej }
var XP_WAIT = 'مستني الموافقة', XP_OK = 'اعتمد', XP_NO = 'اترفض', XP_OFF = 'اتلغى';
var XP_WF = ['AK', 'AD', 'SH', 'EM', 'HM']; // ورديتهم ويفر 7 لـ 7، والباقي 7:30 لـ 7:30
var XP_WHY = ['ظرف عائلي', 'ميعاد دكتور', 'تعبان', 'مصلحة حكومية', 'سبب تاني'], XP_REJ = ['ضغط شغل', 'مفيش بديل', 'يمشي في ميعاد تاني', 'يمشي آخر الوردية'];
var XF0 = { g: 0, part: -1, who: '', from: -1, reason: '', note: '', err: '' };
function xpNeeds(c) { var p = LV_STAFF[c]; return !!p && (p.k === 'mix' || (p.k === 'stf' && /مهندس|مشرف|رئيس وردية|نائب مدير/.test(p.job))); }
function xpUp(r) { return r.up || LV_STAFF[r.k].up; }
function xpMgr(r) { var u = xpUp(typeof r === 'string' ? { k: r } : r); return u[u.length - 1]; }
function xpClr(f) { return Object.assign({}, XF0, { g: f.g, part: f.part, who: f.who }); }
function xpShift(c) { return XP_WF.indexOf(c) >= 0 ? [420, 1140] : [450, 1170]; }
function xpHm(m) { var h = Math.floor(m / 60), x = m % 60; return (h % 12 || 12) + ':' + (x < 10 ? '0' : '') + x + (h < 12 ? ' ص' : ' م'); }
// برة الوردية (تجربة بالليل مثلاً) بنعتبر الساعة 10:40 الصبح، زي خطة النهارده
function xpNow(sh) { var d = new Date(), n = d.getHours() * 60 + d.getMinutes(); return n >= sh[0] && n < sh[1] ? n : 640; }
function xpLive(r) { return r.st === XP_WAIT || r.st === XP_OK; }
function xpEv(r) {
  // العامل مالوش تطبيق، فالرد بيرجع للي طلب له
  var boss = xpUp(r)[0], mgr = xpMgr(r), back = r.up ? r.reqBy + ' (يبلّغ ' + r.name + ')' : r.name;
  return r.st === XP_OK ? { code: 'EVT-ATT-XOK', to: back + '، الأمن (رجب حامد)، الموارد البشرية (ياسمين أشرف)' }
    : r.st === XP_NO ? { code: 'EVT-ATT-XNO', to: back } : { code: 'EVT-ATT-XRQ', to: (boss === mgr || LV_STAFF[boss].name === r.reqBy ? '' : lvMan(boss) + '، ') + lvMan(mgr) };
}
function xpDemo() {
  return [[{ name: 'زياد رضا كمال', job: 'عامل معجن' }, 1020, 'ظرف عائلي', XP_WAIT, '10:15'], [{ name: 'أمير تامر كمال', job: 'عامل معجن' }, 840, 'علاج', XP_OK, '9:55'],
    ['AK', 900, 'ميعاد دكتور', XP_OK, '9:20'], ['MH', 960, 'ظرف عائلي', XP_WAIT, '10:05'], ['AD', 780, 'ظرف شخصي', XP_NO, '9:40', 'ضغط شغل']].map(function (x, i) {
    var w = typeof x[0] !== 'string', p = w ? x[0] : LV_STAFF[x[0]], r = { id: i + 1, k: w ? p.name : x[0], name: p.name, job: p.job, from: x[1], reason: x[2], reqBy: w ? LV_STAFF.MH.name : p.name, approver: LV_STAFF.QT.name, st: x[3], at: x[4], rej: x[5] || '' };
    if (w) r.up = ['MH', 'QT'];
    return r;
  });
}
// العامل جاهز للاختيار: sh = ورديته، no = ليه مينفعش يتطلب له دلوقتي
function xpWorker(p, sh, no) { return { k: p.name, name: p.name, job: p.job, up: p.up, sh: sh, no: no }; }
// شاشة الطلب: o = { me, list, shift, workers: [عمال] أو [{ name, list }] متقسمين على مواقع، send(الطلبات الجديدة, النص, الحدث) }
function xpForm(self, o) {
  var f = self.state.xf, me = LV_STAFF[o.me], ws = o.workers || [], split = !!ws[0] && !!ws[0].list, wk = f.g === 1 && ws.length > 0, wl = !wk ? [] : split ? (ws[f.part] || { list: [] }).list : ws;
  var p = wk ? wl.filter(function (x) { return x.k === f.who; })[0] : { k: o.me, name: me.name, job: me.job, sh: o.shift || xpShift(o.me) };
  var need = xpNeeds(o.me), sh = p ? p.sh : [450, 1170], now = xpNow(sh), set = function (x) { self.setState({ xf: Object.assign({}, self.state.xf, { err: '' }, x) }); };
  var mine = o.list.filter(function (r) { return p && r.k === p.k; }), live = mine.filter(xpLive)[0], last = mine[mine.length - 1];
  var other = f.reason === 'سبب تاني', bad = p && p.no ? p.no : f.from < 0 ? '' : f.from < now - 5 ? 'الساعة دي عدّت' : f.from >= sh[1] ? 'ده ميعاد ' + (wk ? 'انصرافه' : 'انصرافك') + ' العادي (' + xpHm(sh[1]) + ')، مش محتاج إذن' : '';
  var step = function (d) { return function () { var b = f.from < 0 ? now : f.from, n = d > 0 ? Math.floor(b / 15) * 15 + 15 : Math.ceil(b / 15) * 15 - 15; set({ from: Math.max(now, Math.min(sh[1], n)) }); }; };
  var miss = [f.from < 0 && 'الساعة', !f.reason && 'السبب', other && !f.note.trim() && 'تفاصيل السبب'].filter(Boolean), card = live || (last && last.st === XP_NO ? last : null);
  var mgr = need && p ? LV_STAFF[xpMgr(p)].name : '';
  return {
    need: need, many: need && ws.length > 0, open: need && !!p && !live, has: !!card,
    groups: ['لنفسي', 'لعامل'].map(function (n, i) { return Object.assign({ name: n, pick: function () { set(Object.assign({}, XF0, { g: i })); } }, sel(f.g === i)); }),
    split: wk && split, parts: split ? ws.map(function (x, i) { return Object.assign({ name: x.name, pick: function () { set(Object.assign({}, XF0, { g: 1, part: i })); } }, sel(f.part === i)); }) : [],
    pickW: wl.length > 0, people: wl.map(function (x) { return Object.assign({ name: x.name + ' · ' + x.job, pick: function () { set(Object.assign({}, XF0, { g: 1, part: f.part, who: x.k })); } }, sel(f.who === x.k)); }),
    q: wk ? 'هيمشي الساعة كام؟' : 'هتمشي الساعة كام؟',
    intro: wk ? 'العامل اللي محتاج يمشي قبل آخر الوردية بتطلب له الإذن من هنا الأول. من غيره الأمن بيسجلها «انصراف بدون إذن رئيسه».' : 'لو محتاج تمشي قبل آخر الوردية لازم تطلب إذن من هنا الأول. من غيره الأمن بيسجلها «انصراف بدون إذن رئيسه».',
    title: !card ? '' : card.st === XP_OK ? 'تأشيرة انصراف' : wk ? 'طلب النهارده' : 'طلبك النهارده', what: card ? (wk ? card.name + ' · ' : '') + 'الساعة ' + xpHm(card.from) + ' · ' + card.reason : '',
    state: !card ? '' : card.st === XP_OK ? 'اعتمد · ' + card.approver : card.st === XP_NO ? 'اترفض · ' + card.rej : 'مستني موافقة ' + card.approver,
    tip: !card ? '' : card.st === XP_OK ? wk ? 'التأشيرة ظهرت عند الأمن. بلّغ العامل يعدّي على البوابة، والأمن هيأكد انصرافه.' : 'التأشيرة ظهرت عند الأمن. عدّي على البوابة، والأمن هيأكد انصرافك.' : (wk ? 'لو مشي' : 'لو مشيت') + ' دلوقتي الأمن هيسجلها «انصراف بدون إذن رئيسه».',
    bg: !card ? '' : card.st === XP_OK ? '#E8F3EC' : card.st === XP_NO ? '#FBE6E3' : '#FDF0DC', fg: !card ? '' : card.st === XP_OK ? '#1F6A34' : card.st === XP_NO ? '#A11E14' : '#8A4500',
    canOff: !!live && (!wk || live.reqBy === me.name), offName: wk ? 'الغي الطلب، مش هيمشي بدري' : 'الغي الطلب، مش همشي بدري', off: function () { var n = Object.assign({}, live, { st: XP_OFF }); o.send(o.list.map(function (r) { return r.id === n.id ? n : r; }), 'إذن الانصراف الساعة ' + xpHm(n.from) + ' اتلغى · ' + n.name, { code: 'EVT-ATT-XRQ', to: xpEv(n).to + (live.st === XP_OK ? '، الأمن (رجب حامد)' : '') }); },
    times: [['دلوقتي', 0], ['بعد ساعة', 60], ['بعد ساعتين', 120]].map(function (t) { var v = now + t[1]; return Object.assign({ name: t[0], pick: function () { set({ from: v }); } }, sel(f.from === v)); }),
    at: f.from < 0 ? 'اختار الساعة' : xpHm(f.from), plus: step(1), minus: step(-1),
    whys: XP_WHY.map(function (w) { return Object.assign({ name: w, pick: function () { set({ reason: w }); } }, sel(f.reason === w)); }),
    other: other, note: f.note, setNote: function (e) { set({ note: e.target.value }); },
    bad: bad, err: f.err, btn: bad ? 'الطلب مش مستوفي الشروط' : 'ابعت طلب الإذن', btnBg: bad ? '#6F6D66' : '#0E6B63',
    path: 'الطلب بيروح لـ ' + mgr + '، وموافقته نهائية. بعدها التأشيرة بتظهر عند الأمن.',
    send: function () {
      if (bad) { set({ err: 'مايتبعتش: ' + bad }); return; }
      if (miss.length) { set({ err: 'ناقص: ' + miss.join(' و') }); return; }
      var r = { id: Date.now(), k: p.k, name: p.name, job: p.job, from: f.from, reason: other ? f.note.trim() : f.reason, reqBy: me.name, approver: mgr, st: XP_WAIT, at: xpHm(new Date().getHours() * 60 + new Date().getMinutes()), rej: '' };
      if (wk) r.up = p.up;
      o.send(o.list.concat([r]), 'طلب إذن انصراف الساعة ' + xpHm(r.from) + ' · ' + r.name + ' · ' + r.reason, xpEv(r));
    }
  };
}
// كارت طلب عند المدير: act = الدور عليه · by = اسم اللي بيقرر
function xpCard(self, r, act, by, list, send) {
  var c = r.st === XP_OK ? ['#E8F3EC', '#1F6A34'] : r.st === XP_NO ? ['#FBE6E3', '#A11E14'] : r.st === XP_OFF ? ['#EFEDE7', '#5F5E58'] : ['#FDF0DC', '#8A4500'];
  var put = function (x, t) { var n = Object.assign({}, r, x, { approver: by }); send(list.map(function (y) { return y.id === r.id ? n : y; }), t + ' انصراف ' + r.name + ' الساعة ' + xpHm(r.from), xpEv(n)); };
  return {
    who: r.name, job: r.job, what: 'عايز يمشي الساعة ' + xpHm(r.from), why: 'السبب: ' + r.reason + ' · ' + (r.up ? 'طلبه له ' + r.reqBy + ' ' : 'اتطلب ') + r.at,
    state: act ? 'مستني موافقتك' : r.st === XP_WAIT ? 'مستني موافقة ' + r.approver : r.st === XP_OK ? 'اعتمد · ' + r.approver + ' · التأشيرة عند الأمن' : r.st === XP_NO ? 'اترفض · ' + r.rej : r.st,
    sbg: c[0], sfg: c[1], bd: act ? '#C26A00' : '#E3E1DA', open: act,
    ok: function () { put({ st: XP_OK }, 'اعتمد إذن'); }, no: function () { self.setState({ xpRej: self.state.xpRej === r.id ? 0 : r.id }); }, rejecting: act && self.state.xpRej === r.id,
    reasons: XP_REJ.map(function (w) { return { name: w, pick: function () { put({ st: XP_NO, rej: w }, 'اترفض إذن'); } }; })
  };
}
class AttendanceManagerBoard extends AppRuntime.View {
  constructor(p) { super(p); this.state = { person: null, hist: [], askOut: false, out: false, lv: false, xp: false, xps: xpDemo(), xpPrev: null, xf: XF0, xpRej: 0, me: 'QT', lf: LF0, lvRej: 0, lvToast: '', lvPrev: null,
    lvs: [lvDemo(1, 'W1', 'سنوية', lvNextDay(20), 5, 1, '', ['طلبتها فاطمة ناصر امبارح', 'فاطمة ناصر وافقت']),
      lvDemo(2, 'W2', 'سنوية', lvNextDay(8), 2, 1, '', ['طلبتها سهام عبد العاطي امبارح', 'سهام عبد العاطي وافقت']),
      lvDemo(3, 'AK', 'سنوية', lvNextDay(20), 3, 1, 'م. نبيل', ['طلب شخصي 8:10', 'م. إكرامي وافق 8:50']),
      lvDemo(4, 'RH', 'سنوية', lvNextDay(13), 2, 0, 'رجب أبو خليفة', ['طلب شخصي 9:00']),
      lvDemo(5, 'KS', 'عارضة', 0, 1, 0, '', ['طلب شخصي 7:05'])] }; }
  go(next) { const s = this.state; this.setState({ lvToast: '', ...next, askOut: false, hist: s.hist.concat([{ person: s.person, lv: s.lv, xp: s.xp, me: s.me }]) }); }
  back() { const h = this.state.hist; if (!h.length) return; this.setState({ ...h[h.length - 1], lvToast: '', hist: h.slice(0, -1), askOut: false }); }
  home() { this.setState({ person: null, lv: false, xp: false, me: 'QT', lvToast: '', hist: [], askOut: false }); }
  cardFor(n) {
    const C = { g: ['#E8F3EC','#1F6A34'], a: ['#FDF0DC','#8A4500'], r: ['#FBE9E7','#A11E14'], b: ['#E6EEF8','#1D4E89'], n: ['#EFEDE7','#3D3C38'] };
    const base = { code: 'لسه مفيش كشف لعربيته', job: 'عامل', place: '', bus: 'عربية', shift: 'السادة 7:30', st: 'جوه المصنع', stc: 'g', week: 'ححححححح', present: '14 من 14 يوم', late: 'ولا مرة', absent: 'ولا يوم', perms: 'ولا إذن', streak: 0, brk: '30 من 60 دقيقة', pray: '1 من 2', rest: '', early: 'ولا مرة', ot: 'مفيش', ent: 21, absYear: '0 يوم', dedDays: 0, hired: '3/2022', svc: '4 سنين خدمة', sup: 'محمود سلومة (رئيس الوردية)', mgr: 'م. أحمد قطب (مدير الإنتاج)',
      annual: 'اتاخد 6 · باقي 15', casual: 'اتاخد 1 · باقي 6', sick: 'مفيش', monthLeave: 'مفيش', nextLeave: 'مفيش', pens: [], notes: 'مفيش ملاحظات.' };
    const P = {
      'محمد عبد الله عبد الحليم': { ot: '6 ساعات', hired: '8/2016', svc: '10 سنين خدمة', ent: 30, sup: 'محمود عبد الحليم (مشرف المعاجن)', code: 'كشف الشيخ مصطفى · رقم 13', job: 'طحن سكر', place: 'سادة 2 · S2', bus: 'عربية الشيخ مصطفى', st: 'جوه المصنع من 8:22 · جه لوحده (فاتته العربية)', stc: 'a', week: 'حمحغممم', present: '13 من 14 يوم', late: '4 مرات · 156 د اتخصمت', absent: 'يوم (5/12 بلّغ)', perms: 'إذن واحد · علاج', streak: 3, annual: 'اتاخد 9 · باقي 21', monthLeave: 'يوم عارضة 5/12', casual: 'اتاخد 3 · باقي 4', nextLeave: 'سنوية 28–30 ديسمبر · متوافق عليها', pens: [{ d: '24/11', t: 'لفت نظر', why: 'تأخير 3 أيام ورا بعض' }], notes: 'اتنقل من سادة 1 لسادة 2 في 1/11.' },
      'ابتسام شريف السيد': { brk: '72 من 60 · زاد 12 د تتحسب تأخير', pray: '2 من 2', code: 'كشف ابشواي · رقم 5', job: 'تعبئة + تقفيل علب', place: 'صالة التعبئة · PK', bus: 'عربية ابشواي', st: 'جوه المصنع من 7:58 · جه لوحده (ظرف شخصي)', stc: 'a', week: 'حححمححم', present: '14 من 14 يوم', late: '3 مرات · 71 د اتخصمت', perms: '2 · شراء أكل', streak: 2, annual: 'اتاخد 4 · باقي 17', nextLeave: '' },
      'حسام الدين قنديل': { rest: '15 د · دوخة · وافق المشرف 9:40', code: 'كشف الحي السادس · رقم 5', job: 'مسؤول غرفة التوزين', place: 'غرفة التوزين · PREP', sup: 'محمود عبد الحليم (مشرف المعاجن)', bus: 'عربية الحي السادس', st: 'جوه المصنع من 7:51 · فاتته العربية', stc: 'a', week: 'ححححححم', late: 'مرة واحدة · 21 د اتخصمت' },
      'محمود مدحت رمضان': { absYear: '6 أيام', dedDays: 1, hired: '5/2025', svc: 'السنة الأولى', ent: 15, annual: 'اتاخد 2 · باقي 13', code: 'كشف الشيخ مصطفى · رقم 10', job: 'قادوس + رصاص + سير', place: 'سادة 2 · S2', bus: 'عربية الشيخ مصطفى', st: 'غايب النهارده من غير إذن · ما ركبش العربية', stc: 'r', week: 'حححغححغ', present: '12 من 14 يوم', absent: 'يومين من غير إذن', pens: [{ d: '9/12', t: 'خصم يوم', why: 'غياب من غير إذن' }] },
      'عبد الرحمن جمال عبد العظيم': { absYear: '4 أيام', dedDays: 1, code: 'كشف سمير رجب · رقم 6', job: 'تغليف', place: 'صالة التعبئة · PK', bus: 'عربية سمير رجب', st: 'غايب النهارده من غير إذن', stc: 'r', week: 'غحححححغ', present: '12 من 14 يوم', absent: 'يومين من غير إذن', pens: [{ d: '10/12', t: 'خصم يوم', why: 'غياب من غير إذن' }] },
      'محمود سلامة': { code: 'كشف الحي السادس · رقم 7', job: 'مساعد عجان (ويفر وسادة)', place: 'سادة 1 · S1 النهارده (مش متثبت على خط)', sup: 'محمود عبد الحليم (مشرف المعاجن)', bus: 'عربية الحي السادس', st: 'غايب النهارده من غير إذن · تليفونه مقفول', stc: 'r', week: 'حححححغ', present: '13 من 14 يوم', absent: 'يوم من غير إذن' },
      'كرم سيد': { mgr: 'محمد مصطفى (مدير الحسابات)', sup: 'محمد مصطفى (مدير الحسابات)', code: 'E-0007', job: 'محاسب الموردين', place: 'الحسابات · FIN', bus: 'جاي لوحده', st: 'إجازة عارضة النهارده (مستنية محمد مصطفى، وبعده الموارد البشرية والمدير العام)', stc: 'b', week: 'حححححج', monthLeave: 'يوم عارضة النهارده', casual: 'اتاخد 5 · باقي 2', annual: 'اتاخد 11 · باقي 10' },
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
  lvVals() {
    const s = this.state, me = s.me, L = s.lvs, toMe = (r) => lvWaits(r) && r.steps[r.at] === me;
    const save = (lvs, text, ev, more) => this.setState({ lvs, lvPrev: L, xpPrev: null, lvRej: 0, lvToast: text + ' · ' + ev.code + ' ← ' + ev.to, ...more });
    const others = (r) => L.filter((x) => x.who === r.who && x.id !== r.id && !x.no);
    // إذن الانصراف: القرار عند مدير إدارة الشخص، والموارد البشرية بتشوف بس
    const xAct = (r) => r.st === XP_WAIT && xpMgr(r) === me, xSee = s.xps.filter((r) => me === 'HR' || xpMgr(r) === me), xIn = xSee.filter(xAct), xRest = xSee.filter((r) => !xAct(r)).reverse();
    const xSend = (l, text, ev) => this.setState({ xps: l, xpPrev: s.xps, xpRej: 0, lvToast: text + ' · ' + ev.code + ' ← ' + ev.to });
    const wait = L.filter(toMe);
    // المدير بيشوف طلباته واللي هو طلبها واللي في إدارته، والموارد البشرية بتشوف الكل
    const list = L.filter((r) => !toMe(r) && (me === 'HR' || r.who === me || r.by === me || lvP(r.who).up.indexOf(me) >= 0)).reverse();
    const team = Object.keys(LV_STAFF).filter((c) => (LV_STAFF[c].k === 'stf' || LV_STAFF[c].k === 'mix') && LV_STAFF[c].up.indexOf(me) >= 0).map(lvPerson);
    const groups = [{ name: 'لنفسي', list: [lvPerson(me)] }].concat(team.length ? [{ name: 'لحد من إدارتي', list: team }] : []);
    return {
      meName: LV_STAFF[me].name, meJob: LV_STAFF[me].job + ' · ' + LV_MGRS[me], isXp: s.xp && !s.person, goXp: () => this.go({ xp: true }), xpShow: true, xpLine: xIn.length ? xIn.length + ' مستني موافقتك' : xSee.length ? xSee.length + ' النهارده' : 'مفيش طلبات',
      xpTip: me === 'HR' ? 'للعلم: القرار عند مدير الإدارة، والتأشيرة بتظهر عند الأمن.' : 'أي حد عايز يمشي قبل آخر الوردية. العجان والمشرف والمهندس بيطلبوا لنفسهم، وعامل الإنتاج بيطلب له مشرفه أو مهندسه. موافقتك نهائية، وبعدها التأشيرة بتظهر عند الأمن. عمال المخازن والصيانة والجودة: الأمن بيسألهم دلوقتي وبيسجل إجابتهم.',
      xpIn: xIn.map((r) => xpCard(this, r, true, LV_STAFF[me].name, s.xps, xSend)), xpHasIn: xIn.length > 0, xpList: xRest.map((r) => xpCard(this, r, false, '', s.xps, null)), xpHas: xRest.length > 0, xpEmpty: !xSee.length,
      isLeave: s.lv && !s.person, goLv: () => this.go({ lv: true, lf: LF0 }),
      lvIn: wait.map((r) => lvCard(this, r, lvP(r.who), others(r), me, null, (n, text, ev) => save(L.map((r2) => r2.id === n.id ? n : r2), text, ev))), lvHasIn: wait.length > 0,
      lf: lvForm(this, { me, groups, leaves: L, send: (r, p, text, ev) => save(L.concat([r]), text, ev, { lf: { ...LF0, g: s.lf.g } }) }),
      lvList: list.map((r) => lvCard(this, r, null, [], '', null, null)), lvHasList: list.length > 0,
      lvLine: wait.length ? wait.length + (wait.length > 2 ? ' طلبات إجازة' : ' طلب إجازة') : 'مفيش طلبات إجازة',
      mgrs: Object.keys(LV_MGRS).map((c) => Object.assign({ name: LV_STAFF[c].name + ' · ' + LV_STAFF[c].job, pick: () => { this.setState({ me: c, lf: LF0, lvRej: 0, lvToast: '' }); } }, sel(c === me))),
      lvToast: s.lvToast, lvUndo: () => this.setState(s.xpPrev ? { xps: s.xpPrev, xpPrev: null, lvToast: '' } : { lvs: s.lvPrev, lvPrev: null, lvToast: '' })
    };
  }
  renderVals() {
    const areas = [
      ['سادة 1 · S1', 23, 24, 'محمود سلامة غايب'],
      ['سادة 2 · S2', 21, 22, 'محمود مدحت رمضان غايب · محمد عبد الله عبد الحليم وصل 8:22'],
      ['الويفر · WF', 24, 24, 'مروان سيد فخري انصرف بدري 10:34'],
      ['صالة التعبئة · PK', 24, 26, 'عبد الرحمن جمال عبد العظيم غايب · ملك سيد جابر مرضية · غير 6 من البراء'],
      ['غرفة التوزين · PREP', 4, 4, 'حسام الدين قنديل وصل 7:51']
    ].map(([name, present, expected, note]) => {
      const full = present >= expected, bad = expected - present >= 2;
      return { name, present, expected, note, pct: Math.round(present / expected * 100) + '%',
        bar: full ? '#0E6B63' : (bad ? '#C9372C' : '#E08A1E'), color: full ? '#1B1B18' : (bad ? '#A11E14' : '#8A4500') };
    });
    const red = { bg: '#FBE9E7', fg: '#A11E14' }, amber = { bg: '#FDF0DC', fg: '#8A4500' }, grey = { bg: '#EFEDE7', fg: '#3D3C38' };
    const people = [
      { name: 'محمد عبد الله عبد الحليم', role: 'طحن سكر · عربية الشيخ مصطفى', detail: 'فاتته العربية · وصل 8:22 · 52 دقيقة تتخصم · تالت يوم ورا بعض: عليه جزا', status: 'متأخر', ...amber, detailColor: '#A11E14' },
      { name: 'ابتسام شريف السيد', role: 'تعبئة + تقفيل علب · عربية ابشواي', detail: 'ظرف شخصي · وصل 7:58 · 28 دقيقة تتخصم · تاني يوم ورا بعض', status: 'متأخر', ...amber, detailColor: '#5F5E58' },
      { name: 'حسام الدين قنديل', role: 'مسؤول غرفة التوزين · عربية الحي السادس', detail: 'فاتته العربية · وصل 7:51 · 21 دقيقة تتخصم', status: 'متأخر', ...amber, detailColor: '#5F5E58' },
      { name: 'محمد احمد سيد', role: 'تعبئة + سير + تقفيل علب · عربية الروبي', detail: 'تغيير وردية لـ السادة 7:30 · وصل 7:24 · مستني تأكيد المشرف', status: 'تغيير وردية', bg: '#E6EEF8', fg: '#1D4E89', detailColor: '#5F5E58' },
      { name: 'محمود مدحت رمضان', role: 'قادوس + رصاص + سير · عربية الشيخ مصطفى', detail: 'ما ركبش العربية · المشرف اتبلغ', status: 'غايب', ...red, detailColor: '#5F5E58' },
      { name: 'عبد الرحمن جمال عبد العظيم', role: 'تغليف · عربية سمير رجب', detail: 'ما ركبش العربية · تاني مرة الشهر ده', status: 'غايب', ...red, detailColor: '#5F5E58' },
      { name: 'محمود سلامة', role: 'مساعد عجان (ويفر وسادة) · عربية الحي السادس', detail: 'ما ركبش العربية · تليفونه مقفول', status: 'غايب', ...red, detailColor: '#5F5E58' },
      { name: 'ملك سيد جابر', role: 'تغليف · عربية سمير رجب', detail: 'بلّغت 6:20 · هتجيب الشهادة', status: 'مرضية', ...grey, detailColor: '#5F5E58' },
      { name: 'مروان سيد فخري', role: 'تقفيل كراتين + تعبئة · عربية الروبي', detail: 'خرج 10:34 من غير إذن · الـ HR اتبلغ', status: 'انصراف بدري', ...red, detailColor: '#5F5E58' }
    ];
    people.forEach((p) => { p.open = () => this.go({ person: p.name }); });
    const pv = !!this.state.person;
    const cd = pv ? this.cardFor(this.state.person) : null, nx = pv ? this.state.lvs.filter((r) => r.name === this.state.person && r.start > 0)[0] : null;
    if (nx) cd.nextLeave = nx.type + ' ' + lvDays(nx.days) + ' من ' + calName(nx.start) + ' · ' + lvState(nx);
    return { ...this.lvVals(), areas, people, isDash: !pv && !this.state.lv && !this.state.xp, isCard: pv, card: cd, goBack: () => this.back(), isOut: this.state.out, inApp: !this.state.out, backTo: '', backAria: 'رجوع خطوة',
      backOff: !this.state.hist.length ? 'true' : 'false', backBd: !this.state.hist.length ? '#E3E1DA' : '#D9D7D0', backBg: !this.state.hist.length ? '#F4F3EF' : '#FFFFFF', backFg: !this.state.hist.length ? '#77756D' : '#1B1B18',
      homeOff: !this.state.hist.length ? 'true' : 'false', homeBd: !this.state.hist.length ? '#E3E1DA' : '#D9D7D0', homeBg: !this.state.hist.length ? '#F4F3EF' : '#FFFFFF', homeFg: !this.state.hist.length ? '#77756D' : '#1B1B18',
      exitAsk: this.state.askOut, askExit: () => this.setState({ askOut: true }), exitNo: () => this.setState({ askOut: false }), comeIn: () => this.setState({ out: false }),
      navHome: () => this.home(), logout: () => { this.home(); this.setState({ out: true }); } };
  }
}

AppRuntime.mount(AttendanceManagerBoard, {});

})();
