/* شاشة فرد الأمن
 * Logic for index.html: data, state and renderVals(), which feeds the template. */
(function () {

// ===== بيانات وهمية للعرض فقط (لحد ما يوصل إكسل الموظفين حسب العربية) =====
// الورديات 12 ساعة: السادة 7:30 لـ 7:30، الويفر 7 لـ 7. دلوقتي نهار بس، ووردية الليل اختيار (Tweaks)
var BASE = { s: 7 * 60 + 30, w: 7 * 60 };
var SHIFT_LEN = 720;
var SHIFT_OPTS = [
  { name: 'وردية الويفر نهار', g: 'w', night: false }, { name: 'وردية السادة نهار', g: 's', night: false },
  { name: 'وردية الويفر ليل', g: 'w', night: true }, { name: 'وردية السادة ليل', g: 's', night: true }
];
// قواعد العربيات (المالك، 21 ديسمبر 2026):
// تأخير العربية كلها على السواق مش على الركاب · العذر القهري (حادثة، شبورة...) مفيش عليه خصم بس لازم إثبات (صورة وقت المشكلة أو شهادة حد من ركابها) والقرار للـ HR والمدير العام
// اللي تفوته العربية ويغيب: بيتخصم منه تمن كرسيه = أجرة العربية في اليوم ÷ 14 · لو جه بمواصلات: مفيش خصم كرسي
// تأخير مكتب البراء على المكتب: أجر العامل في اليوم ÷ ساعات الوردية × وقت التأخير × عدد العمال المتأخرين
// FM_REASONS populated from enum_options by loadRoster().
var FM_REASONS = [];
var SEAT_DIV = 14;
// المبالغ بالجنيه مش بتظهر على شاشة الأمن ولا أي شاشة في المصنع: للـ HR والمدير العام وحسام خفاجة والحسابات بس (المالك، 21 ديسمبر)
var AG_WAGE = 400, AG_HOURS = 12; // أجر عامل مكتب البراء في اليوم (كله زي بعضه) ÷ 12 ساعة (المالك، 21 ديسمبر)
function agFine(min) { return Math.round(min * AG_WAGE / (AG_HOURS * 60)); }
function agLateMin(arr, now) { return Math.max(0, arr - shiftStart('s', now)); }
function agLateTxt(arr, now) { var l = agLateMin(arr, now); return l > 0 ? ' · متأخر ' + fmtDur(l) + ' · على المكتب' : ''; }
var MISSED_BUS = 'فاتته العربية وجه مواصلات';
// SELF_REASONS populated from enum_options by loadRoster().
var SELF_REASONS = [];
var BUS_EARLY = 15; // العربية لازم توصل قبل الوردية بربع ساعة
var GRACE = 5;      // أقصى سماح 5 دقايق
// غرامة تأخير العربية على صاحبها: 1500 جنيه في الساعة، بالدقيقة، من بداية الوردية (مش من ميعاد العربية)
var BUS_FINE_HOUR = 1500;
// انصراف العربيات (المالك، 21 ديسمبر): العربية لازم تسجّل انصرافها عند الأمن ساعة الانصراف (آخر الوردية).
// التأخير عن ميعاد الانصراف بيتحسب زي تأخير الحضور (على السواق، بالدقيقة، سماح 5 د، عذر قهري بإثبات).
// لو ما سجلتش انصراف خالص: بيتحسب عليها نص ساعة تأخير. (التطبيق بيقفل الانتظار بعد ساعة من آخر الوردية)
var DEP_NOCHK = 30, DEP_CUT = 60;
function busEnd(bi, now) { return busDue(bi, now) + BUS_EARLY + SHIFT_LEN; }
function depInfo(bi, b, now) {
  if (BUSES[bi].self || BUSES[bi].stay || b.arr == null) return null;
  var end = busEnd(bi, now);
  if (b.left != null) { var l = b.left - end; return l > GRACE ? { kind: 'late', late: l, end: end } : null; }
  if (now > end + DEP_CUT) return { kind: 'nochk', late: DEP_NOCHK, end: end };
  return null;
}
function depTxt(d) { return d.kind === 'nochk' ? 'ما سجلتش انصراف · بيتحسب نص ساعة تأخير' : 'انصراف متأخر ' + fmtDur(d.late) + ' عن ' + hm(d.end); }
// تأخير الموظف: وقت التأخير بيتخصم من ساعات الشغل، ولو اتكرر 3 مرات بياخد خصم (التفاصيل من لايحة الجزاءات لما توصل)
// للعرض: عدد أيام التأخير ورا بعض لحد امبارح (أي يوم جه فيه في ميعاده بيصفّر العدّ)
function prevLates(k) { return k % 7 === 2 ? 2 : k % 5 === 1 ? 1 : 0; }
function busFine(lateMin) { return Math.round(Math.max(0, lateMin - BUS_EARLY) * BUS_FINE_HOUR / 60); }
function fineTxt(lateMin) { var f = busFine(lateMin); return f ? 'اتأخرت ' + fmtDur(lateMin - BUS_EARLY) + ' بعد بداية الوردية' : 'وصلت قبل بداية الوردية'; }
var NIGHT = false;
// الساعة الحقيقية افتراضياً. لفتح وضع التجربة (ساعة وهمية + زرار «قدّم الساعة 10 د»):
//   ?sim=1       → بيبدأ الساعة 6:38 الصبح
//   ?sim=HH:MM   → بيبدأ من وقت مخصوص (مثلاً ?sim=07:10)
var SIM = (function () {
  try {
    var p = new URLSearchParams(window.location.search).get('sim');
    if (!p) return null;
    var start = 6 * 60 + 38;
    if (p !== '1' && p !== 'true') {
      var m = /^(\d{1,2}):?(\d{2})$/.exec(p);
      if (m) start = (+m[1]) * 60 + (+m[2]);
    }
    return { t0: Date.now(), start: start, skip: 0 };
  } catch (e) { return null; }
})();
// وضع التجربة بيشتغل على بيانات وهمية: مفيش أي حاجة بتتسجل فيه بتتبعت للسيرفر.
if (SIM && typeof Sink !== 'undefined') {
  var simId = 0, simOk = function () { return Promise.resolve({ ok: true, id: 'sim-' + (++simId) }); }, realRpc = Sink.rpc;
  Sink.log = simOk; Sink.cancel = simOk; Sink.upsert = simOk;
  Sink.rpc = function (name) { return name === 'guard_add_worker' ? simOk() : realRpc.apply(Sink, arguments); };
}
function nowMin() {
  if (SIM) return SIM.start + Math.floor((Date.now() - SIM.t0) / 60000) + SIM.skip;
  var d = new Date(); return d.getHours() * 60 + d.getMinutes();
}
// ===== إلغاء أي عملية عدى عليها أقل من 3 دقايق =====
var UNDO_MS = 3 * 60 * 1000, LOG_MAX = 400;
function nowMs() { return Date.now() + (SIM ? SIM.skip * 60000 : 0); }
var UNDO_IDX = { P: true, B: true };
function jsq(a) { return JSON.stringify(a); }
function clone(a) { return a === undefined ? undefined : JSON.parse(JSON.stringify(a)); }
// يرجّع اللي اتغير في العملية دي بس (before→after) من غير ما يلمس اللي اتعمل بعدها. لو حاجة اتغيرت تاني بعدها: conflict
function revert3(b, a, c, idx) {
  if (jsq(b) === jsq(a)) return { ok: true, v: c };
  if (jsq(c) === jsq(a)) return { ok: true, v: clone(b) };
  if (Array.isArray(a) && Array.isArray(c) && (Array.isArray(b) || b === undefined)) {
    b = b || [];
    if (idx || b.length === a.length) {
      var out = c.slice(), n = Math.max(a.length, b.length);
      for (var i = 0; i < n; i++) {
        var r = revert3(b[i], a[i], c[i], false);
        if (!r.ok) return r;
        out[i] = r.v;
      }
      while (out.length && out[out.length - 1] === undefined) out.pop();
      return { ok: true, v: out };
    }
    var bs = b.map(jsq), as = a.map(jsq), cs = c.map(jsq);
    var added = as.filter(function (x) { var j = bs.indexOf(x); if (j >= 0) { bs[j] = null; return false; } return true; });
    bs = b.map(jsq);
    var removed = bs.filter(function (x) { var j = as.indexOf(x); if (j >= 0) { as[j] = null; return false; } return true; });
    var res = c.slice();
    for (var k = 0; k < added.length; k++) {
      var at = cs.indexOf(added[k]);
      if (at < 0) return { ok: false };
      cs.splice(at, 1); res.splice(at, 1);
    }
    return { ok: true, v: res.concat(removed.map(function (x) { return JSON.parse(x); })) };
  }
  if (a && c && typeof a === 'object' && typeof c === 'object' && !Array.isArray(a) && !Array.isArray(c) && (b === undefined || (b && typeof b === 'object'))) {
    b = b || {};
    var o = Object.assign({}, c), keys = {};
    [b, a].forEach(function (x) { Object.keys(x).forEach(function (q) { keys[q] = 1; }); });
    for (var q in keys) {
      var rr = revert3(b[q], a[q], c[q], false);
      if (!rr.ok) return rr;
      if (rr.v === undefined) delete o[q]; else o[q] = rr.v;
    }
    return { ok: true, v: o };
  }
  return { ok: false };
}
// ----- LIVE ROSTER (populated at runtime by loadRoster(); see componentDidMount) -----
// These arrays start empty and get built from Supabase on gate mount. The gate's
// "loading roster" screen stays visible until loadRoster resolves. Everything
// downstream (state.P, state.B, button handlers) assumes these are populated.
var GUARDS = [];
var BUSES  = [];
var WORKERS = [];
var SEC_HEAD = '';
var VISA_EXEMPT = [];  // person codes exempt from the exit-visa flow; loaded from app_settings

// Build live GUARDS / BUSES / WORKERS / SEC_HEAD from the DB rows.
// Called once on mount + again after a refresh.
// Overwrite the module-level business-constant vars from the app_settings table.
// Each key corresponds to a specific JS constant; any key missing falls back to
// the pre-existing hardcoded default.
function buildSettingsFromDb(rows) {
  var map = {};
  (rows || []).forEach(function (r) { map[r.key] = r.value; });
  var toInt     = function (v, fb) { var n = parseInt(v, 10);   return isNaN(n) ? fb : n; };
  var toNumeric = function (v, fb) { var n = parseFloat(v);     return isNaN(n) ? fb : n; };

  BUS_FINE_HOUR = toNumeric(map.bus_fine_egp_per_hour, BUS_FINE_HOUR);
  GRACE         = toInt(map.bus_grace_min,             GRACE);
  BUS_EARLY     = toInt(map.bus_early_offset_min,      BUS_EARLY);
  BRK_TOTAL     = toInt(map.break_total_min,           BRK_TOTAL);
  PRAY_MIN      = toInt(map.pray_min_each,             PRAY_MIN);
  PRAY_N        = toInt(map.pray_count,                PRAY_N);
  AG_WAGE       = toNumeric(map.agency_wage_egp,       AG_WAGE);
  AG_HOURS      = toInt(map.agency_hours,              AG_HOURS);
  SEAT_DIV      = toInt(map.seat_div,                  SEAT_DIV);
  UNDO_MS       = toInt(map.undo_window_sec,           UNDO_MS / 1000) * 1000;
  DEP_NOCHK     = toInt(map.departure_nocheck_min,     DEP_NOCHK);
  DEP_CUT       = toInt(map.departure_cutoff_min,      DEP_CUT);
  SHIFT_LEN     = toInt(map.shift_length_min,          SHIFT_LEN);
  BASE.s        = toInt(map.shift_plain_start_min,     BASE.s);
  BASE.w        = toInt(map.shift_wafer_start_min,     BASE.w);
}

// Populate the reference-list globals (agency / visit / vehicle / gates / enum_options)
// from DB rows. Called from loadRoster after buildRosterFromDb.
function buildRefDataFromDb(data) {
  AG_ROLES = (data.agency_roles || []).map(function (r) { return r.name_ar; });
  AG_KNOWN = (data.agency_workers || []).map(function (a) { return [a.name_ar, a.role]; });
  V_BOOK   = (data.visitor_book  || []).map(function (v) {
    return { name: v.name_ar, company: v.company || '', org: v.kind || '', host: v.last_host || '' };
  });
  VH_BOOK  = (data.vehicle_book  || []).map(function (v) {
    return { plate: v.plate, company: v.company || '', kind: v.kind || '', mat: v.material || '', drivers: v.drivers || [] };
  });
  V_ORGS   = (data.visit_orgs     || []).map(function (r) { return r.name_ar; });
  VH_KINDS = (data.vehicle_kinds  || []).map(function (r) { return r.name_ar; });
  (data.vehicle_kinds || []).forEach(function (r) { VH_KIND_CODE[r.name_ar] = r.code; VH_KIND_NAME[r.code] = r.name_ar; });
  VH_MATS  = (data.material_kinds || []).map(function (r) { return r.name_ar; });
  GATES    = (data.gates          || []).map(function (r) { return { name: r.name_ar, code: r.code }; });
  var enumBy = function (cat) {
    return (data.enum_options || [])
      .filter(function (o) { return o.category === cat; })
      .map(function (o) { return o.name_ar; });
  };
  BRK_KINDS    = enumBy('break_kind');
  REST_REASONS = enumBy('rest_reason');
  TOUT_REASONS = enumBy('tout_reason');
  FM_REASONS   = enumBy('fm_reason');
  SELF_REASONS = enumBy('self_reason');
}

function buildRosterFromDb(rawBuses, rawPeople, rawRiders) {
  var peopleById = {};
  rawPeople.forEach(function (p) { peopleById[p.id] = p; });

  var ridersPerBus = {};
  rawRiders.forEach(function (r) {
    (ridersPerBus[r.bus_id] = ridersPerBus[r.bus_id] || []).push(r);
  });

  // Order: real road buses first (sorted by name), then virtual (self, stay) at the end.
  // This keeps bus indices stable across loads as long as the DB roster is stable.
  var byVirtual = function (b) { return (b.is_stay_at_factory ? 2 : 0) + (b.is_self_transport ? 1 : 0); };
  rawBuses.sort(function (a, b) {
    var va = byVirtual(a), vb = byVirtual(b);
    if (va !== vb) return va - vb;
    return (a.name_ar || '').localeCompare(b.name_ar || '', 'ar');
  });

  BUSES = rawBuses.map(function (b) {
    var riders = (ridersPerBus[b.id] || []).map(function (r) {
      var p = peopleById[r.person_id];
      if (!p) return null;
      // Gate's historical rider shape: [name, job, place, shift, stopped_flag?, kind, code, role_code]
      return [
        p.name_ar,
        p.job_ar || '',
        '',                                        // place — currently not on people row; derived later via people_places
        p.shift === 'wafer' ? 'w' : 's',
        p.stopped_at ? String(p.stopped_at) : null,
        p.kind || 'employee',
        p.code || '',
        p.role_code || '',
      ];
    }).filter(Boolean);
    return {
      id:    b.id,
      code:  b.code,
      name:  b.name_ar,
      from:  b.origin || '',
      g:     b.shift === 'wafer' ? 'w' : 's',
      self:  !!b.is_self_transport,
      stay:  !!b.is_stay_at_factory,
      list:  riders,
      n:     riders.length,
      riders: [],   // filled below with WORKER indices
    };
  });

  WORKERS = [];
  BUSES.forEach(function (b, bi) {
    for (var j = 0; j < b.n; j++) {
      var k = WORKERS.length, x = b.list[j];
      WORKERS.push({
        k: k,
        bus: bi,
        name: x[0],
        job: x[1],
        place: x[2],
        g: x[3],
        stopped: x[4] || null,
        leave: '',       // populated later if HR events track leave
        kind: x[5] || 'employee',
        code: x[6] || '',
        rc: x[7] || '',  // role_code prefix (e.g. 'CLN-6-WRK', 'WHS-5-KEP')
      });
      b.riders.push(k);
    }
  });

  GUARDS = rawPeople
    .filter(function (p) { return p.kind === 'guard' && !p.deleted_at; })
    .map(function (p) {
      return {
        name:   p.name_ar,
        device: 'this',
        role:   p.role_code === 'SEC-5-GRD-SUB' ? 'بديل فرد الأمن' : 'فرد الأمن',
        sub:    p.role_code === 'SEC-5-GRD-SUB',
        personId:   p.id,
        personCode: p.code,
      };
    });

  var primary = GUARDS.find(function (g) { return !g.sub; });
  SEC_HEAD = primary ? primary.name : '';
}

function sessionExpired(sess) {
  return !!sess.expiresAt && new Date(sess.expiresAt).getTime() <= Date.now();
}
// Index in GUARDS of the guard who owns this session. -1 when it isn't a live
// guard session (manager, expired, or a guard who is no longer on the roster).
function guardIndexFor(sess) {
  if (!sess || sess.appRole !== 'guard' || sessionExpired(sess)) return -1;
  return GUARDS.findIndex(function (u) { return u.personId === sess.personId; });
}

var FN = ['أحمد', 'محمد', 'محمود', 'مصطفى', 'إبراهيم', 'حسن', 'علي', 'عمر', 'خالد', 'سيد', 'عادل', 'وليد', 'ياسر', 'كريم', 'طارق', 'هاني', 'سامي', 'جمال', 'رضا', 'عصام', 'منير', 'فتحي', 'رجب', 'شعبان', 'صابر', 'ربيع', 'عبد الرحمن', 'أيمن', 'إسلام', 'مينا', 'شريف', 'حمدي', 'سعيد', 'ناصر', 'عاطف', 'أشرف', 'مجدي', 'فاروق', 'بلال', 'يوسف', 'زياد'];
var LN = ['عبد الله', 'حسين', 'عبد العزيز', 'السيد', 'رمضان', 'عبد الحميد', 'فوزي', 'صالح', 'منصور', 'عيد', 'جابر', 'سليمان', 'الشافعي', 'عوض', 'بدوي', 'قاسم', 'حنفي', 'عبد الغني', 'زكي', 'مرسي', 'توفيق', 'شحاتة', 'العربي'];
var ROLES = [['عامل تعبئة', 'صالة التعبئة', 's'], ['عامل خط', 'سادة 1', 's'], ['عامل خط', 'سادة 2', 's'], ['عامل ويفر', 'الويفر', 'w'], ['عامل تعبئة', 'صالة التعبئة', 's'], ['مشغل ماكينة', 'سادة 1', 's'], ['عامل نظافة', 'الدور الأرضي', 's'], ['فني ميكانيكا', 'الصيانة', 's'], ['عامل تعبئة', 'صالة التعبئة', 's'], ['مشغل فرن', 'الويفر', 'w'], ['عامل تحضير', 'غرفة التحضير', 's'], ['عامل خط', 'سادة 2', 's'], ['عامل خط', 'سادة 1', 's'], ['عامل تعبئة', 'صالة التعبئة', 's'], ['عامل تعبئة', 'صالة التعبئة', 's'], ['فني كهربا', 'الصيانة', 's']];
// عربيتين الويفر (الروبي وبلتان) ميعادهم 6:45، والباقي سادة ميعادهم 7:15
var ROLES_W = [['عامل ويفر', 'الويفر', 'w'], ['مشغل فرن', 'الويفر', 'w'], ['عامل تعبئة', 'تعبئة الويفر', 'w'], ['عامل كريمة', 'الويفر', 'w'], ['عامل ويفر', 'الويفر', 'w'], ['فني ميكانيكا', 'الصيانة', 'w'], ['عامل تعبئة', 'تعبئة الويفر', 'w'], ['عامل ويفر', 'الويفر', 'w']];
var ROLES_S = ROLES.filter(function (r) { return r[2] === 's'; });
var WORKERS = [];
BUSES.forEach(function (b, bi) {
  b.riders = [];
  for (var j = 0; j < b.n; j++) {
    var k = WORKERS.length, x = b.list[j], r = [x[1], x[2], x[3], x[0]];
    WORKERS.push({ k: k, bus: bi, name: r[3] || (FN[k % FN.length] + ' ' + LN[(k * 7 + 3) % LN.length]), job: r[0], place: r[1], g: r[2], stopped: x[4] || null, leave: k === 20 ? 'إجازة سنوية' : k === 61 ? 'إجازة عارضة' : '', kind: x[5] || 'employee', rc: x[6] || '' });
    b.riders.push(k);
  }
});
// مكتب البراء (كشف مكتب أسامة، المالك 21 ديسمبر): 8 إنتاج + 3 نظافة، وردية صباحية
// نوع شغل العامل دايماً: إنتاج، نظافة، مخازن (المالك، 24 ديسمبر)
// AG_ROLES + AG_KNOWN populated from DB by loadRoster(). See buildRosterFromDb.
var AG_ROLES = [];
var AG_KNOWN = [];
// Names are matched the way the search does it (hamza, taa marbuta, extra spaces), so
// "احمد" and "أحمد" stay one person. Returns [name, role] as first saved, or null.
function agFind(list, n) { var k = normA(n); return (k && list.filter(function (x) { return normA(x[0]) === k; })[0]) || null; }
function agRoleOf(list, n) { var f = agFind(list, n); return f ? f[1] : ''; }
// وظايف الموظف الجديد في «إدارة ومهندسين» (مش عمال)
var NEW_STAFF_JOBS = [['مهندس', 'الإنتاج'], ['مدير', ''], ['إداري', ''], ['محاسب', 'الحسابات'], ['مشرف', 'الإنتاج'], ['فني', 'الصيانة'], ['وظيفة تانية', '']];
var NEW_JOBS = [['عامل خط', 'سادة 1'], ['عامل تعبئة', 'صالة التعبئة'], ['عامل ويفر', 'الويفر'], ['مشغل ماكينة', 'الإنتاج'], ['عامل نظافة', 'الدور الأرضي'], ['عامل مخازن', 'المخازن'], ['فني صيانة', 'الصيانة'], ['مشرف', 'الإنتاج'], ['وظيفة تانية', '']];
// زوار وعربيات اتسجلوا قبل كده (بيتحفظوا لوحدهم تحت اسم الشركة)
// V_BOOK + VH_BOOK populated from DB by loadRoster().
var V_BOOK = [];
var VH_BOOK = [];
// البريك: ساعة في اليوم مقسمة على مزاجه (الميعاد مش ثابت، المهم المجموع)، وفترتين صلاة كل واحدة 10 دقايق.
// اللي يزيد عن الساعة أو عن الـ 10 دقايق في الصلاة بيتحسب تأخير. الراحة الاستثنائية لازم ليها سبب وبتتبلّغ للمشرف.
var BRK_TOTAL = 60, PRAY_MIN = 10, PRAY_N = 2;
// BRK_KINDS / REST_REASONS / TOUT_REASONS / FM_REASONS / SELF_REASONS
// populated from enum_options table by loadRoster().
var BRK_KINDS = [];
var REST_REASONS = [];
var TOUT_REASONS = [];
// ===== ملف العامل (بيانات وهمية للعرض لحد ما يتربط بسجلات الـ HR) =====
// لايحة الإجازات (قانون العمل 14 لسنة 2025): سنوي 15 يوم أول سنة، 21 من التانية، 30 بعد 10 سنين أو فوق الخمسين.
// العارضة 7 أيام في السنة بحد أقصى يومين في المرة، وبتتخصم من السنوي. المرضي ما بيتخصمش.
// الغياب من غير إذن: إنذار كتابي قبل 10 أيام متصلة أو 20 متفرقة في السنة. الخصم التأديبي ما يزيدش عن 5 أيام في الشهر.
var DEPT_MGR = { 'الصيانة': 'متولي أبو رجب', 'الجودة': 'هدير خالد', 'الحسابات': 'محمد مصطفى', 'الموارد البشرية': 'ياسمين أشرف', 'المخازن': 'محمد عبد اللطيف', 'التخطيط': 'م. محمد عطية', 'المشتريات': 'أحمد فاروق', 'المبيعات': 'حسام خفاجة', 'الدور الأرضي': 'هدير خالد', 'الجودة': 'هدير خالد', 'الأمن': 'ياسمين أشرف (الموارد البشرية)' };
// المشرف المباشر حسب المكان (من الهيكل الوظيفي)
var PLACE_SUP = { 'سادة 1': 'محمود عبد الحليم (مشرف المعاجن)', 'سادة 2': 'محمود عبد الحليم (مشرف المعاجن)', 'الويفر': 'محمود عبد الحليم (مشرف المعاجن)', 'غرفة التحضير': 'محمود عبد الحليم (مشرف المعاجن)', 'صالة التعبئة': 'فاطمة ناصر (مشرفة إنتاج وتعبئة الدور التاني)', 'تعبئة الويفر': 'سهام عبد العاطي «أم أحمد»', 'الإنتاج': 'م. إكرامي', 'الصيانة': 'متولي أبو رجب', 'المخازن': 'محمد عبد اللطيف', 'الدور الأرضي': 'هدير خالد', 'الجودة': 'هدير خالد', 'الأمن': 'ياسمين أشرف (الموارد البشرية)' };
// «متوقف عن الحضور» للعمال بس: مش للمديرين والمهندسين والمشرفين والإداريين (المالك، 20 ديسمبر)
function mgrGrp(bi) { return !!BUSES[bi].self && !BUSES[bi].stay; }
function isManagerKind(w) { return w.kind === 'manager' || mgrGrp(w.bus); }
function needsVisa(w) { return VISA_EXEMPT.indexOf(w.code) < 0; }
function canStopW(W) { return !!W && !mgrGrp(W.bus) && !/مشرف|رئيس|أمين|مهندس|مدير|مسؤول|مسئول|محاسب/.test(W.job); }
function supOf(W) { if (W.name === 'م. إكرامي') return 'م. أحمد قطب'; if (/^مهندس/.test(W.job)) return 'م. إكرامي'; if (mgrGrp(W.bus)) return DEPT_MGR[W.place] || 'المدير العام'; if (W.name === 'رجب حامد') return 'ياسمين أشرف (الموارد البشرية)'; if (W.name === 'محمود سلومة' || W.name === 'محمود عبد الحليم') return 'م. إكرامي'; if (W.name === 'فاطمة ناصر' || /^سهام/.test(W.name)) return 'محمود سلومة (رئيس الوردية)'; if (W.name === 'رجب خليفة') return 'محمد نصر (أمين المخزن)'; return PLACE_SUP[W.place] || 'محمود سلومة (رئيس الوردية)'; }
var MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
function wCode(k) { return 'E-' + String(k + 1).padStart(4, '0'); }
function wFile(w) {
  var k = w.k, hireY = w.isNew ? 2026 : 2012 + (k * 7) % 14, svc = 2026 - hireY, age = 22 + (k * 5) % 33;
  var annual = svc >= 10 || age > 50 ? 30 : svc >= 1 ? 21 : 15;
  var casual = w.isNew ? 0 : k % 4, sick = k % 6 === 0 ? 3 : 0, used = w.isNew ? 0 : casual + (k % 7) + 2;
  var monthLeaves = [], upcoming = [], pens = [], notes = [];
  if (k % 3 === 1) monthLeaves.push({ d: '4 ديسمبر', t: 'عارضة', n: 'يوم' });
  if (k % 6 === 0) monthLeaves.push({ d: '8–10 ديسمبر', t: 'مرضية', n: '3 أيام · تقرير طبي' });
  if (k % 4 === 1) upcoming.push({ d: '24–26 ديسمبر', t: 'سنوية', n: '3 أيام', st: 'معتمدة من مدير الإدارة', fg: '#1F6A34' });
  if (k % 5 === 2) upcoming.push({ d: '5–11 يناير', t: 'سنوية', n: '7 أيام', st: 'مستنية المدير العام', fg: '#8A4500' });
  if (k % 6 === 0) pens.push({ d: '2 ديسمبر', t: 'خصم ربع يوم', why: 'تأخير 3 أيام ورا بعض' });
  if (k % 9 === 0) pens.push({ d: '14 نوفمبر', t: 'إنذار كتابي', why: 'انصراف بدري من غير إذن' });
  if (k % 8 === 3) notes.push('اتنقل من عربية تانية في أكتوبر');
  if (k % 10 === 4) notes.push('غيّر ورديته من الويفر للسادة في نوفمبر');
  if (w.isNew) notes.push((mgrGrp(w.bus) ? 'موظف جديد' : 'عامل جديد') + ' · بياناته مستنية تأكيد الـ HR');
  var absM = w.isNew ? 0 : k % 5 === 0 ? 2 : k % 7 === 3 ? 1 : 0, latesM = w.isNew ? 0 : prevLates(k) + (k % 3 === 0 ? 1 : 0);
  return {
    hire: (k % 12) + 1 + ' ' + MONTHS[(k * 5) % 12] + ' ' + hireY, svc: svc, annual: annual, used: Math.min(used, annual), casual: casual, sick: sick,
    absM: absM, absY: absM + (k % 4), latesM: latesM, lateMinM: latesM * 11 + (k % 9), permsM: w.isNew ? 0 : k % 4, permMinM: (k % 4) * 35, otM: (k % 5) * 3, earlyM: k % 11 === 0 ? 1 : 0,
    penDays: k % 6 === 0 ? 0.25 : 0, monthLeaves: monthLeaves, upcoming: upcoming, pens: pens, notes: notes
  };
}

// V_ORGS populated from visit_orgs table by loadRoster().
var V_ORGS = [];
var V_HOSTS = ['المدير العام', 'م. أحمد قطب (الإنتاج)', 'م. محمد عطية (التخطيط)', 'متولي أبو رجب (الصيانة)', 'محمد عبد اللطيف (المخازن)', 'هدير خالد (الجودة)', 'أحمد فاروق (المشتريات)', 'حسام خفاجة (المبيعات)', 'محمد مصطفى (الحسابات)', 'ياسمين أشرف (الـ HR)'];
// VH_KINDS / VH_MATS / GATES populated from DB by loadRoster().
var VH_KINDS = [];
var VH_MATS = [];
var GATES = [];
// Truck types are matched by code, so a manager can rename them in the admin app without
// switching off the permit and material checks. The names here are the original ones, for
// rows saved before the code was stored.
var VH_KIND_CODE = { 'توريد خامة': 'RAW_IN', 'تحميل منتج تام': 'FG_OUT' }, VH_KIND_NAME = {};
function kindCode(name) { return VH_KIND_CODE[name] || ''; }
function kindNow(name) { return VH_KIND_NAME[kindCode(name)] || (VH_KINDS.indexOf(name) >= 0 ? name : ''); }
function plateKey(p) { return String(p || '').replace(/\s+/g, ''); }
// A truck keeps its real entry time (atMs), so its stay is right even past midnight.
function vehMins(v) { return Math.max(0, Math.round((nowMs() - v.atMs) / 60000)); }
function vehSince(v) {
  var d = new Date(v.atMs), today = dayKey(new Date(nowMs())) === dayKey(d);
  return hm(nowMin() - vehMins(v)) + (today ? '' : ' يوم ' + d.getDate() + '/' + (d.getMonth() + 1));
}
function vehFromRow(r) {
  return { plate: r.plate, kind: r.kind, kindCode: r.kind_code || kindCode(r.kind), mat: r.material, sup: r.company, gateName: r.gate_name_ar || '', driver: r.driver, atMs: Date.parse(r.at_server), out: null };
}
// Bring this phone's truck list in line with the server's. Trucks this phone already has are
// left untouched, because undo compares them with the copy it saved.
function mergeVehicles(local, rows, log) {
  var recent = function (ms) { return nowMs() - ms < 60000; }, onServer = {};
  rows.forEach(function (r) { onServer[plateKey(r.plate)] = true; });
  var unsaved = function (v) { return log.some(function (l) { return l.sendErr && !l.undone && l.meta && l.meta.code === 'EVT-VEH-IN' && plateKey(l.meta.payload.plate) === plateKey(v.plate); }); };
  var kept = local.filter(function (v) { return v.out != null || onServer[plateKey(v.plate)] || recent(v.atMs) || unsaved(v); });
  var added = rows.filter(function (r) {
    return !kept.some(function (v) { return plateKey(v.plate) === plateKey(r.plate) && (v.out == null || recent(v.outMs)); });
  }).map(vehFromRow);
  return added.length || kept.length !== local.length ? kept.concat(added) : local;
}
// أي عربية بتدخل من أي بوابة من الاتنين (الافتراضي بوابة 1 وفرد الأمن يغيرها)
function defGate(kind) { return 0; }

function hm(m) { m = ((Math.round(m) % 1440) + 1440) % 1440; var h = Math.floor(m / 60), mm = m % 60; return (h % 12 || 12) + ':' + (mm < 10 ? '0' : '') + mm + (h < 12 ? ' ص' : ' م'); }
function fmtDur(m) { m = Math.max(0, Math.round(m)); var h = Math.floor(m / 60), mm = m % 60; return h ? h + ' س ' + mm + ' د' : mm + ' د'; }
// تطبيع النص العربي للبحث: توحيد الألف، ة↔ه، ى↔ي، شيل التشكيل والمد، شيل م./أ. من أول الاسم
function normA(t) { return String(t || '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/[ً-ْـ]/g, '').replace(/^(م|أ)\.\s*/, '').replace(/\s+/g, ' ').trim(); }
// The headcount group for an agency worker's job. '' = none fits, so the job gets its own number.
var AG_CATS = [['sup', /مشرف/], ['eng', /مهندس/], ['mnt', /صيانه/], ['opr', /مشغل|عجان|معجن/], ['cln', /نظاف/], ['whs', /مخزن|مخازن/], ['sec', /امن(?!اء)/], ['adm', /اداري|مدير|محاسب/], ['prd', /انتاج|تعبئه|تغليف/]];
function agCat(role) { var r = normA(role), c = AG_CATS.filter(function (x) { return x[1].test(r); })[0]; return c ? c[0] : ''; }
function shiftStart(g, now) { if (!NIGHT) return BASE[g]; var since = ((now - BASE[g]) % 1440 + 1440) % 1440; return now - (since % SHIFT_LEN); }
function isNightNow(now) { return NIGHT && shiftStart('w', now) !== BASE.w && ((shiftStart('w', now) % 1440) + 1440) % 1440 === (BASE.w + SHIFT_LEN) % 1440; }
function busDue(bi, now) { if (BUSES[bi].self) return shiftStart('w', now); return Math.min.apply(null, BUSES[bi].riders.map(function (k) { return shiftStart(WORKERS[k].g, now); })) - BUS_EARLY; }
function toDig(v) { return String(v).replace(/[٠-٩]/g, function (c) { return String(c.charCodeAt(0) - 0x0660); }).replace(/[۰-۹]/g, function (c) { return String(c.charCodeAt(0) - 0x06F0); }); }
function uniq(a) { var o = []; a.forEach(function (x) { if (x && o.indexOf(x) < 0) o.push(x); }); return o; }
function sel(on) { return on ? { bg: '#0E6B63', fg: '#FFFFFF', bd: '#0E6B63', on: 'true' } : { bg: '#FFFFFF', fg: '#1B1B18', bd: '#D9D7D0', on: 'false' }; }
function selRed(on) { return on ? { bg: '#A11E14', fg: '#FFFFFF', bd: '#A11E14', on: 'true' } : { bg: '#FFFFFF', fg: '#1B1B18', bd: '#D9D7D0', on: 'false' }; }
var DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
var MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
function dateText(d) { return DAYS[d.getDay()] + ' ' + d.getDate() + ' ' + MONTHS[d.getMonth()] + ' ' + d.getFullYear(); }
function pad(onDigit, onClear, onBack) {
  return ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'c', '0', 'b'].map(function (k) {
    if (k === 'c') return { label: 'امسح الكل', aria: 'امسح الكل', size: '17px', bg: '#FFFFFF', fg: '#A11E14', bd: '#D9D7D0', press: onClear };
    if (k === 'b') return { label: '⌫', aria: 'امسح آخر رقم', size: '24px', bg: '#FFFFFF', fg: '#1B1B18', bd: '#D9D7D0', press: onBack };
    return { label: k, aria: k, size: '26px', bg: '#FFFFFF', fg: '#1B1B18', bd: '#D9D7D0', press: function () { onDigit(k); } };
  });
}

// ===== التقويم: «النهارده» و«بكره» وتحتهم تقويم ظاهر على طول =====
var CAL_WD = ['سبت', 'حد', 'اتنين', 'تلات', 'أربع', 'خميس', 'جمعة'].map(function (n) { return { n: n }; }), CAL_MONTHS = 13;
function calDate(off) { var d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + off); return d; }
// Local calendar day as YYYY-MM-DD, and the whole-day distance between two of them.
function dayKey(d) { d = d || new Date(); var p = function (n) { return (n < 10 ? '0' : '') + n; }; return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()); }
function dayDiff(from, to) { var u = function (k) { var a = k.split('-'); return Date.UTC(+a[0], a[1] - 1, +a[2]); }; return Math.round((u(to) - u(from)) / 864e5); }
// Where a saved leave request starts, counted from today. New requests carry the
// real date. Older ones only have start_day, counted from the day they were sent.
function lvStartOff(p, sentAt) {
  if (p.start_date) return dayDiff(dayKey(), p.start_date);
  return p.start_day == null ? -1 : p.start_day + dayDiff(dayKey(), dayKey(new Date(sentAt)));
}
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
    var from = m ? 0 : Math.max(0, t.getDate() - 1 - (t.getDay() + 1) % 7);
    for (var i = from; i < n; i++) days.push(cell(o0 + i, i === from ? String((calDate(o0 + i).getDay() + 1) % 7 + 1) : ''));
    months.push({ title: MONTHS[first.getMonth()] + ' ' + first.getFullYear(), days: days });
  }
  var quick = [0, 1].map(function (o) { var c = cell(o); return Object.assign({ name: calName(o), full: c.full, pick: c.pick }, sel(c.on === 'true'), { on: c.on }, c.why ? { bg: '#F4F3EF', fg: '#A3A19A', bd: '#E3E1DA' } : {}); });
  var badWhy = bad == null ? '' : bad < 0 ? 'اليوم ده فات' : badOf(bad);
  return { quick: quick, wd: CAL_WD, months: months, head: badWhy ? calText(bad) + ': ' + badWhy : cur >= 0 ? calText(cur) : ask, headFg: badWhy ? '#A11E14' : cur >= 0 ? '#0E6B63' : '#1B1B18' };
}
function calViewRange(ask, start, end, bad, badOf, pick, onBad) {
  var t = calDate(0), months = [];
  var cell = function (o, col) {
    var why = o < 0 ? 'اليوم ده فات' : badOf(o);
    var isSt = o === start, isEn = o === end, inR = start >= 0 && end >= 0 && o > start && o < end;
    var on = (isSt || isEn) && !why;
    return { n: String(calDate(o).getDate()), full: calText(o) + (why ? ' · مش متاح' : ''), on: on ? 'true' : 'false', col: col || 'auto',
      bg: why ? 'transparent' : on ? '#0E6B63' : inR ? '#D4EDEA' : '#F4F3EF',
      fg: why ? '#A3A19A' : on ? '#FFFFFF' : inR ? '#0A5550' : '#1B1B18',
      bd: on ? '#0E6B63' : inR ? '#B8DDD9' : (o === 0 ? '#0E6B63' : 'transparent'), why: why,
      pick: function () { if (why) onBad(o); else pick(o); } };
  };
  for (var m = 0; m < CAL_MONTHS; m++) {
    var first = new Date(t.getFullYear(), t.getMonth() + m, 1, 12), n = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate(), o0 = Math.round((first - t) / 864e5), rdays = [];
    var from = m ? 0 : Math.max(0, t.getDate() - 1 - (t.getDay() + 1) % 7);
    for (var i = from; i < n; i++) rdays.push(cell(o0 + i, i === from ? String((calDate(o0 + i).getDay() + 1) % 7 + 1) : ''));
    months.push({ title: MONTHS[first.getMonth()] + ' ' + first.getFullYear(), days: rdays });
  }
  var quick = [0, 1].map(function (o) { var c = cell(o); return Object.assign({ name: calName(o), full: c.full, pick: c.pick }, sel(c.on === 'true'), { on: c.on }, c.why ? { bg: '#F4F3EF', fg: '#A3A19A', bd: '#E3E1DA' } : {}); });
  var badWhy = bad == null ? '' : bad < 0 ? 'اليوم ده فات' : badOf(bad);
  var head, headFg;
  if (badWhy) { head = calText(bad) + ': ' + badWhy; headFg = '#A11E14'; }
  else if (start >= 0 && end >= 0) { head = 'من ' + calText(start) + ' لـ ' + calText(end); headFg = '#0E6B63'; }
  else if (start >= 0) { head = 'بداية: ' + calText(start) + ' ← اختار يوم النهاية'; headFg = '#8A4500'; }
  else { head = ask; headFg = '#1B1B18'; }
  return { quick: quick, wd: CAL_WD, months: months, head: head, headFg: headFg };
}
function clock() { return hm(nowMin()); }

// ===== إجازات — بيانات الموظفين وأكواد الموافقة =====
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
  KP: { name: 'محمد نصر', job: 'أمين المخزن', lv: 4, k: 'stf', up: ['WH'], subs: ['رجب خليفة'], svc: 55, ann: 11 },
  RK: { name: 'رجب خليفة', job: 'مساعد أمين المخازن', lv: 5, k: 'stf', up: ['KP', 'WH'], subs: ['محمد نصر'], svc: 40, ann: 12 },
  RH: { name: 'رجب حامد', job: 'فرد الأمن', lv: 5, k: 'stf', up: [], subs: ['رجب خليفة'], svc: 60, ann: 14 },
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
var LV_TODAY = ['عارضة', 'مرضية', 'وفاة', 'أبوة', 'مخالطة مريض معدي'];
var LV_REST = ['سنوية', 'عارضة'];
var LV_DOCS = { 'سنوية': 'نموذج طلب الإجازة قبل ما تبدأ', 'عارضة': 'النموذج في أول يوم بعد الرجوع، وإلا اليوم يتحسب غياب', 'مرضية': 'تقرير طبي معتمد خلال يومين من الرجوع', 'وفاة': 'ما يثبت الوفاة خلال أسبوع من الرجوع (3 أيام للدرجة الأولى، يوم للتانية)', 'أبوة': 'شهادة الميلاد خلال أسبوع من الرجوع', 'وضع': 'شهادة طبية بالميعاد المتوقع، وشهادة الميلاد خلال أسبوعين من الولادة', 'رعاية طفل': 'طلب مكتوب بالسبب والمدة', 'امتحانات': 'جدول الامتحانات أو إفادة من جهة الدراسة قبل ما تبدأ', 'حج': 'ما يثبت قبول الحج قبل السفر', 'مخالطة مريض معدي': 'قرار الجهة الطبية بالمخالطة', 'بدون أجر': 'طلب مكتوب بالسبب والمدة' };
function lvStaffByName(n) { n = String(n || ''); for (var c in LV_STAFF) if (n.indexOf(LV_STAFF[c].name) === 0) return c; return ''; }
function lvMan(c) { return LV_STAFF[c].name + ' (' + LV_STAFF[c].job + ')'; }
function lvDays(n) { return n === 1 ? 'يوم' : n === 2 ? 'يومين' : n <= 10 ? n + ' أيام' : n + ' يوم'; }
function lvDaysRange(type, start, end, p) {
  if (start < 0 || end < 0) return 0;
  if (LV_REST.indexOf(type) < 0) return end - start + 1;
  var n = 0; for (var o = start; o <= end; o++) if (!lvRest(o, p)) n++;
  return Math.max(1, n);
}
function lvRest(off, p) { return isFriOff(off) || (!!(p && p.sat) && calDate(off).getDay() === 6); }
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
function lvTypesOf(p) { return LV_TYPES.filter(function (t) { return p && p.f ? t !== 'أبوة' : t !== 'وضع' && t !== 'رعاية طفل'; }); }
function lvDone(r) { return !r.no && r.at >= r.steps.length; }
function lvWaits(r) { return !r.no && r.at < r.steps.length; }
function lvState(r) { return r.no ? 'اترفضت · ' + r.no : lvDone(r) ? 'اتوافق عليها' : 'مستنية ' + lvMan(r.steps[r.at]); }
function lvBal(p, mine) {
  var sum = function (ts) { return mine.reduce(function (a, r) { return a + (ts.indexOf(r.type) >= 0 ? r.days : 0); }, 0); };
  var ann = Math.max(0, (p.ann == null ? 12 : p.ann) - sum(['سنوية', 'عارضة']));
  return { ann: ann, cas: Math.max(0, Math.min(ann, Math.min(p.cas == null ? 5 : p.cas, 7) - sum(['عارضة']))) };
}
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
function lvRouteTo(r) { return lvWaits(r) ? { code: EVT_LVREQ, to: lvMan(r.steps[r.at]) } : { code: EVT_LVDEC, to: r.name + ' ورئيسه، الموارد البشرية (ياسمين أشرف)' }; }
var LF0 = { g: 0, part: -1, who: '', type: '', start: -1, days: 1, sub: '', err: '', bad: null };
function lvForm(self, o) {
  var f = self.state.lf, set = function (x) { self.setState({ lf: Object.assign({}, self.state.lf, { err: '' }, x) }); };
  var g0 = o.groups[f.g] || o.groups[0], g = g0.parts ? g0.parts[f.part] || { list: [] } : g0, one = !g0.parts && g.list.length === 1, p = one ? g.list[0] : g.list.filter(function (x) { return x.id === f.who; })[0], self1 = !!p && p.id === o.me;
  var mine = p ? o.leaves.filter(function (r) { return r.who === p.id && !r.no; }) : [], b = p ? lvBal(p, mine) : null;
  var days = f.days > 0 ? f.days : 1;
  var maxD = f.type && LV_MAX[f.type] ? LV_MAX[f.type] : 365;
  var ready = !!p && !!f.type && f.start >= 0, errs = ready ? lvErrs(p, mine, f.type, days, f.start).concat(o.crowd ? o.crowd(p, f.type, f.start, days) : []) : [];
  var subs = p && p.subs || [], steps = p ? lvSteps(p, o.me, f.type, days) : [];
  return {
    groups: o.groups.map(function (x, i) { return Object.assign({ name: x.name, pick: function () { set({ g: i, part: -1, who: '', type: '', start: -1, days: 1, sub: '', bad: null }); } }, sel(f.g === i)); }), many: o.groups.length > 1,
    split: !!g0.parts, parts: (g0.parts || []).map(function (x, i) { return Object.assign({ name: x.name, pick: function () { set({ part: i, who: '', type: '', start: -1, days: 1, sub: '', bad: null }); } }, sel(f.part === i)); }),
    list: !one && g.list.length > 0, people: g.list.map(function (x) { return Object.assign({ name: x.name + ' · ' + x.job, pick: function () { set({ who: x.id, type: '', start: -1, days: 1, sub: '', bad: null }); } }, sel(!!p && p.id === x.id)); }),
    has: !!p, who: p ? p.name + ' · ' + p.job : '', bal: b ? 'الرصيد الباقي: سنوي ' + b.ann + ' · عارضة ' + b.cas + ' من 7' : '',
    types: lvTypesOf(p).map(function (t) { return Object.assign({ name: t, pick: function () { set({ type: t, start: -1, days: 1, bad: null }); } }, sel(f.type === t)); }),
    cal: calView('اختار يوم البداية من التقويم', f.start, f.bad, function (x) { return lvRest(x, p) ? (isFriOff(x) ? 'الجمعة يوم الراحة' : 'السبت يوم راحة') : ''; }, function (x) { set({ start: x, bad: null }); }, function (x) { set({ bad: x }); }),
    daysCount: days, daysDownOff: days <= 1 ? 'true' : 'false', daysUpOff: days >= maxD ? 'true' : 'false',
    daysDown: function () { if (days > 1) set({ days: days - 1 }); },
    daysUp: function () { if (days < maxD) set({ days: days + 1 }); },
    back: ready && !errs.length ? 'أول يوم شغل بعدها: ' + calName(lvBack(f.type, f.start, days, p)) + (f.type === 'سنوية' || f.type === 'عارضة' ? ' · هيفضل من السنوي ' + lvDays2(b.ann - days) : '') : '',
    hasSubs: subs.length > 0, subs: subs.map(function (n) { return Object.assign({ name: n, pick: function () { set({ sub: n }); } }, sel(f.sub === n)); }),
    warn: errs.join(' · '), docs: f.type ? 'المطلوب: ' + LV_DOCS[f.type] : '',
    steps: steps.map(function (c, i) { var isLast = i === steps.length - 1; return { n: String(i + 1), name: LV_STAFF[c].name, job: LV_STAFF[c].job + (isLast ? ' · الاعتماد النهائي' : ''), bg: isLast ? '#0E6B63' : '#FFFFFF', fg: isLast ? '#FFFFFF' : '#0E6B63' }; }),
    after: !p ? '' : (p.k === 'mix' || (p.k === 'wrk' && lvWhyGM(p, f.type, days)) ? lvWhyGM(p, f.type, days) + ' لازم المدير العام يعتمدها في الآخر. ' : '') + (LV_TODAY.indexOf(f.type) >= 0 ? 'لحد ما الاعتماد يكمل، اليوم بيتسجل «إجازة طارئة تحت الاستكمال» مش غياب.' : (self1 ? 'ماتبدأش الإجازة قبل ما القرار النهائي يوصلك.' : 'الإجازة ماتبدأش قبل ما القرار النهائي يوصل.')),
    err: f.err, btn: errs.length ? 'الطلب مش مستوفي الشروط' : 'ابعت طلب الإجازة', btnBg: errs.length ? '#6F6D66' : '#0E6B63',
    send: function () {
      var miss = [!p && 'مين', !f.type && 'نوع الإجازة', f.start < 0 && 'يوم البداية', p && subs.length && !f.sub && 'البديل'].filter(Boolean);
      if (errs.length) { set({ err: 'مايتبعتش: ' + errs[0] }); return; }
      if (miss.length) { set({ err: 'ناقص: ' + miss.join(' و') }); return; }
      var r = { id: Date.now(), who: p.id, name: p.name, job: p.job, type: f.type, start: f.start, days: days, sub: f.sub, steps: steps, at: 0, no: '', by: o.me, acts: [], hist: [(self1 ? 'طلب شخصي ' : 'طلبها ' + LV_STAFF[o.me].name + ' ') + clock()] };
      o.send(r, p, 'طلب إجازة ' + r.type + ' ' + lvDays(r.days) + ' من ' + calName(r.start) + ' · ' + p.name + (r.sub ? ' · البديل ' + r.sub : ''), lvRouteTo(r));
    }
  };
}
function lvDays2(n) { return n > 0 ? lvDays(n) : 'صفر'; }
function lvCard(self, r, p, mine, act, crowd, decide) {
  var warn = act && p ? lvErrs(p, mine, r.type, r.days, r.start, true).concat(crowd ? crowd(p, r.type, r.start, r.days) : [])[0] || '' : '', b = p ? lvBal(p, mine) : null, last = r.at === r.steps.length - 1;
  var c = r.no ? ['#FBE6E3', '#A11E14', '#E3E1DA'] : lvDone(r) ? ['#E8F3EC', '#1F6A34', '#E3E1DA'] : ['#FDF0DC', '#8A4500', act ? '#C26A00' : '#E3E1DA'], his = r.type === 'سنوية' || r.type === 'عارضة';
  return {
    who: r.name, job: r.job, what: 'إجازة ' + r.type + ' · ' + lvDays(r.days) + ' · من ' + calName(r.start), sub: r.sub ? 'البديل: ' + r.sub : '',
    state: act ? 'مستنية موافقتك' : lvState(r), sbg: c[0], sfg: c[1], bd: c[2], hist: r.hist.join(' ← '),
    next: lvWaits(r) ? 'المسار: ' + r.steps.slice(r.at).map(function (x) { return LV_STAFF[x].name; }).join(' ← ') + ' (اعتماد نهائي)' : '',
    bal: act && b ? (his ? 'الرصيد السنوي: ' + b.ann + ' دلوقتي · ' + Math.max(0, b.ann - r.days) + ' بعد الإجازة' : 'مش بتتخصم من السنوي (الباقي ' + b.ann + ')') : '',
    open: !!act, warn: warn ? 'مش مستوفي الشروط: ' + warn : '', okBg: warn ? '#6F6D66' : '#0E6B63', okLabel: warn ? 'مش مستوفي الشروط' : !act || last ? 'وافق (اعتماد نهائي)' : 'وافق وابعتها لـ ' + LV_STAFF[r.steps[r.at + 1]].name,
    ok: function () { if (warn) return; var n = lvYes(r, act, clock()); decide(n, 'وافق على إجازة ' + r.type + ' ' + lvDays(r.days) + ' · ' + r.name, lvRouteTo(n)); },
    no: function () { self.setState({ lvRej: self.state.lvRej === r.id ? 0 : r.id }); }, rejecting: !!act && self.state.lvRej === r.id,
    reasons: LV_WHYNOT.map(function (w) { return { name: w, pick: function () { var n = lvNope(r, act, w, clock()); decide(n, 'رفض إجازة ' + r.type + ' ' + lvDays(r.days) + ' · ' + r.name + ' · السبب: ' + w, lvRouteTo(n)); } }; })
  };
}

class GateApp extends AppRuntime.View {
  constructor(props) {
    super(props);
    var now = nowMin(), P = WORKERS.map(function (w) { return { st: 'out', arr: null, absent: false, stopped: w.stopped }; });
    var B = BUSES.map(function () { return { arr: null, confirmed: false, left: null }; });
    this.state = {
      rosterReady: false, rosterError: null, dayState: '',  // '' | load | ok | err
      screen: 'login', user: 0, pin: '', pinErr: '', devices: GUARDS.map(function (u) { return u.device; }), online: true,
      log: [], toast: '', lastId: null,
      P: P, B: B, busSel: 0, busMode: '', draftAbs: {}, stay: {},
      wBus: -1, wK: -1, wMode: '', wFrom: '', wQ: '',
      agToday: [], agReq: {}, agKnown: AG_KNOWN.slice(), agRole: '', agName: '', agShot: false, agErr: '', wAg: '',
      visitors: [], expected: [],
      vName: '', vOrg: '', vHost: '', vN: 1, vShot: false, vErr: '',
      vehicles: [], vhTab: 'in', vKind: '', vMat: '', vSup: '', vPlate: '', vGate: -1, vDriver: '', vhShot: false, vhErr: '',
      exitIdx: -1, exitDoc: '', exitLoad: '', exitErr: '', inTab: 'w', lateTab: 'b',
      q: '',
      nwName: '', nwJob: -1, nwG: '', nwShot: false, nwErr: '', nwBus: 0, nwFrom: 'bus',
      vBook: V_BOOK.slice(), vCo: '', vCompany: '', vKnown: false,
      vhBook: VH_BOOK.slice(), vhCo: '', vhCompany: '', vhKnown: false,
      lvs: [], lf: LF0, lvRej: 0,
      askOut: ''
    };
  }
  // بيانات وضع التجربة (?sim). بتتحط بعد ما كشف العمالة يتحمّل، لأنها مبنية على العربيات والعمال.
  simState(P, B) {
    var now = nowMin(), log = [];
    [[0, -18, [3]], [1, -14, []]].forEach(function (x) {
      var bi = x[0], at = now + x[1], bs = BUSES[bi], pr = 0, ab = [];
      if (!bs) return;
      B[bi] = { arr: at, confirmed: true, left: null };
      bs.riders.forEach(function (k, i) {
        var w = WORKERS[k];
        if (w.leave) return;
        if (x[2].indexOf(i) >= 0) { P[k] = { st: 'out', arr: null, absent: true, stopped: w.stopped }; ab.push(w.name); return; }
        P[k] = { st: 'in', arr: at, absent: false, via: 'bus', stopped: w.stopped }; pr++;
      });
      log.push({ m: at, text: 'حضور عربية ' + bs.name + ' · حاضر ' + pr + (ab.length ? ' · غايب: ' + ab.join('، ') : ''), sent: true });
    });
    if (BUSES[2]) {
      B[2] = { arr: now - 2, confirmed: false, left: null };
      log.push({ m: now - 2, text: 'عربية ' + BUSES[2].name + ' وصلت', sent: true });
    }
    log.push({ m: now - 9, text: 'مكتب البراء · حضور تامر إبراهيم موسى، محمد سعد صفتي، حليمة علي إدريس', sent: true });
    log.push({ m: now - 25, text: 'عربية نقل دخلت · ن ص ر 4821 · توريد دقيق · بوابة العربيات 1', sent: true });
    return {
      agReq: { 'إنتاج': 8, 'نظافة': 3, 'مخازن': 0 },
      P: P, B: B, log: log.sort(function (a, b) { return b.m - a.m; }),
      agToday: [{ name: 'تامر إبراهيم موسى', role: 'إنتاج', arr: now - 9, out: null }, { name: 'محمد سعد صفتي', role: 'إنتاج', arr: now - 9, out: null }, { name: 'حليمة علي إدريس', role: 'نظافة', arr: now - 8, out: null }],
      vehicles: [{ plate: 'ن ص ر 4821', kind: 'توريد خامة', mat: 'دقيق', sup: 'مطاحن مصر الوسطى', gateName: 'بوابة العربيات 1', kindCode: 'RAW_IN', driver: 'سعيد', atMs: nowMs() - 25 * 60000, out: null }],
      expected: [{ name: 'مندوب مورد السكر', company: 'شركة السكر والتقطير', org: 'مورد', host: 'أحمد فاروق (المشتريات)', at: now + 80, done: false }]
    };
  }
  snap() { var s = this.state; return JSON.parse(JSON.stringify({ vBook: s.vBook, vhBook: s.vhBook, P: s.P, B: s.B, agToday: s.agToday, agKnown: s.agKnown, visitors: s.visitors, vehicles: s.vehicles, expected: s.expected, lvs: s.lvs })); }
  componentDidMount() {
    this.lastScreenKey = [this.state.screen, this.state.wK, this.state.wBus, this.state.busSel, this.state.busMode].join("|");
    var self = this;
    this.today = dayKey();
    this.timer = setInterval(function () { self.checkSessionExpiry(); self.checkNewDay(); self.forceUpdate(); }, 10000);
    // Another phone may record a truck too, so keep this list in step with the server.
    this.vehTimer = setInterval(function () { if (self.state.screen !== 'login' && self.state.rosterReady) { self.loadVehicles(); self.checkSession(); } }, 15000);
    // Timers sleep while the phone is locked, so also check when the screen comes back.
    this.onVisible = function () { if (!document.hidden) self.checkSession(); };
    document.addEventListener('visibilitychange', this.onVisible);
    // In-memory Supabase lookup tables, populated after login by loadMaps().
    // Keys are name_ar; values are rows from people / buses with { id, code, name_ar }.
    this.peopleByName = {};
    this.busByName = {};
    // Subscribe to Sink's network status if available; otherwise behave as always online.
    this.sinkOff = (typeof Sink !== 'undefined')
      ? Sink.onStatus(function (st) { self.setNetStatus(st); })
      : function () {};
    // Load the live roster from Supabase BEFORE any UI (login/home) becomes usable.
    // Once resolved, restore any persisted session and hydrate today's events.
    this.loadRoster().then(function () {
      // The browser's saved session is shared with the admin and attendance apps.
      // Only a guard's own live session may skip the PIN. A manager's session is
      // left in place for those apps, and the gate stays on the PIN screen.
      var sess = (typeof Sink !== 'undefined' && Sink.currentSession) ? Sink.currentSession() : null;
      var ui = guardIndexFor(sess);
      if (ui >= 0) {
        self.loadDay();
        // The saved login may have been ended on the server, so check it once the screen is up.
        self.setState({ user: ui, screen: 'home' }, function () { self.checkSession(); });
      }
    }).catch(function (e) {
      // loadRoster already set rosterError; nothing else to do here.
      console.warn('[gate] loadRoster failed:', e && e.message);
    });
  }

  // A session that ends mid-shift can't save anything, so ask for the PIN again
  // instead of letting entries be refused silently.
  checkSessionExpiry() {
    if (this.state.screen === 'login' || typeof Sink === 'undefined' || !Sink.currentSession) return;
    var sess = Sink.currentSession();
    if (sess && sessionExpired(sess)) this.endSession();
    else if (this.lost && this.lost.length) this.recover();  // an earlier try had no network
  }
  // Ask the server whether it still accepts this login. false = it does not, and the PIN
  // screen is up; null = could not ask, or someone else signed in meanwhile.
  async checkSession() {
    if (SIM || this.state.screen === 'login' || typeof Sink === 'undefined' || !Sink.sessionAlive) return null;
    var sess = Sink.currentSession(), alive;
    try { alive = await Sink.sessionAlive(); } catch (e) { return null; }
    if (Sink.currentSession() !== sess || this.state.screen === 'login') return null;
    if (!alive) this.endSession();
    return alive;
  }
  endSession() {
    Sink.signOut();
    this.setState({ screen: 'login', pin: '', pinErr: this.lostText() || 'الجلسة انتهت · اكتب رقمك تاني', toast: '', askOut: '' });
  }
  lostText() {
    var L = this.lost || [];
    if (!L.length) return '';
    return L.length === 1 ? '⚠ آخر تسجيل ماتحفظش، سجّله تاني: ' + L[0].text
      : '⚠ ' + L.length + ' حركات ماتحفظتش، سجّلهم تاني: ' + L.slice(0, 5).map(function (x) { return x.text; }).join(' / ') + (L.length > 5 ? ' وغيرهم (كلهم في سجل الوردية)' : '');
  }
  // A save was refused or never arrived. Take it off the screen, so the guard sees only
  // what is really in the database, and tell him what to record again.
  notSaved(entryId, text, msg) {
    if (SIM) return;
    this.lost = this.lost || [];
    if (this.lost.some(function (x) { return x.id === entryId; })) return;
    var l = this.state.log.filter(function (x) { return x.id === entryId; })[0], m = l && l.meta;
    this.lost.push({ id: entryId, m: l ? l.m : nowMin(), text: text, msg: msg, newK: m ? m.newK : null, bus: m ? m.bus : null });
    if (this.state.screen === 'login') this.setState({ pinErr: this.lostText() });
    else this.recover();
  }
  async recover() {
    if (this.recovering) return;
    this.recovering = true;
    try {
      var n, ok;
      if (await this.checkSession() !== true) return;
      do { n = this.commits; await Sink.idle(); ok = await this.hydrateState(); } while (ok !== false && n !== this.commits);
      if (ok !== false) this.showLost();
    } finally { this.recovering = false; }
  }
  // After the day was reloaded: keep the lost lines in the shift log, marked as not saved.
  showLost() {
    var L = this.lost || [];
    if (!L.length) return;
    var text = L.length === 1 && L[0].msg || this.lostText();
    this.lost = [];
    L.forEach(function (x) {
      if (x.newK == null || !WORKERS[x.newK]) return;
      var r = BUSES[x.bus] ? BUSES[x.bus].riders : [], j = r.indexOf(x.newK);
      if (j >= 0) r.splice(j, 1);
      WORKERS[x.newK].removed = true;
    });
    this.setState(function (prev) {
      return { toast: text, log: L.map(function (x) { return { m: x.m, text: x.text, sent: false, sendErr: true, id: x.id, at: 0, before: null, after: null, meta: null }; }).reverse().concat(prev.log).slice(0, LOG_MAX) };
    });
  }

  // Leave days are kept as an offset from today, so move them when the date changes
  // while the screen stays open.
  checkNewDay() {
    var t = dayKey(), n = dayDiff(this.today, t);
    if (!n) return;
    this.today = t;
    this.loadAgencyTargets();
    this.setState(function (prev) { return { lvs: prev.lvs.map(function (r) { return Object.assign({}, r, { start: r.start - n }); }), lf: LF0 }; });
  }

  async loadRoster() {
    if (typeof Sink === 'undefined' || !Sink.get) {
      this.setState({ rosterError: 'Sink client not loaded. Check apps/shared/env.js.' });
      throw new Error('sink_unavailable');
    }
    this.setState({ rosterError: null });
    try {
      var results = await Promise.all([
        Sink.get('/rest/v1/buses?select=id,code,name_ar,origin,shift,is_self_transport,is_stay_at_factory,daily_fare_egp,fine_egp_per_hour,due_offset_min,grace_min&deleted_at=is.null'),
        Sink.get('/rest/v1/people?select=id,code,name_ar,job_ar,kind,role_code,shift,bus_id,stopped_at,deleted_at&deleted_at=is.null'),
        Sink.get('/rest/v1/bus_riders?select=bus_id,person_id,since,until&until=is.null'),
        Sink.get('/rest/v1/agency_roles?select=code,name_ar&deleted_at=is.null&order=sort_order.asc'),
        Sink.get('/rest/v1/agency_workers?select=name_ar,role&deleted_at=is.null'),
        Sink.get('/rest/v1/visitor_book?select=name_ar,company,kind,last_host'),
        Sink.get('/rest/v1/vehicle_book?select=plate,company,kind,material,drivers&deleted_at=is.null'),
        Sink.get('/rest/v1/visit_orgs?select=code,name_ar&deleted_at=is.null&order=sort_order.asc'),
        Sink.get('/rest/v1/vehicle_kinds?select=code,name_ar&deleted_at=is.null&order=sort_order.asc'),
        Sink.get('/rest/v1/material_kinds?select=code,name_ar&deleted_at=is.null&order=sort_order.asc'),
        Sink.get('/rest/v1/gates?select=code,name_ar&deleted_at=is.null&order=sort_order.asc'),
        Sink.get('/rest/v1/enum_options?select=category,code,name_ar&deleted_at=is.null&order=sort_order.asc'),
        Sink.get('/rest/v1/app_settings?select=key,value&order=key.asc'),
        Sink.get('/rest/v1/visa_exemptions?select=person_code'),
      ]);
      var [rawBuses, rawPeople, rawRiders, agencyRoles, agencyWorkers, visitorBook, vehicleBook, visitOrgs, vehicleKinds, materialKinds, gatesRows, enumOptions, appSettings, visaExemptRows] = results;
      buildSettingsFromDb(appSettings || []);
      VISA_EXEMPT = (visaExemptRows || []).map(function (r) { return r.person_code; });
      buildRosterFromDb(rawBuses || [], rawPeople || [], rawRiders || []);
      buildRefDataFromDb({
        agency_roles:    agencyRoles,
        agency_workers:  agencyWorkers,
        visitor_book:    visitorBook,
        vehicle_book:    vehicleBook,
        visit_orgs:      visitOrgs,
        vehicle_kinds:   vehicleKinds,
        material_kinds:  materialKinds,
        gates:           gatesRows,
        enum_options:    enumOptions,
      });
      // Rebuild per-worker + per-bus + reference-backed state slots from the
      // fresh data (state.agKnown / vBook / vhBook started empty at construct).
      var P = WORKERS.map(function (w) { return { st: 'out', arr: null, absent: false, stopped: w.stopped }; });
      var B = BUSES.map(function () { return { arr: null, confirmed: false, left: null }; });
      var devices = GUARDS.map(function (u) { return u.device; });
      this.setState(Object.assign({
        P: P, B: B, devices: devices,
        agKnown: AG_KNOWN.slice(),
        agRole: AG_ROLES[0] || '',
        vBook:   V_BOOK.slice(),
        vhBook:  VH_BOOK.slice(),
        rosterReady: true,
      }, SIM ? this.simState(P, B) : {}));
    } catch (e) {
      this.setState({ rosterError: 'فشل تحميل كشف العمالة — ' + ((e && e.message) || e) });
      throw e;
    }
  }
  componentDidUpdate() {
    // ارجع لأول الصفحة بس لما نفتح شاشة جديدة (مش مع كل دوسة جوه نفس الشاشة)
    var b = this.state;
    var key = [b.screen, b.wK, b.wBus, b.busSel, b.busMode].join('|');
    if (this.lastScreenKey === undefined) { this.lastScreenKey = key; return; }
    if (key === this.lastScreenKey) return;
    this.lastScreenKey = key;
    this.scrollTop();
  }
  scrollTop() {
    var el = this.appEl || (typeof document !== 'undefined' ? document.querySelector('.app') : null);
    try { window.scrollTo(0, 0); } catch (e) {}
    try { if (el && el.scrollIntoView) el.scrollIntoView({ block: 'start' }); } catch (e) {}
    if (el) el.scrollTop = 0;
  }
  componentWillUnmount() {
    clearInterval(this.timer);
    clearInterval(this.vehTimer);
    document.removeEventListener('visibilitychange', this.onVisible);
    if (this.sinkOff) this.sinkOff();
  }
  setNetStatus(st) {
    // Sink status: 'online' | 'trying' | 'offline'
    var s = this.state, on = (st !== 'offline');
    if (on === s.online) return;
    if (!on) {
      this.setState({ online: false, toast: 'النت فصل · سجّل على الورق لحد ما النت يرجع' });
      return;
    }
    this.setState({ online: true, toast: s.toast || '' });
  }
  async loadMaps() {
    // Fetch Supabase people + buses and build name-indexed maps. Called once after login.
    var SB_URL = (typeof window !== 'undefined' && window.SUPABASE_URL) || '';
    var KEY = (typeof window !== 'undefined' && window.SUPABASE_ANON_KEY) || '';
    console.log('[loadMaps] start · url?', !!SB_URL, 'key?', !!KEY);
    if (!SB_URL || !KEY || SB_URL.indexOf('REPLACE_ME') >= 0) { console.warn('[loadMaps] aborted — missing config'); return; }
    var hdrs = { apikey: KEY, Authorization: 'Bearer ' + KEY };
    try {
      var results = await Promise.all([
        fetch(SB_URL + '/rest/v1/people?select=id,code,name_ar,kind&deleted_at=is.null', { headers: hdrs }).then(function (r) { return r.json(); }),
        fetch(SB_URL + '/rest/v1/buses?select=id,code,name_ar&deleted_at=is.null',       { headers: hdrs }).then(function (r) { return r.json(); })
      ]);
      console.log('[loadMaps] fetched · people:', Array.isArray(results[0]) ? results[0].length : results[0], '· buses:', Array.isArray(results[1]) ? results[1].length : results[1]);
      var self = this;
      self.peopleByName = {};
      (results[0] || []).forEach(function (p) { self.peopleByName[p.name_ar] = p; });
      self.busByName = {};
      (results[1] || []).forEach(function (b) { self.busByName[b.name_ar] = b; });
      // expose for DevTools inspection
      if (typeof window !== 'undefined') { window.__gateMaps = { peopleByName: self.peopleByName, busByName: self.busByName }; }
      console.log('[loadMaps] done · busByName keys:', Object.keys(self.busByName));
    } catch (e) {
      console.warn('[loadMaps] failed:', e && e.message);
    }
  }

  // The home screen waits for today's events. Shown any earlier, every bus looks like it
  // has not arrived, and the guard could record it a second time.
  async loadDay() {
    if (SIM) { this.loadMaps(); this.setState({ dayState: 'ok' }); return; }
    this.setState({ dayState: 'load' });
    var done = await Promise.all([this.hydrateState(), this.loadMaps()]);
    this.setState({ dayState: done[0] === false ? 'err' : 'ok' });
    if (done[0] !== false) this.showLost();
  }

  async hydrateState() {
    // Rebuild local state (B[], P[], agToday, visitors, vehicles) from today's Supabase events.
    // Called on page mount after login. Idempotent — safe to call multiple times.
    if (SIM) return;  // simulation keeps its own demo data
    if (typeof Sink === 'undefined' || !Sink.get) { console.log('[hydrateState] Sink not ready'); return; }
    this.loadLeaves();
    this.loadVehicles(true);
    this.loadAgencyTargets();
    try {
      var events = await Sink.get('/rest/v1/v_events_today?order=at_server.asc');
      if (!Array.isArray(events)) events = [];
      console.log('[hydrateState] applying', events.length, 'events');

      // Always start from an empty day, so an event undone after a refresh disappears.
      var B = BUSES.map(function () { return { arr: null, confirmed: false, left: null }; });
      var P = WORKERS.map(function (w) { return { st: 'out', arr: null, absent: false, stopped: w.stopped }; });
      var agToday = [];
      var visitors = [];
      var rollCall = {};

      // Build name → index lookups (match by name_ar from payloads)
      var busIdxByName = {};
      BUSES.forEach(function (b, i) { busIdxByName[b.name] = i; });
      var workerIdxByName = {};
      WORKERS.forEach(function (w, k) { workerIdxByName[w.name] = k; });

      for (var i = 0; i < events.length; i++) {
        var e = events[i], p = e.payload || {}, pn = p.person_name_ar, bn = p.bus_name_ar;
        var bi = (bn && busIdxByName[bn] != null) ? busIdxByName[bn] : -1;
        var k = (pn && workerIdxByName[pn] != null) ? workerIdxByName[pn] : -1;

        switch (e.code) {
          case 'EVT-BUS-ARR':
            if (bi >= 0) B[bi] = Object.assign({}, B[bi], { arr: p.arr_min, confirmed: false });
            break;
          case 'EVT-BUS-DEP':
            if (bi >= 0) B[bi] = Object.assign({}, B[bi], { left: p.left_min });
            break;
          case 'EVT-BUS-FM':
            if (bi >= 0) {
              var fmFld = p.kind === 'departure' ? 'fmL' : 'fm';
              var fmPatch = {};
              fmPatch[fmFld] = { r: p.reason, photo: !!p.has_photo, wit: p.witnesses || [], st: p.status || 'مستني القرار' };
              B[bi] = Object.assign({}, B[bi], fmPatch);
            }
            break;
          case 'EVT-ATT-ARR':
            if (k >= 0 && p.via !== 'self') rollCall[WORKERS[k].bus] = true;
            if (k >= 0) P[k] = Object.assign({}, P[k], { st: 'in', arr: p.arr_min, outAt: null, absent: false, via: p.via || 'bus', lateBy: p.lateness_min || 0, why: p.reason || undefined });
            break;
          case 'EVT-ATT-ABS':
            if (k >= 0) rollCall[WORKERS[k].bus] = true;
            if (k >= 0) P[k] = Object.assign({}, P[k], { st: 'out', arr: null, absent: true });
            break;
          case 'EVT-ATT-OUT':
            if (k >= 0) P[k] = Object.assign({}, P[k], { st: 'out', outAt: p.out_min });
            break;
          case 'EVT-ATT-STOP':
            if (k >= 0) P[k] = Object.assign({}, P[k], { stopped: 'سابقاً' });
            break;
          case 'EVT-ATT-RES':
            if (k >= 0) P[k] = Object.assign({}, P[k], { stopped: null });
            break;
          case 'EVT-ATT-BRK':
            if (k >= 0) P[k] = Object.assign({}, P[k], { st: 'tout', toutAt: p.out_min, reason: p.reason });
            break;
          case 'EVT-ATT-BRK-END':
            if (k >= 0) P[k] = Object.assign({}, P[k], { st: 'in', toutAt: null });
            break;
          case 'EVT-ATT-YARD-OUT':
            if (k >= 0) P[k] = Object.assign({}, P[k], { st: 'yard', yardAt: p.out_min });
            break;
          case 'EVT-ATT-YARD-IN':
            if (k >= 0) P[k] = Object.assign({}, P[k], { st: 'in', yardAt: null });
            break;
          case 'EVT-ATT-OUT-VISA':
          case 'EVT-ATT-OUT-NOVISA':
            if (k >= 0) P[k] = Object.assign({}, P[k], { st: 'out', outAt: p.out_min });
            break;
          case 'EVT-ATT-OT':
            // overtime = worker stayed; keep st='in'; nothing to change beyond already-arrived state
            break;
          case 'EVT-AG-ARR':
            // One row per person: a second arrival means he came back after leaving.
            var agOld = agToday.filter(function (a) { return a.name === p.name_ar; })[0];
            if (agOld) { agOld.out = null; agOld.tout = null; }
            else agToday.push({ name: p.name_ar, role: p.role, arr: p.arr_min, late: p.late_min || 0, out: null, isNew: !!p.first_time });
            break;
          case 'EVT-AG-OUT':
            (function () {
              var idx = -1;
              for (var j = agToday.length - 1; j >= 0; j--) { if (agToday[j].name === p.name_ar && !agToday[j].out) { idx = j; break; } }
              if (idx >= 0) agToday[idx].out = p.out_min;
            })();
            break;
          case 'EVT-AG-OUT-ALL':
            // Only a summary line. Each worker has his own EVT-AG-OUT, so one that failed to
            // save still shows as inside, here and on the dashboards.
            break;
          case 'EVT-AG-BRK':
            (function () {
              var idx = -1;
              for (var j = agToday.length - 1; j >= 0; j--) { if (agToday[j].name === p.name_ar && !agToday[j].out) { idx = j; break; } }
              if (idx >= 0) { agToday[idx].tout = p.out_min; agToday[idx].reason = p.reason; }
            })();
            break;
          case 'EVT-AG-BRK-END':
            (function () {
              var idx = -1;
              for (var j = agToday.length - 1; j >= 0; j--) { if (agToday[j].name === p.name_ar && !agToday[j].out) { idx = j; break; } }
              if (idx >= 0) agToday[idx].tout = null;
            })();
            break;
          case 'EVT-VIS-IN':
            visitors.push({ name: p.name_ar, company: p.company, org: p.kind, host: p.host, n: p.count || 1, at: p.in_min, out: null });
            break;
          case 'EVT-VIS-OUT':
            (function () {
              var idx = -1;
              for (var j = visitors.length - 1; j >= 0; j--) { if (visitors[j].name === p.name_ar && visitors[j].out == null) { idx = j; break; } }
              if (idx >= 0) visitors[idx].out = p.out_min;
            })();
            break;
          // Trucks are not replayed here: they can stay overnight, see loadVehicles().
        }
      }

      // A bus is confirmed once its roll call was saved. Someone who came on his own
      // does not count, or the rest of his bus would never be asked for.
      for (var bb = 0; bb < BUSES.length; bb++) {
        if (B[bb].arr != null && rollCall[bb]) B[bb] = Object.assign({}, B[bb], { confirmed: true });
      }

      // Rebuild the shift log too. These rows have no local before/after snapshot, so
      // undoing one cancels it on the server and reloads the day.
      var self = this, cancelMs = Date.now() - UNDO_MS;
      var fromDb = events.map(function (ev) {
        var at = new Date(ev.at_server), ms = at.getTime();
        return { m: at.getHours() * 60 + at.getMinutes(), text: ev.narrative_ar || ev.code, by: ev.by_person_name || '', sent: true,
          id: (self.uid = (self.uid || 0) + 1), at: ms, before: null, after: null, meta: { code: ev.code, payload: ev.payload },
          serverId: ev.id, fromDb: ms > cancelMs && ev.code !== 'EVT-HR-HIRE' && ev.code !== 'EVT-SEC-SUB' };
      }).reverse().slice(0, LOG_MAX);

      this.setState({ B: B, P: P, agToday: agToday, visitors: visitors, log: fromDb, lastId: null });
      console.log('[hydrateState] done · buses_arrived:', B.filter(function (b) { return b.arr != null; }).length,
                  '· workers_in:', P.filter(function (pp) { return pp.st === 'in'; }).length,
                  '· visitors_in:', visitors.filter(function (v) { return v.out == null; }).length);
    } catch (err) {
      console.warn('[hydrateState] failed:', err && err.message);
      this.setState({ toast: 'فشل تحميل بيانات اليوم من السيرفر · حدّث الصفحة أو راجع النت' });
      return false;
    }
  }
  // Trucks still inside, whatever day they came in. fresh = drop what this phone has and
  // take the server's list (login, or after an undo); otherwise merge the two.
  async loadVehicles(fresh) {
    if (SIM || typeof Sink === 'undefined' || !Sink.get) return;
    try {
      var rows = await Sink.get('/rest/v1/v_vehicles_inside?order=at_server.asc');
      if (!Array.isArray(rows)) rows = [];
      this.setState(function (prev) {
        if (fresh) return { vehicles: rows.map(vehFromRow), exitIdx: -1 };
        if (prev.exitIdx >= 0) return null;  // an exit form is open and points into the list
        return { vehicles: mergeVehicles(prev.vehicles, rows, prev.log) };
      });
    } catch (err) {
      console.warn('[loadVehicles] failed:', err && err.message);
      if (fresh) this.setState({ toast: 'فشل تحميل العربيات اللي جوه من السيرفر · حدّث الصفحة أو راجع النت' });
    }
  }
  // How many workers the agency was asked for today. The view carries the last saved
  // number forward when nobody has set one for today.
  async loadAgencyTargets() {
    if (SIM || typeof Sink === 'undefined' || !Sink.get) return;
    try {
      var rows = await Sink.get('/rest/v1/v_agency_today?select=role,required_count');
      var req = {};
      (rows || []).forEach(function (r) { req[r.role] = r.required_count; });
      this.setState({ agReq: req });
    } catch (err) {
      console.warn('[loadAgencyTargets] failed:', err && err.message);
      this.setState({ toast: 'فشل تحميل المطلوب من مكتب البراء · حدّث الصفحة أو راجع النت' });
    }
  }
  // Save a changed target. Waits for the guard to stop tapping, then sends the last number.
  setAgencyTarget(role, n) {
    var self = this;
    this.setState(function (prev) { var q = Object.assign({}, prev.agReq); q[role] = n; return { agReq: q }; });
    if (SIM || typeof Sink === 'undefined') return;
    this.agReqTimers = this.agReqTimers || {};
    clearTimeout(this.agReqTimers[role]);
    this.agReqTimers[role] = setTimeout(function () {
      var sess = Sink.currentSession && Sink.currentSession();
      Sink.upsert('agency_requirements', { date: dayKey(), role: role, required_count: n, source: 'manual', set_by: (sess && sess.personId) || null }, 'date,role').catch(function (e) {
        console.warn('agency_requirements upsert failed:', e && e.message);
        self.loadAgencyTargets();
        self.setState({ toast: '⚠ المطلوب من المكتب ما اتحفظش على السيرفر · جرّب تاني' });
      });
    }, 700);
  }
  // Undoing a first-time worker also takes his name off the "worked here before" list,
  // so a misspelt name does not stay there for good.
  forgetAgent(meta) {
    if (!meta || meta.code !== 'EVT-AG-ARR' || !meta.payload || !meta.payload.first_time || typeof Sink === 'undefined') return;
    var n = meta.payload.name_ar;
    this.setState(function (prev) { return { agKnown: prev.agKnown.filter(function (x) { return x[0] !== n; }) }; });
    Promise.resolve(this.agBook).then(function () {
      return Sink.update('agency_workers', 'name_ar=eq.' + encodeURIComponent(n), { deleted_at: new Date().toISOString() }, { allowEmpty: true });
    }).catch(function (e) { console.warn('agency_workers undo failed:', e && e.message); });
  }
  // Every leave request ever sent (the balance needs them all), minus the undone ones.
  // Separate from today's events: the first login of the day has none yet.
  async loadLeaves() {
    try {
      var rows = await Sink.get('/rest/v1/events?select=id,code,payload,at_server&code=eq.EVT-LV-REQ&order=at_server.asc');
      if (!Array.isArray(rows)) rows = [];
      var gone = {};
      if (rows.length) {
        var ids = rows.map(function (ev) { return ev.id; });
        var cancels = await Sink.get('/rest/v1/events?select=cancels_event_id&cancels_event_id=gte.' + Math.min.apply(null, ids) + '&cancels_event_id=lte.' + Math.max.apply(null, ids));
        (cancels || []).forEach(function (c) { gone[c.cancels_event_id] = true; });
      }
      // Approval state is not tracked yet, so every request that was not undone counts.
      var lvs = rows.filter(function (ev) { return !gone[ev.id]; }).map(function (ev) {
        var p = ev.payload || {};
        return { id: ev.id, who: p.who || '', name: p.name_ar || '', job: p.job_ar || '', type: p.type || '', start: lvStartOff(p, ev.at_server),
          days: p.days || 1, sub: p.sub || '', steps: p.steps || [], at: 0, no: '', by: p.by || '', acts: [], hist: [] };
      }).filter(function (r) { return r.who && r.type; });
      this.setState({ lvs: lvs });
    } catch (err) {
      console.warn('[loadLeaves] failed:', err && err.message);
      this.setState({ toast: 'فشل تحميل الإجازات من السيرفر · حدّث الصفحة قبل ما تطلب إجازة' });
    }
  }
  go(screen) { this.setState({ screen: screen, toast: screen === 'home' ? this.state.toast : '' }); }
  // One level up from a person's card: the bus page it was opened from, or the home page
  // with the same search still on screen.
  cardBack() {
    var s = this.state, up = { wK: -1, wAg: '', wMode: '', wFrom: '', wQ: '' };
    if (s.wFrom === 'bus') return Object.assign(up, { screen: 'bus' });
    return Object.assign(up, { screen: 'home', wBus: -1, q: s.wQ || s.q });
  }
  // stay = keep the person's card open after saving; otherwise a save goes one level up.
  commit(patch, text, stay, meta) {
    var s = this.state, before = this.snap();
    this.commits = (this.commits || 0) + 1;
    if (!stay && !patch.screen && s.screen === 'worker' && (s.wK >= 0 || s.wAg)) patch = Object.assign({}, patch, this.cardBack());
    var after = this.snap.call({ state: Object.assign({}, s, patch) });
    this.uid = (this.uid || 0) + 1;
    var gu = GUARDS[patch.user != null ? patch.user : s.user] || {}; if (gu.role && text.indexOf(gu.name) < 0) text = text + ' (' + gu.name + ')';
    var entry = { m: nowMin(), text: text, by: gu.name, sent: !!(meta && meta.code) ? false : s.online, id: this.uid, at: nowMs(), before: before, after: after, meta: meta || null, serverId: null };
    var log = [entry].concat(s.log).slice(0, LOG_MAX).map(function (l) { return l.before && nowMs() - l.at > UNDO_MS + 60000 ? Object.assign({}, l, { before: null, after: null }) : l; });
    this.setState(Object.assign({}, patch, { log: log, screen: patch.screen || s.screen, lastId: entry.id,
      toast: s.online ? text : text + ' · اتحفظ على الموبايل' }));
    // Fire-and-forget: if the call site supplied an EVT-* code, post to Supabase.
    // Status transitions are handled by Sink.onStatus → setNetStatus.
    if (meta && meta.code && typeof Sink !== 'undefined') {
      var self = this, entryId = entry.id;
      this.sends = this.sends || {};
      var sending = this.sends[entryId] = Sink.log(meta.code, meta.payload || {}, text);
      sending.then(function (row) {
        if (!row) return;
        self.setState(function (prev) {
          return { log: prev.log.map(function (l) { return l.id === entryId ? Object.assign({}, l, { serverId: row.id, sent: true }) : l; }) };
        });
      }).catch(function (e) {
        console.warn('Sink.log failed for ' + meta.code + ':', e && e.message);
        self.setState(function (prev) {
          return {
            toast: text + ' · ⚠ مش اتحفظ على السيرفر · راجع النت',
            log: prev.log.map(function (l) { return l.id === entryId ? Object.assign({}, l, { sendErr: true }) : l; })
          };
        });
        self.notSaved(entryId, text);
      });
    }
    return entry.id;  // so batch sites can attach per-item server ids later
  }
  // Roll-call, bus-departure and agency-bulk-out send one event per person. The log
  // line only says "sent" once all of them are saved, and says how many were not.
  // Each promise resolves to the saved row, or null when that person's event failed.
  trackBatch(entryId, promises) {
    if (!promises.length) return;
    var self = this, mark = function (patch, toast) {
      self.setState(function (prev) {
        return Object.assign({ log: prev.log.map(function (l) { return l.id === entryId ? Object.assign({}, l, patch) : l; }) }, toast ? { toast: toast } : {});
      });
    };
    mark({ sent: false });
    this.batches = this.batches || {};
    this.batches[entryId] = Promise.all(promises).then(function (rows) {
      var ids = rows.filter(function (r) { return r && r.id; }).map(function (r) { return r.id; }), lost = rows.length - ids.length;
      if (lost) {
        var l = self.state.log.filter(function (x) { return x.id === entryId; })[0], msg = '⚠ ' + lost + ' من ' + rows.length + ' ما اتحفظوش على السيرفر · راجع الأسامي وسجّلهم تاني';
        mark({ sent: false, sendErr: true }, msg);
        self.notSaved(entryId, l ? l.text : msg, msg);
      }
      else mark({ sent: true });
      return ids;
    });
  }
  canUndoEntry(l) { return !!(l && (l.before || l.fromDb) && !l.undone && nowMs() - l.at < UNDO_MS); }
  undoEntry(id) {
    var s = this.state, l = s.log.filter(function (x) { return x.id === id; })[0];
    if (!this.canUndoEntry(l)) { this.setState({ toast: 'مينفعش تتلغي · عدى عليها أكتر من 3 دقايق' }); return; }
    if (l.fromDb) { this.undoFromDb(l); return; }
    var cur = this.snap(), patch = {};
    for (var key in l.before) {
      var r = revert3(l.before[key], l.after[key], cur[key], !!UNDO_IDX[key]);
      if (!r.ok) { this.setState({ toast: 'مينفعش تتلغي لوحدها · اتعمل عليها تعديل بعدها، الغي الأحدث الأول' }); return; }
      patch[key] = r.v;
    }
    if (l.meta && l.meta.newK != null) {
      var bs = BUSES[l.meta.bus], j = bs ? bs.riders.indexOf(l.meta.newK) : -1;
      if (j >= 0) bs.riders.splice(j, 1);
      if (WORKERS[l.meta.newK]) WORKERS[l.meta.newK].removed = true;
    }
    var text = 'اتلغت: ' + l.text;
    var log = [{ m: nowMin(), text: text, sent: s.online, id: (this.uid = (this.uid || 0) + 1), at: nowMs(), isUndo: true }]
      .concat(s.log.map(function (x) { return x.id === id ? Object.assign({}, x, { undone: true, before: null, after: null }) : x; })).slice(0, LOG_MAX);
    this.setState(Object.assign(patch, { log: log, lastId: null, toast: text }));
    // Fire-and-forget: tell Supabase the original event(s) were cancelled.
    if (typeof Sink !== 'undefined' && l) {
      // Single-event commits
      // The entry may still be on its way, so wait for its server id before cancelling it.
      var self = this, sent = l.meta && l.meta.code ? (l.serverId ? Promise.resolve({ id: l.serverId }) : (this.sends || {})[l.id]) : null;
      if (sent) {
        sent.catch(function () { return null; }).then(function (row) {
          return row && row.id ? Sink.cancel(row.id, l.meta.code, l.meta.payload || {}, l.text) : null;
        }).then(function () { self.forgetAgent(l.meta); }).catch(function (e) {
          console.warn('Sink.cancel failed:', e && e.message);
          self.setState({ toast: '⚠ الإلغاء ما اتحفظش على السيرفر · حدّث الصفحة وجرّب تاني' });
        });
      }
      // Batch commits (roll-call, bus-departure, agency-bulk-out) — cancel each per-item event.
      var batch = (this.batches || {})[l.id];
      if (batch) {
        batch.then(function (ids) {
          return Promise.all(ids.map(function (sid) { return Sink.cancel(sid, null, {}, l.text); }));
        }).catch(function (e) {
          console.warn('Sink.cancel (batch) failed:', e && e.message);
          self.setState({ toast: '⚠ الإلغاء ما اتحفظش كله على السيرفر · حدّث الصفحة وراجع الأسامي' });
        });
      }
    }
  }
  // Undo an entry that was loaded from the server (after a refresh). Only the newest
  // one can go, because later entries may depend on it.
  undoFromDb(l) {
    // "Everyone out" was saved as one line plus one event per worker: undo them together.
    var bulk = l.meta.code !== 'EVT-AG-OUT-ALL' ? [] : this.state.log.filter(function (x) {
      var q = x.meta && x.meta.payload;
      return !x.undone && x.serverId && x.meta && x.meta.code === 'EVT-AG-OUT' && q && q.bulk && q.out_min === l.meta.payload.out_min;
    });
    var self = this, newest = this.state.log.filter(function (x) { return !x.undone && !x.isUndo && bulk.indexOf(x) < 0; })[0];
    if (newest && newest.id !== l.id) { this.setState({ toast: 'مينفعش تتلغي لوحدها · الغي الأحدث الأول' }); return; }
    if (this.undoing) return;
    this.undoing = true;
    Promise.all([l].concat(bulk).map(function (x) { return Sink.cancel(x.serverId, x.meta.code, x.meta.payload || {}, x.text); })).then(function () {
      self.forgetAgent(l.meta);
      return self.hydrateState();
    }).then(function () {
      self.undoing = false;
      self.setState({ toast: 'اتلغت: ' + l.text });
    }).catch(function (e) {
      self.undoing = false;
      console.warn('Sink.cancel failed:', e && e.message);
      self.setState({ toast: '⚠ الإلغاء ما اتحفظش على السيرفر · جرّب تاني' });
    });
  }
  renderVals() {
    NIGHT = !!(this.props.nightShift ?? false);
    var s = this.state, self = this, now = nowMin(), d = new Date();
    // Early return while the DB roster is still loading or failed to load — downstream
    // computations assume GUARDS/BUSES/WORKERS are populated.
    var dayWait = s.rosterReady && s.screen !== 'login' && (s.dayState === 'load' || s.dayState === 'err');
    if (!s.rosterReady || dayWait) {
      var loadErr = dayWait ? (s.dayState === 'err' ? 'فشل تحميل حركات النهارده. راجع النت وجرّب تاني.' : '') : s.rosterError;
      return {
        appRef: this.appRef || (this.appRef = function (el) { self.appEl = el; }),
        dateText: dateText(d), timeText: hm(now),
        rosterReady: false,
        rosterLoading: !loadErr, loadingText: dayWait ? 'جاري تحميل حركات النهارده...' : 'جاري تحميل كشف العمالة...',
        hasRosterError: !!loadErr, loadErrTitle: dayWait ? 'فشل تحميل بيانات اليوم' : 'فشل تحميل الكشف',
        rosterError: loadErr || '',
        retryRoster: function () { if (dayWait) self.loadDay(); else self.loadRoster(); },
        // Everything else false/empty so no other screen renders.
        isLogin: false, isRegister: false, isIn: false, isHome: false,
        isBus: false, isAgency: false, isWorker: false, isVisitor: false,
        isVehicle: false, isLate: false, isInside: false, isLog: false, isNewW: false,
        hasError: false, toast: '', hasBack: false,
      };
    }
    var go = function (n) { return function () { self.go(n); }; };
    var g = GUARDS[s.user], P = s.P, B = s.B;
    if (P.length < WORKERS.length) P = P.concat(WORKERS.slice(P.length).map(function () { return { st: 'out', arr: null, absent: false }; }));
    var setPk = function (patches) { var np = P.slice(); Object.keys(patches).forEach(function (k) { np[k] = Object.assign({}, np[k], patches[k]); }); return np; };
    var setB = function (bi, patch) { var nb = s.B.slice(); nb[bi] = Object.assign({}, nb[bi], patch); return nb; };
    // ----- Supabase payload helpers -----
    // Every event's payload carries name_ar (human readable) + code (stable business key)
    // + id (uuid, resolved after login). Dashboards join on code; name is a human fallback.
    var payloadBus = function (bi) {
      var bs = BUSES[bi] || {};
      var b = self.busByName && self.busByName[bs.name];
      return { bus_name_ar: bs.name || null, bus_code: b ? b.code : null, bus_id: b ? b.id : null };
    };
    var payloadPerson = function (k) {
      var w = WORKERS[k] || {};
      var p = self.peopleByName && self.peopleByName[w.name];
      return { person_name_ar: w.name || null, person_code: p ? p.code : null, person_id: p ? p.id : null, job_ar: w.job || null, bus_name_ar: BUSES[w.bus] ? BUSES[w.bus].name : null };
    };
    var payloadAt = function () { return { at_min: now }; };
    var stOf = function (k) {
      var w = WORKERS[k], p = P[k];
      if (p.st === 'in') return { t: 'جوه من ' + hm(p.arr) + (p.via === 'self' && !BUSES[w.bus].self ? ' · جه لوحده' + (p.chg ? ' · ' + p.chg : '') : ''), bg: '#E8F3EC', fg: '#1F6A34' };
      if (p.st === 'yard') return { t: 'في الساحة من ' + hm(p.yardAt), bg: '#E0F2FE', fg: '#0369A1' };
      if (p.st === 'tout') return { t: (p.reason === 'بريك' ? 'في البريك من ' : p.reason === 'صلاة' ? 'في الصلاة من ' : p.reason === 'راحة استثنائية' ? 'راحة استثنائية من ' : 'برة بإذن من ') + hm(p.toutAt), bg: '#FDF0DC', fg: '#8A4500' };
      if (p.outAt != null) return { t: 'انصرف ' + hm(p.outAt), bg: '#F4F3EF', fg: '#5F5E58' };
      if (p.stopped) return { t: 'متوقف عن الحضور', bg: '#EFEDE8', fg: '#5F5E58' };
      if (w.leave) return { t: w.leave, bg: '#E6EEF7', fg: '#1D4E89' };
      if (p.absent) return { t: 'غايب', bg: '#FBE4E2', fg: '#A11E14' };
      return { t: 'لسه ما جاش', bg: '#F4F3EF', fg: '#5F5E58' };
    };

    // ===== الدخول =====
    // Login flow:
    //  * If Sink is configured (SUPABASE_URL set), call validate_pin RPC which checks the
    //    bcrypt hash server-side and auto-emits EVT-SEC-SUB for substitutes.
    //  * Otherwise fall back to the local GUARDS array (dev-without-supabase mode).
    var pinDots = [0, 1, 2, 3, 4].map(function (i) { return { bg: i < s.pin.length ? '#1B1B18' : 'transparent' }; });
    var sinkReady = (typeof Sink !== 'undefined')
      && (typeof window !== 'undefined')
      && window.SUPABASE_URL
      && window.SUPABASE_URL.indexOf('REPLACE_ME') < 0;
    var pinKeys = pad(function (k) {
      var p = (self.state.pin + k).slice(0, 5);
      if (p.length < 5) { self.setState({ pin: p, pinErr: '' }); return; }
      if (sinkReady) {
        // Server-side PIN validation.
        self.setState({ pin: '', pinErr: '', toast: 'بتتأكد...' });
        Sink.validatePin(p, Sink.deviceFingerprint()).then(function (r) {
          if (!r || !r.ok) {
            self.setState({ pin: '', pinErr: 'الرقم غلط · جرّب تاني', toast: '' });
            return;
          }
          // app_login accepts every PIN in the factory. The gate is for guards only,
          // otherwise a manager would be recording under a guard's name.
          var ui = guardIndexFor(r);
          if (ui < 0) {
            Sink.signOut(r);
            self.setState({
              pin: '', toast: '',
              pinErr: r.appRole === 'guard' ? 'اسمك مش في كشف الأمن · حدّث الصفحة وجرّب تاني' : 'الرقم ده مش لفرد أمن'
            });
            return;
          }
          Sink.setSession(r);
          self.loadDay();
          self.setState({
            pin: '', pinErr: '', user: ui, screen: 'home',
            toast: r.isSubstitute ? r.nameAr + ' دخل بديل ' + SEC_HEAD + ' النهارده · اتبلّغ المدير العام والـ HR' : ''
          });
        }).catch(function (e) {
          self.setState({ pin: '', pinErr: 'في مشكلة في النت · جرّب تاني بعد شوية', toast: '' });
        });
        return;
      }
      // ---- Local fallback (no Supabase) ----
      var ui = -1; GUARDS.forEach(function (u, i) { if (u.pin === p) ui = i; });
      if (ui < 0) { self.setState({ pin: '', pinErr: 'الرقم غلط · جرّب تاني' }); return; }
      var dv = self.state.devices[ui];
      if (dv === 'other') { self.setState({ pin: '', pinErr: 'الرقم ده متسجل على موبايل تاني · كلّم ' + SEC_HEAD + ' فرد الأمن' }); return; }
      if (dv == null) { self.setState({ pin: '', user: ui, screen: 'register' }); return; }
      if (GUARDS[ui].sub) { self.commit({ pin: '', pinErr: '', user: ui, screen: 'home' }, GUARDS[ui].name + ' دخل بديل ' + SEC_HEAD + ' النهارده · EVT-SEC-SUB → HR، المدير العام، ' + SEC_HEAD, true); return; }
      self.setState({ pin: '', pinErr: '', user: ui, screen: 'home', toast: '' });
    }, function () { self.setState({ pin: '', pinErr: '' }); }, function () { self.setState({ pin: self.state.pin.slice(0, -1) }); });

    // ===== العربيات (أتوبيسات الموظفين) =====
    var busStatus = function (bi) {
      var b = B[bi], due = busDue(bi, now), bs = BUSES[bi];
      var act0 = bs.riders.filter(function (k) { return !P[k].stopped; });
      var pres = act0.filter(function (k) { return P[k].st !== 'out' || P[k].outAt != null; }).length;
      var exp = act0.filter(function (k) { return !WORKERS[k].leave; }).length;
      if (bs.self) return { t: 'حضر ' + pres + ' من ' + exp, fg: pres ? '#1F6A34' : '#5F5E58', bg: '#F4F3EF', bd: '#E3E1DA', tile: '#FFFFFF' };
      var dpi = depInfo(bi, b, now);
      if (b.left != null) return { t: 'مشيت ' + hm(b.left) + (dpi ? ' · متأخرة ' + fmtDur(dpi.late) + (b.fmL ? ' · عذر قهري' : ' · على السواق') : ''), fg: dpi ? '#8A4500' : '#5F5E58', bg: dpi ? '#FDF0DC' : '#F4F3EF', bd: '#E3E1DA', tile: '#FFFFFF' };
      if (dpi) return { t: depTxt(dpi) + (b.fmL ? ' · عذر قهري' : ''), fg: '#A11E14', bg: '#FBE4E2', bd: '#A11E14', tile: '#FFFFFF' };
      if (b.arr == null) {
        if (now > due + GRACE) return { t: 'متأخرة ' + fmtDur(now - due) + ' · ميعادها ' + hm(due), fg: '#A11E14', bg: '#FBE4E2', bd: '#A11E14', tile: '#FFFFFF' };
        return { t: 'ميعادها ' + hm(due), fg: '#5F5E58', bg: '#F4F3EF', bd: '#E3E1DA', tile: '#FFFFFF' };
      }
      var late = b.arr - due > GRACE ? ' · متأخرة ' + fmtDur(b.arr - due) + (b.fm ? ' · عذر قهري' : '') : '';
      if (!b.confirmed) return { t: 'وصلت ' + hm(b.arr) + late + ' · علّم الغياب', fg: '#8A4500', bg: '#FDF0DC', bd: '#C26A00', tile: '#FFFBF4' };
      return { t: 'وصلت ' + hm(b.arr) + late + ' · ' + pres + ' من ' + exp, fg: late ? '#8A4500' : '#1F6A34', bg: late ? '#FDF0DC' : '#E8F3EC', bd: '#E3E1DA', tile: '#FFFFFF' };
    };
    var agIn = s.agToday.filter(function (a) { return a.out == null; });
    var busTiles = BUSES.map(function (bs, bi) {
      var st = busStatus(bi);
      return { name: bs.name, from: (function () { var n = bs.riders.filter(function (k) { return !P[k].stopped; }).length; return bs.self ? bs.from + ' · ' + n : 'من ' + bs.from + ' · ' + n + ' راكب'; })(), sub: st.t, fg: st.fg, bd: st.bd, bg: st.tile,
        open: function () { self.setState({ screen: 'bus', busSel: bi, busMode: '', draftAbs: {}, stay: {}, toast: '' }); } };
    }).concat([{ name: 'مكتب البراء', from: 'عمالة مؤقتة', sub: 'جه ' + s.agToday.length + ' من ' + AG_ROLES.reduce(function (t, r) { return t + (s.agReq[r] || 0); }, 0) + ' مطلوبين', fg: '#1D4E89', bd: '#E3E1DA', bg: '#FFFFFF', open: go('agency') }]);

    var bi = s.busSel, bsel = BUSES[bi], bst = busStatus(bi), bb = B[bi];
    var checking = bb.arr != null && !bb.confirmed, leaving = s.busMode === 'leave';
    var riders = bsel.riders.filter(function (k) { return !P[k].stopped; });
    var stoppedRows = bsel.riders.filter(function (k) { return P[k].stopped; }).map(function (k) {
      var w = WORKERS[k];
      return { name: w.name, sub: w.job + ' · متوقف من ' + P[k].stopped, back: function () { var o = {}; o[k] = { stopped: null }; self.commit({ P: setPk(o) }, 'رجع للشغل · ' + w.name + ' (عربية ' + bsel.name + ') · اتبلّغ الـ HR', false, { code: 'EVT-ATT-RES', payload: payloadPerson(k) }); } };
    });
    var cntAbs = riders.filter(function (k) { return !WORKERS[k].leave && P[k].arr == null && s.draftAbs[k]; }).length;
    var cntSelf = riders.filter(function (k) { return P[k].arr != null && !bb.confirmed && P[k].via !== 'bus'; }).length;
    var cntLv = riders.filter(function (k) { return WORKERS[k].leave; }).length;
    var cntPr = riders.length - cntAbs - cntLv - cntSelf;
    var inRiders = riders.filter(function (k) { return P[k].st === 'in' && !P[k].chg; });
    var cntStay = inRiders.filter(function (k) { return s.stay[k]; }).length;
    var shiftEndBus = busEnd(bi, now);
    var depI = depInfo(bi, bb, now), arrLateB = bb.arr != null && bb.arr - busDue(bi, now) > GRACE;
    var fk = depI && (bb.fm || !arrLateB) ? 'fmL' : 'fm';
    var rosterRows = riders.map(function (k) {
      var w = WORKERS[k], p = P[k], st = stOf(k);
      var r = { name: w.name, sub: w.job + ' · ' + w.place, two: false, one: false, tagOn: false, bd: '#E3E1DA', openAria: 'افتح كارت ' + w.name,
        open: function () { self.setState({ screen: 'worker', wBus: bi, wK: k, wAg: '', wMode: '', wFrom: 'bus', toast: '' }); } };
      if (checking && !w.leave && p.arr == null) {
        var ab = !!s.draftAbs[k], a = sel(!ab), b = selRed(ab);
        var tog = function (v) { return function () { var da = Object.assign({}, self.state.draftAbs); if (v) da[k] = true; else delete da[k]; self.setState({ draftAbs: da }); }; };
        return Object.assign(r, { two: true, bd: ab ? '#A11E14' : '#E3E1DA', aLabel: 'حاضر', aPress: tog(false), aOn: a.on, aBg: a.bg, aFg: a.fg, aBd: a.bd, bLabel: 'غايب', bPress: tog(true), bOn: b.on, bBg: b.bg, bFg: b.fg, bBd: b.bd });
      }
      if (leaving && p.st === 'in' && !p.chg) {
        var stay = !!s.stay[k], a2 = sel(!stay), b2 = sel(stay);
        var tg = function (v) { return function () { var sy = Object.assign({}, self.state.stay); if (v) sy[k] = true; else delete sy[k]; self.setState({ stay: sy }); }; };
        return Object.assign(r, { two: true, aLabel: 'ماشي', aPress: tg(false), aOn: a2.on, aBg: a2.bg, aFg: a2.fg, aBd: a2.bd, bLabel: 'أوفرتايم', bPress: tg(true), bOn: b2.on, bBg: b2.bg, bFg: b2.fg, bBd: b2.bd });
      }
      if ((bb.confirmed || bsel.self) && p.st === 'out' && p.arr == null && !w.leave && !leaving) {
        return Object.assign(r, { one: true, canStop: canStopW(w), bd: bsel.self ? '#E3E1DA' : '#A11E14', aLabel: bsel.self ? 'حضور' : 'وصل لوحده', aPress: function () { self.setState({ screen: 'worker', wBus: bi, wK: k, wMode: '', wFrom: 'bus', toast: '' }); },
          stop: function () { var d0 = new Date(), o = {}; o[k] = { stopped: d0.getDate() + '/' + (d0.getMonth() + 1), absent: false }; self.commit({ P: setPk(o) }, 'متوقف عن الحضور · ' + w.name + ' (عربية ' + bsel.name + ') · اتبلّغ الـ HR', false, { code: 'EVT-ATT-STOP', payload: payloadPerson(k) }); } });
      }
      if (bb.arr == null && !w.leave && !bsel.self) return r;
      return Object.assign(r, { tagOn: true, tag: p.st === 'in' && p.via === 'self' && !bsel.self ? 'جه لوحده' : st.t.replace(/ من .*$/, ''), tagBg: st.bg, tagFg: st.fg });
    });

    // ===== موظف لوحده =====
    var W = s.wK >= 0 ? WORKERS[s.wK] : null;
    var wActs = [], wWarn = '', wSt = { t: '', bg: '#F4F3EF', fg: '#1B1B18' };
    var act = function (lab, sub, kind, fn) {
      var c = kind === 'main' ? { bg: '#0E6B63', fg: '#FFFFFF', bd: '#0E6B63', h: '84px', size: '24px' } : kind === 'warn' ? { bg: '#FFFFFF', fg: '#8A4500', bd: '#C26A00', h: '68px', size: '19px' } : kind === 'bad' ? { bg: '#FFFFFF', fg: '#A11E14', bd: '#A11E14', h: '68px', size: '19px' } : { bg: '#FFFFFF', fg: '#0E6B63', bd: '#0E6B63', h: '68px', size: '19px' };
      return Object.assign(c, { label: lab, sub: sub, press: fn });
    };
    var toutReasons = [], chgOpts = [];
    if (W) {
      var p = P[W.k], S = shiftStart(W.g, now), E = S + SHIFT_LEN, nm = W.name, bn = BUSES[W.bus].stay ? ' (بيات في المصنع)' : BUSES[W.bus].self ? ' (جاي لوحده)' : ' (عربية ' + BUSES[W.bus].name + ')';
      var one = function (patch) { var o = {}; o[W.k] = patch; return setPk(o); };
      wSt = stOf(W.k);
      if (p.stopped) {
        wWarn = 'متعلّم إنه متوقف عن الحضور من ' + p.stopped + '. لو رجع يشتغل دوس «رجع للشغل» وبعدين سجّل حضوره.';
        wActs.push(act('رجع للشغل', 'هيرجع لكشف عربيته وهيتبلّغ الـ HR', 'main', function () { self.commit({ P: one({ stopped: null }) }, 'رجع للشغل · ' + nm + bn + ' · اتبلّغ الـ HR', true, { code: 'EVT-ATT-RES', payload: payloadPerson(W.k) }); }));
      } else if (p.st === 'in') {
        if (!s.wMode) {
          if (now < E - 5) {
            wWarn = 'لسه بدري على ميعاد الانصراف (' + hm(E) + ') · فاضل ' + fmtDur(E - now) + '. معاه تأشيرة خروج؟';
            if (isManagerKind(W) || !needsVisa(W)) {
              wActs.push(act('انصراف بإذن من رئيسه', 'هيتسجل انصراف بدري بإذن', 'alt', function () { self.commit({ P: one({ st: 'out', outAt: now }), wMode: '' }, 'انصراف بدري بإذن · ' + nm + bn + ' · قبل الميعاد بـ ' + fmtDur(E - now), false, { code: 'EVT-ATT-OUT', payload: Object.assign(payloadPerson(W.k), { out_min: now, permission: true, early_by_min: E - now }) }); }));
              wActs.push(act('انصراف من غير إذن', 'هيتبلّغ رئيسه والـ HR', 'bad', function () { self.commit({ P: one({ st: 'out', outAt: now }), wMode: '' }, 'انصراف بدري من غير إذن · ' + nm + bn + ' · اتبلّغ رئيسه والـ HR', false, { code: 'EVT-ATT-OUT', payload: Object.assign(payloadPerson(W.k), { out_min: now, permission: false, early_by_min: E - now }) }); }));
            } else {
              wActs.push(act('معاه تأشيرة', 'انصراف بدري بتأشيرة خروج', 'alt', function () { self.commit({ P: one({ st: 'out', outAt: now }), wMode: '' }, 'انصراف بدري معاه تأشيرة · ' + nm + bn + ' · قبل الميعاد بـ ' + fmtDur(E - now), false, { code: 'EVT-ATT-OUT-VISA', payload: Object.assign(payloadPerson(W.k), { out_min: now, early_by_min: E - now }) }); }));
              wActs.push(act('من غير تأشيرة', 'هيتبلّغ رئيسه والـ HR', 'bad', function () { self.commit({ P: one({ st: 'out', outAt: now }), wMode: '' }, 'انصراف بدري من غير تأشيرة · ' + nm + bn + ' · اتبلّغ رئيسه والـ HR', false, { code: 'EVT-ATT-OUT-NOVISA', payload: Object.assign(payloadPerson(W.k), { out_min: now, early_by_min: E - now }) }); }));
            }
          } else {
            wActs.push(act('انصراف', 'الساعة ' + hm(now), 'main', function () { self.commit({ P: one({ st: 'out', outAt: now }), wMode: '' }, 'انصراف لوحده · ' + nm + bn, false, { code: 'EVT-ATT-OUT', payload: Object.assign(payloadPerson(W.k), { out_min: now, permission: true }) }); }));
          }
          var brkLeft = Math.max(0, BRK_TOTAL - (p.brk || 0)), prN = p.pray || 0;
          // البريك والصلاة بيتسجلوا من شاشة المشرفين والمهندسين (مش من الأمن)
          if (false) wActs.splice(0, 0, act('بريك أو صلاة', 'باقي من ساعة البريك ' + brkLeft + ' د · صلاة ' + prN + ' من ' + PRAY_N, 'alt', function () { self.setState({ wMode: 'brk' }); }));
          wActs.push(act('خروج مؤقت بإذن', 'مشوار وراجع', 'warn', function () { self.setState({ wMode: 'tout' }); }));
          wActs.push(act('نقل للساحة الخارجية', 'جوه المصنع بس في الساحة', 'alt', function () { self.commit({ P: one({ st: 'yard', yardAt: now }) }, 'نقل للساحة الخارجية · ' + nm + bn, false, { code: 'EVT-ATT-YARD-OUT', payload: Object.assign(payloadPerson(W.k), { out_min: now }) }); }));
        }
        var goOut = function (r, extra, txt) { self.commit({ P: one(Object.assign({ st: 'tout', toutAt: now, reason: r }, extra || {})), wMode: '' }, txt, false, { code: 'EVT-ATT-BRK', payload: Object.assign(payloadPerson(W.k), { kind: r === 'بريك' ? 'break' : r === 'صلاة' ? 'prayer' : r === 'راحة استثنائية' ? 'rest' : 'permission', reason: r, out_min: now, rest_why: (extra && extra.restWhy) || null }) }); };
        if (s.wMode === 'brk') toutReasons = [
          { name: 'بريك · باقي ' + Math.max(0, BRK_TOTAL - (p.brk || 0)) + ' د', pick: function () { goOut('بريك', null, 'بريك · ' + nm + bn + ' · باقيله ' + Math.max(0, BRK_TOTAL - (p.brk || 0)) + ' د من الساعة'); } },
          { name: 'صلاة · ' + PRAY_MIN + ' د', pick: function () { goOut('صلاة', null, 'صلاة · ' + nm + bn + ' · رقم ' + ((p.pray || 0) + 1) + ' النهارده'); } },
          { name: 'راحة استثنائية (بسبب)', pick: function () { self.setState({ wMode: 'rest' }); } }
        ];
        else if (s.wMode === 'rest') toutReasons = REST_REASONS.map(function (r) { return { name: r, pick: function () { goOut('راحة استثنائية', { restWhy: r }, 'راحة استثنائية · ' + nm + bn + ' · السبب: ' + r + ' · اتبلّغ المشرف'); } }; });
        else toutReasons = TOUT_REASONS.map(function (r) { return { name: r, pick: function () { self.commit({ P: one({ st: 'tout', toutAt: now, reason: r }), wMode: '' }, 'خروج بإذن · ' + nm + bn + ' · ' + r, false, { code: 'EVT-ATT-BRK', payload: Object.assign(payloadPerson(W.k), { kind: 'permission', reason: r, out_min: now }) }); } }; });
      } else if (p.st === 'tout') {
        var dur = now - p.toutAt, isBrk = BRK_KINDS.indexOf(p.reason) >= 0;
        var brkNow = (p.brk || 0) + (p.reason === 'بريك' ? dur : 0);
        var prayOver = p.reason === 'صلاة' ? Math.max(0, dur - PRAY_MIN) : 0, prayExtra = p.reason === 'صلاة' && (p.pray || 0) >= PRAY_N;
        if (prayExtra) brkNow += dur, prayOver = 0;
        var brkOver = Math.max(0, brkNow - BRK_TOTAL) - Math.max(0, (p.brk || 0) - BRK_TOTAL);
        var addLate = brkOver + prayOver;
        var label = p.reason === 'بريك' ? 'في البريك' : p.reason === 'صلاة' ? 'في الصلاة' : p.reason === 'راحة استثنائية' ? 'راحة استثنائية (' + p.restWhy + ')' : 'برة بإذن · ' + p.reason;
        var left = p.reason === 'بريك' || prayExtra ? ' · باقي من الساعة ' + Math.max(0, BRK_TOTAL - brkNow) + ' د' : p.reason === 'صلاة' ? ' · باقي ' + Math.max(0, PRAY_MIN - dur) + ' د' : '';
        wSt = { t: label + ' من ' + hm(p.toutAt) + ' · بقاله ' + fmtDur(dur) + left, bg: addLate ? '#FBE4E2' : '#FDF0DC', fg: addLate ? '#A11E14' : '#8A4500' };
        if (addLate) wWarn = (prayOver ? 'عدّى الـ ' + PRAY_MIN + ' دقايق بتوع الصلاة بـ ' + fmtDur(prayOver) : 'عدّى ساعة البريك بـ ' + fmtDur(brkOver)) + '. الزيادة هتتحسب تأخير وتتخصم من ساعات الشغل.';
        wActs.push(act(isBrk ? 'رجع' : 'رجع من الإذن', 'الساعة ' + hm(now) + (addLate ? ' · متأخر ' + fmtDur(addLate) : ''), 'main', function () {
          var patch = { st: 'in', toutAt: null, breaks: (p.breaks || []).concat([{ r: p.reason, why: p.restWhy || '', from: p.toutAt, to: now, dur: dur, late: addLate }]) };
          if (p.reason === 'بريك' || prayExtra) patch.brk = brkNow;
          if (p.reason === 'صلاة' && !prayExtra) patch.pray = (p.pray || 0) + 1;
          if (p.reason === 'راحة استثنائية') patch.rest = (p.rest || 0) + dur;
          if (addLate) patch.brkLate = (p.brkLate || 0) + addLate;
          self.commit({ P: one(patch), wMode: '' },
            'رجع من ' + (isBrk ? p.reason : 'الإذن') + ' · ' + nm + bn + ' · ' + fmtDur(dur) + (addLate ? ' · متأخر ' + fmtDur(addLate) + ' هيتخصموا' : '') + (p.reason === 'راحة استثنائية' ? ' · السبب: ' + p.restWhy : ''),
            false, { code: 'EVT-ATT-BRK-END', payload: Object.assign(payloadPerson(W.k), { reason: p.reason, duration_min: dur, overrun_min: addLate, back_min: now }) });
        }));
      } else if (p.st === 'yard') {
        var yDur = now - p.yardAt;
        wSt = { t: 'في الساحة من ' + hm(p.yardAt) + ' · بقاله ' + fmtDur(yDur), bg: '#E0F2FE', fg: '#0369A1' };
        wActs.push(act('رجع من الساحة', 'الساعة ' + hm(now), 'main', function () { self.commit({ P: one({ st: 'in', yardAt: null }), wMode: '' }, 'رجع من الساحة الخارجية · ' + nm + bn, false, { code: 'EVT-ATT-YARD-IN', payload: Object.assign(payloadPerson(W.k), { back_min: now, duration_min: yDur }) }); }));
      } else {
        var late = now - S, isLate = p.outAt == null && late > GRACE;
        var nth = prevLates(W.k) + 1, penTxt = isLate ? ' · هيتخصم ' + fmtDur(late) + ' من ساعات الشغل · ده تأخير رقم ' + nth + ' ورا بعض' + (nth >= 3 ? ' · وهيتطبق خصم حسب لايحة الجزاءات' : '') : '';
        if (W.leave && p.outAt == null) wWarn = 'متسجل له ' + W.leave + ' النهارده. لو دخل هتتلغي الإجازة وهيتبلّغ المشرف.';
        else if (p.absent) wWarn = 'اتسجل غايب مع العربية. لما يدخل هيتسجل إنه جه لوحده' + (isLate ? ' ومتأخر ' + fmtDur(late) + penTxt + '. هيتبلّغ للمشرف والـ HR.' : '.');
        if (!(W.leave && p.outAt == null) && !p.absent && isLate) wWarn = 'متأخر ' + fmtDur(late) + ' عن ميعاد الوردية (' + hm(S) + ')' + penTxt + '. هيتبلّغ للمشرف والـ HR لوحده.';
        var selfIn = function (extra, why) {
          self.commit({ P: one(Object.assign({ st: 'in', arr: now, outAt: null, absent: false, via: 'self', lateBy: isLate ? late : 0 }, extra || {})), wMode: '' },
            'حضور لوحده · ' + nm + bn + (why ? ' · السبب: ' + why : '') + (why === MISSED_BUS ? ' · مفيش خصم كرسي' : '') + (p.absent ? ' · اتشال الغياب' : '') + (isLate ? ' · متأخر ' + fmtDur(late) + ' (تأخير رقم ' + nth + ' ورا بعض' + (nth >= 3 ? ' · خصم حسب اللايحة' : '') + ')' : '') + (W.leave && p.outAt == null ? ' · كان عنده ' + W.leave : ''),
            false, { code: 'EVT-ATT-ARR', payload: Object.assign(payloadPerson(W.k), { via: 'self', arr_min: now, reason: why || null, lateness_min: isLate ? late : 0, seat_fare_waived: why === MISSED_BUS }) });
        };
        if (BUSES[W.bus].self) wActs.push(act('حضور', 'الساعة ' + hm(now), 'main', function () { selfIn(); }));
        else if (!s.wMode) wActs.push(act('حضور لوحده', 'جه من غير العربية · ' + hm(now) + ' · اختار السبب', 'main', function () { self.setState({ wMode: 'why' }); }));
        if (s.wMode === 'why') {
          chgOpts = SELF_REASONS.map(function (r) {
            if (r === 'تغيير وردية') return { name: r, sub: 'اختار ورديته النهارده · التأخير بيتحسب منها', pick: function () { self.setState({ wMode: 'chg' }); } };
            return { name: r, sub: isLate ? 'متأخر ' + fmtDur(late) + ' عن ورديته (' + hm(S) + ')' : 'في ميعاده · ورديته ' + hm(S), pick: function () { selfIn({ why: r }, r); } };
          });
        }
        if (!s.wMode && p.arr == null && canStopW(W)) wActs.push(act('متوقف عن الحضور', 'بطّل ييجي · مش هيتحسب غايب كل يوم لحد ما يرجع', 'bad', function () {
          var d0 = new Date(); self.commit({ P: one({ stopped: d0.getDate() + '/' + (d0.getMonth() + 1), absent: false }), wMode: '' }, 'متوقف عن الحضور · ' + nm + bn + ' · اتبلّغ الـ HR', false, { code: 'EVT-ATT-STOP', payload: payloadPerson(W.k) });
        }));
        if (s.wMode === 'chg') {
          wWarn = '';
          chgOpts = SHIFT_OPTS.map(function (o) {
            var cs = o.night ? BASE[o.g] + SHIFT_LEN : BASE[o.g], cl = now - cs, cLate = cl > GRACE && cl < SHIFT_LEN;
            var cn = prevLates(W.k) + 1;
            return { name: o.name + (o.g === W.g && !o.night ? ' (ورديته العادية)' : ''), sub: hm(cs) + ' – ' + hm(cs + SHIFT_LEN) + (cLate ? ' · هيتسجل متأخر ' + fmtDur(cl) : ''), pick: function () {
              self.commit({ P: one({ st: 'in', arr: now, outAt: null, absent: false, via: 'self', why: 'تغيير وردية', chg: o.name, chgStart: cs, lateBy: cLate ? cl : 0 }), wMode: '' },
                'حضور لوحده · ' + nm + bn + ' · السبب: تغيير وردية · ' + o.name + ' (' + hm(cs) + ')' + (p.absent ? ' · اتشال الغياب' : '') + (cLate ? ' · متأخر ' + fmtDur(cl) + ' عن الوردية الجديدة (تأخير رقم ' + cn + ' ورا بعض)' : '') + ' · اتبعت للمشرف يأكد التغيير',
                false, { code: 'EVT-ATT-CHG', payload: Object.assign(payloadPerson(W.k), { arr_min: now, new_shift: o.name, new_start_min: cs, lateness_min: cLate ? cl : 0 }) });
            } };
          });
        }
      }
    }
    var toutW = WORKERS.filter(function (w) { return P[w.k].st === 'tout'; });
    // ===== عامل مكتب البراء من شاشة موظف لوحده (زي باقي العربيات) =====
    var isAgBus = s.wBus === -2, AGW = null, agIdx = -1, agKnownRole = '';
    if (isAgBus && s.wAg) {
      s.agToday.forEach(function (a, i) { if (a.name === s.wAg) agIdx = i; });
      AGW = agIdx >= 0 ? s.agToday[agIdx] : null;
      agKnownRole = AGW ? AGW.role : (agRoleOf(s.agKnown, s.wAg) || AG_ROLES[0] || '');
      var agBack = { wAg: '', wMode: '' };
      var agSet = function (patch) { var ag = s.agToday.slice(); ag[agIdx] = Object.assign({}, AGW, patch); return ag; };
      var an = s.wAg + ' (مكتب البراء · ' + agKnownRole + ')';
      wActs = []; wWarn = ''; toutReasons = [];
      if (!AGW) {
        wSt = { t: 'لسه ما جاش النهارده', bg: '#F4F3EF', fg: '#5F5E58' };
        wActs.push(act('حضور', 'الساعة ' + hm(now), 'main', function () { self.commit(Object.assign({ agToday: s.agToday.concat([{ name: s.wAg, role: agKnownRole, arr: now, late: agLateMin(now, now), out: null }]) }, agBack), 'مكتب البراء · حضور ' + an + agLateTxt(now, now), false, { code: 'EVT-AG-ARR', payload: { name_ar: s.wAg, role: agKnownRole, arr_min: now, late_min: agLateMin(now, now) } }); }));
      } else if (AGW.out != null) {
        wSt = { t: 'انصرف ' + hm(AGW.out), bg: '#F4F3EF', fg: '#5F5E58' };
        wActs.push(act('دخل تاني', 'الساعة ' + hm(now), 'main', function () { self.commit(Object.assign({ agToday: agSet({ out: null, tout: null }) }, agBack), 'مكتب البراء · دخل تاني ' + an, false, { code: 'EVT-AG-ARR', payload: { name_ar: s.wAg, role: agKnownRole, arr_min: now, late_min: 0, first_time: false, back: true } }); }));
      } else if (AGW.tout != null) {
        wSt = { t: 'برة بإذن من ' + hm(AGW.tout) + ' · بقاله ' + fmtDur(now - AGW.tout), bg: '#FDF0DC', fg: '#8A4500' };
        wActs.push(act('رجع من الإذن', 'الساعة ' + hm(now), 'main', function () { self.commit(Object.assign({ agToday: agSet({ tout: null }) }, agBack), 'رجوع من الإذن · ' + an + ' · كان برة ' + fmtDur(now - AGW.tout), false, { code: 'EVT-AG-BRK-END', payload: { name_ar: s.wAg, role: agKnownRole, duration_min: now - AGW.tout, back_min: now } }); }));
      } else {
        wSt = { t: 'جوه من ' + hm(AGW.arr), bg: '#E8F3EC', fg: '#1F6A34' };
        if (s.wMode !== 'tout') {
          wActs.push(act('انصراف', 'الساعة ' + hm(now), 'main', function () { self.commit(Object.assign({ agToday: agSet({ out: now }) }, agBack), 'مكتب البراء · انصراف ' + an, false, { code: 'EVT-AG-OUT', payload: { name_ar: s.wAg, role: agKnownRole, out_min: now } }); }));
          wActs.push(act('خروج مؤقت بإذن', 'مشوار وراجع', 'warn', function () { self.setState({ wMode: 'tout' }); }));
        }
        toutReasons = TOUT_REASONS.map(function (r) { return { name: r, pick: function () { self.commit(Object.assign({ agToday: agSet({ tout: now, reason: r }) }, agBack), 'خروج بإذن · ' + an + ' · ' + r, false, { code: 'EVT-AG-BRK', payload: { name_ar: s.wAg, role: agKnownRole, reason: r, out_min: now } }); } }; });
      }
    }
    var insideW = WORKERS.filter(function (w) { return P[w.k].st === 'in' || P[w.k].st === 'yard'; });
    var yardW = WORKERS.filter(function (w) { return P[w.k].st === 'yard'; });

    // ===== البحث بالاسم من الرئيسية (المالك، 26 ديسمبر) =====
    var qN = normA(s.q), qAll = [];
    if (qN.length >= 2) {
      var qHit = function (n) { var x = normA(n); return x.indexOf(qN) === 0 || x.indexOf(' ' + qN) >= 0 || (qN.length >= 3 && x.indexOf(qN) >= 0); };
      WORKERS.forEach(function (w) {
        if (qHit(w.name)) qAll.push({ name: w.name, sub: (BUSES[w.bus].self ? BUSES[w.bus].name : 'عربية ' + BUSES[w.bus].name) + ' · ' + w.job + ' · ' + stOf(w.k).t,
          open: (function (_w) { return function () { self.setState({ q: '', wQ: s.q, screen: 'worker', wBus: _w.bus, wK: _w.k, wAg: '', wMode: '', wFrom: 'home', toast: '' }); }; })(w) });
      });
      var agSeen = {};
      s.agToday.forEach(function (a) {
        agSeen[a.name] = 1;
        if (qHit(a.name)) qAll.push({ name: a.name, sub: 'مكتب البراء · ' + a.role + (a.out != null ? ' · انصرف ' + hm(a.out) : a.tout != null ? ' · برة بإذن' : a.yard != null ? ' · في الساحة' : ' · جوه من ' + hm(a.arr)),
          open: (function (_a) { return function () { self.setState({ q: '', wQ: s.q, screen: 'worker', wBus: -2, wAg: _a.name, wK: -1, wMode: '', wFrom: 'home', toast: '' }); }; })(a) });
      });
      (s.agKnown || []).forEach(function (n) {
        var nm = typeof n === 'string' ? n : Array.isArray(n) ? n[0] : n.name;
        if (!nm || agSeen[nm] || !qHit(nm)) return;
        qAll.push({ name: nm, sub: 'مكتب البراء · لسه ما جاش النهارده',
          open: (function (_nm) { return function () { self.setState({ q: '', wQ: s.q, screen: 'worker', wBus: -2, wAg: _nm, wK: -1, wMode: '', wFrom: 'home', toast: '' }); }; })(nm) });
      });
      s.visitors.forEach(function (v) {
        if (v.out == null && qHit(v.name)) qAll.push({ name: v.name, sub: 'زائر · ' + v.org + ' · جوه من ' + hm(v.at),
          open: function () { self.setState({ q: '', screen: 'visitor', toast: '' }); } });
      });
    }

    // ===== محتاج تسجيل (مجمّع بالنوع) =====
    var noteGroups = [];
    var noteOut = toutW.map(function (w) {
      var p = P[w.k], dur = now - p.toutAt, isBrk = BRK_KINDS.indexOf(p.reason) >= 0;
      var brkNow = (p.brk || 0) + (p.reason === 'بريك' ? dur : 0);
      var prayOver = p.reason === 'صلاة' ? Math.max(0, dur - PRAY_MIN) : 0, prayExtra = p.reason === 'صلاة' && (p.pray || 0) >= PRAY_N;
      if (prayExtra) brkNow += dur, prayOver = 0;
      var brkOver = Math.max(0, brkNow - BRK_TOTAL) - Math.max(0, (p.brk || 0) - BRK_TOTAL);
      var addLate = brkOver + prayOver;
      var patch = { st: 'in', toutAt: null, breaks: (p.breaks || []).concat([{ r: p.reason, why: p.restWhy || '', from: p.toutAt, to: now, dur: dur, late: addLate }]) };
      if (p.reason === 'بريك' || prayExtra) patch.brk = brkNow;
      if (p.reason === 'صلاة' && !prayExtra) patch.pray = (p.pray || 0) + 1;
      if (p.reason === 'راحة استثنائية') patch.rest = (p.rest || 0) + dur;
      if (addLate) patch.brkLate = (p.brkLate || 0) + addLate;
      var nm = w.name, bn = BUSES[w.bus].self ? ' (جاي لوحده)' : ' (عربية ' + BUSES[w.bus].name + ')';
      var setPkW = function (pp) { var o = {}; o[w.k] = pp; return setPk(o); };
      var statusTxt = (isBrk ? (p.reason === 'بريك' ? 'في البريك' : 'في الصلاة') : 'برة بإذن · ' + p.reason) + ' · بقاله ' + fmtDur(dur);
      return {
        name: w.name, sub: (BUSES[w.bus].self ? BUSES[w.bus].name : 'عربية ' + BUSES[w.bus].name) + ' · ' + statusTxt,
        label: isBrk ? 'رجع' : 'رجع من الإذن', bd: addLate ? '#A11E14' : '#8A4500',
        open: (function (_w) { return function () { self.setState({ screen: 'worker', wBus: _w.bus, wK: _w.k, wAg: '', wMode: '', wFrom: 'home', toast: '' }); }; })(w),
        act: (function (_patch, _nm, _bn, _dur, _addLate, _isBrk, _reason, _wk) {
          return function () { self.commit({ P: setPkW(_patch) }, 'رجع من ' + (_isBrk ? _reason : 'الإذن') + ' · ' + _nm + _bn + ' · ' + fmtDur(_dur) + (_addLate ? ' · متأخر ' + fmtDur(_addLate) + ' هيتخصموا' : ''), false, { code: 'EVT-ATT-BRK-END', payload: Object.assign(payloadPerson(_wk), { reason: _reason, duration_min: _dur, overrun_min: _addLate, back_min: now }) }); };
        })(patch, nm, bn, dur, addLate, isBrk, p.reason, w.k)
      };
    });
    // عمال مكتب البراء اللي برة بإذن
    var agOut = agIn.filter(function (a) { return a.tout != null; });
    agOut.forEach(function (a) {
      var ai = s.agToday.indexOf(a), an = a.name + ' (مكتب البراء · ' + a.role + ')';
      noteOut.push({
        name: a.name, sub: 'مكتب البراء · ' + a.role + ' · برة بإذن' + (a.reason ? ' · ' + a.reason : '') + ' · بقاله ' + fmtDur(now - a.tout), label: 'رجع من الإذن', bd: '#8A4500',
        open: function () { self.setState({ screen: 'worker', wBus: -2, wAg: a.name, wK: -1, wMode: '', wFrom: 'home', toast: '' }); },
        act: function () {
          var ag = s.agToday.slice(); ag[ai] = Object.assign({}, a, { tout: null });
          self.commit({ agToday: ag }, 'رجوع من الإذن · ' + an + ' · كان برة ' + fmtDur(now - a.tout), false, { code: 'EVT-AG-BRK-END', payload: { name_ar: a.name, role: a.role, duration_min: now - a.tout, back_min: now } });
        }
      });
    });
    if (noteOut.length) noteGroups.push({ title: 'برة بإذن ولسه ما رجعوش (' + noteOut.length + ')', rows: noteOut });
    var noteYard = yardW.map(function (w) {
      var p = P[w.k], yDur = now - p.yardAt;
      var nm = w.name, bn = BUSES[w.bus].self ? ' (جاي لوحده)' : ' (عربية ' + BUSES[w.bus].name + ')';
      var setPkW = function (pp) { var o = {}; o[w.k] = pp; return setPk(o); };
      return {
        name: w.name, sub: (BUSES[w.bus].self ? BUSES[w.bus].name : 'عربية ' + BUSES[w.bus].name) + ' · في الساحة من ' + hm(p.yardAt) + ' · بقاله ' + fmtDur(yDur),
        label: 'رجع جوه', bd: '#0369A1',
        open: (function (_w) { return function () { self.setState({ screen: 'worker', wBus: _w.bus, wK: _w.k, wAg: '', wMode: '', wFrom: 'home', toast: '' }); }; })(w),
        act: (function (_nm, _bn, _yDur, _wk) {
          return function () { self.commit({ P: setPkW({ st: 'in', yardAt: null }) }, 'رجع من الساحة الخارجية · ' + _nm + _bn, false, { code: 'EVT-ATT-YARD-IN', payload: Object.assign(payloadPerson(_wk), { back_min: now, duration_min: _yDur }) }); };
        })(nm, bn, yDur, w.k)
      };
    });
    if (noteYard.length) noteGroups.push({ title: 'في الساحة الخارجية (' + noteYard.length + ')', rows: noteYard });

    // ===== مكتب البراء =====
    var agNames = s.agToday.map(function (a) { return a.name; });
    var agRecent = s.agKnown.filter(function (x) { return agNames.indexOf(x[0]) < 0; }).map(function (x) {
      var n = x[0];
    return { name: n + ' · ' + x[1], pick: function () { self.commit({ agToday: s.agToday.concat([{ name: n, role: x[1], arr: now, late: agLateMin(now, now), out: null }]), agErr: '' }, 'مكتب البراء · حضور ' + n + ' (' + x[1] + ')' + agLateTxt(now, now), true, { code: 'EVT-AG-ARR', payload: { name_ar: n, role: x[1], arr_min: now, late_min: agLateMin(now, now), first_time: false } }); } };
    });
    var agLateOf = function (a) { return a.late != null ? a.late : agLateMin(a.arr, now); }, agLateList = s.agToday.filter(function (a) { return agLateOf(a) > 0; }), agLateSum = agLateList.reduce(function (t, a) { return t + agLateOf(a); }, 0);
    var agRows = s.agToday.map(function (a, i) {
      return { name: a.name, sub: a.role + ' · حضور ' + hm(a.arr) + (agLateOf(a) > 0 ? ' · متأخر ' + fmtDur(agLateOf(a)) : '') + (a.tout != null && a.out == null ? ' · برة بإذن من ' + hm(a.tout) : '') + (a.out != null ? ' · انصرف ' + hm(a.out) : '') + (a.isNew ? ' · أول مرة' : ''), canOut: a.out == null,
        out: function () { var ag = s.agToday.slice(); ag[i] = Object.assign({}, a, { out: now }); self.commit({ agToday: ag }, 'مكتب البراء · انصراف ' + a.name, true, { code: 'EVT-AG-OUT', payload: { name_ar: a.name, role: a.role, out_min: now } }); } };
    });

    // ===== الزوار =====
    var visIn = s.visitors.filter(function (v) { return v.out == null; });
    var pendExp = s.expected.filter(function (x) { return !x.done; });
    var visInside = s.visitors.map(function (v, i) { return { v: v, i: i }; }).filter(function (o) { return o.v.out == null; }).map(function (o) {
      var v = o.v;
      return { name: v.name + (v.n > 1 ? ' + ' + (v.n - 1) : ''), sub: v.org + ' · عند ' + v.host + ' · من ' + hm(v.at), out: function () {
        var vs = s.visitors.slice(); vs[o.i] = Object.assign({}, v, { out: now });
        self.commit({ visitors: vs }, 'زائر خرج · ' + v.name + ' · فضل جوه ' + fmtDur(now - v.at), false, { code: 'EVT-VIS-OUT', payload: { name_ar: v.name, company: v.company, duration_min: now - v.at, out_min: now } });
      } };
    });
    if (visInside.length) noteGroups.push({ title: 'زوار جوه المصنع (' + visInside.length + ')', rows: visInside.map(function (v) {
      return { name: v.name, sub: v.sub, label: 'خرج', bd: '#0E6B63', act: v.out, open: function () { self.setState({ screen: 'visitor', toast: '' }); } };
    }) });
    var chipList = function (arr, curV, key) { return arr.map(function (x) { return Object.assign({ name: x, pick: function () { var o = { vErr: '' }; o[key] = x; self.setState(o); } }, sel(curV === x)); }); };
    var vMiss = function (ok) { return s.vErr && !ok ? '#B42318' : '#D9D7D0'; };
    var visPeople = visIn.reduce(function (a, v) { return a + v.n; }, 0);

    // ===== عربيات النقل =====
    var vehIn = s.vehicles.map(function (v, i) { return { v: v, i: i }; }).filter(function (o) { return o.v.out == null; });
    var vehInside = vehIn.map(function (o) {
      var v = o.v;
      return { plate: v.plate, kind: v.kind + (v.mat ? ' · ' + v.mat : '') + (v.sup ? ' · ' + v.sup : ''), sub: (v.gateName ? v.gateName + ' · ' : '') + 'السواق ' + v.driver + ' · جوه من ' + fmtDur(vehMins(v)),
        bd: s.exitIdx === o.i ? '#0E6B63' : '#E3E1DA',
        out: function () {
          if (v.kindCode === 'FG_OUT' || v.kindCode === 'RAW_IN') { self.setState({ exitIdx: o.i, exitDoc: '', exitLoad: '', exitErr: '' }); return; }
          var vs = s.vehicles.slice(); vs[o.i] = Object.assign({}, v, { out: now, outMs: nowMs() });
          self.commit({ vehicles: vs, exitIdx: -1 }, 'عربية نقل خرجت · ' + v.plate + ' · ' + v.kind, false, { code: 'EVT-VEH-OUT', payload: { plate: v.plate, kind: v.kind, kind_code: v.kindCode || null, duration_min: vehMins(v), out_min: now } });
        } };
    });
    var EX = s.exitIdx >= 0 ? s.vehicles[s.exitIdx] : null;
    var vhMiss = function (ok) { return s.vhErr && !ok ? '#B42318' : '#D9D7D0'; };
    var drvOpts = s.vhCompany.trim() ? uniq([].concat.apply([], s.vhBook.filter(function (b) { return b.company === s.vhCompany.trim(); }).map(function (b) { return b.drivers; }))) : [];
    var vGateEff = s.vGate >= 0 ? s.vGate : (s.vKind ? defGate(s.vKind) : -1);

    // ===== الغياب والتأخير =====
    var lateBuses = BUSES.map(function (bs, i) { return { bs: bs, i: i, due: busDue(i, now), b: B[i] }; }).filter(function (o) {
      return !o.bs.self && ( (o.b.arr == null && now > o.due + GRACE) || (o.b.arr != null && o.b.arr - o.due > GRACE));
    }).map(function (o) {
      var late = (o.b.arr == null ? now : o.b.arr) - o.due;
      return { name: 'عربية ' + o.bs.name, sub: 'من ' + o.bs.from + ' · ميعادها ' + hm(o.due), tag: (o.b.arr == null && late > SHIFT_LEN ? 'ما جتش خالص النهارده' : (o.b.arr == null ? 'لسه ما وصلتش · ' : 'متأخرة ') + fmtDur(late)) + ' · ' + (o.b.fm ? 'عذر قهري · مستني القرار' : busFine(late) ? 'على السواق' : 'قبل بداية الوردية'), tagBg: '#FDF0DC', tagFg: '#8A4500' };
    });
    BUSES.forEach(function (bs, i) {
      var d = depInfo(i, B[i], now); if (!d) return;
      lateBuses.push({ name: 'عربية ' + bs.name, sub: 'من ' + bs.from + ' · ميعاد الانصراف ' + hm(d.end), tag: depTxt(d) + ' · ' + (B[i].fmL ? 'عذر قهري · مستني القرار' : 'على السواق'), tagBg: d.kind === 'nochk' ? '#FBE4E2' : '#FDF0DC', tagFg: d.kind === 'nochk' ? '#A11E14' : '#8A4500' });
    });
    var absRows = WORKERS.filter(function (w) { return P[w.k].arr == null && (P[w.k].absent || (w.leave && B[w.bus].arr != null)); }).map(function (w) {
      return { name: w.name, sub: 'عربية ' + BUSES[w.bus].name + ' · ' + w.job + (!w.leave && !BUSES[w.bus].self && !BUSES[w.bus].stay ? ' · بيتخصم منه تمن كرسيه' : ''), tag: w.leave || 'غايب', tagBg: w.leave ? '#E6EEF7' : '#FBE4E2', tagFg: w.leave ? '#1D4E89' : '#A11E14', canStop: !w.leave && canStopW(w),
        stop: function () { var d0 = new Date(), o = {}; o[w.k] = { stopped: d0.getDate() + '/' + (d0.getMonth() + 1), absent: false }; self.commit({ P: setPk(o) }, 'متوقف عن الحضور · ' + w.name + ' (عربية ' + BUSES[w.bus].name + ') · اتبلّغ الـ HR', false, { code: 'EVT-ATT-STOP', payload: payloadPerson(w.k) }); } };
    });
    var lateRows = WORKERS.filter(function (w) { return P[w.k].lateBy > 0; }).map(function (w) {
      return { name: w.name, sub: 'عربية ' + BUSES[w.bus].name + ' · جه لوحده ' + hm(P[w.k].arr), tag: 'متأخر ' + fmtDur(P[w.k].lateBy), tagBg: '#FDF0DC', tagFg: '#8A4500' };
    });
    var lateList = s.lateTab === 'b' ? lateBuses : s.lateTab === 'a' ? absRows : lateRows;
    var absCount = absRows.filter(function (r) { return r.tag === 'غايب'; }).length;

    // ===== مين جوه =====
    var inRows;
    if (s.inTab === 'w') {
      inRows = BUSES.map(function (bs) {
        var inn = bs.riders.filter(function (k) { return P[k].st === 'in' || P[k].st === 'yard'; }).length, to = bs.riders.filter(function (k) { return P[k].st === 'tout'; }).length;
        return { name: bs.self ? bs.name : 'عربية ' + bs.name, sub: to ? to + ' برة بإذن' : 'من ' + bs.from, tag: 'جوه ' + inn, tagFg: inn ? '#1F6A34' : '#5F5E58' };
      }).concat([{ name: 'مكتب البراء', sub: agOut.length ? agOut.length + ' برة بإذن' : 'عمالة مؤقتة', tag: 'جوه ' + (agIn.length - agOut.length), tagFg: agIn.length > agOut.length ? '#1F6A34' : '#5F5E58' }])
        .concat(toutW.map(function (w) { return { name: w.name, sub: 'برة بإذن · ' + P[w.k].reason, tag: 'من ' + hm(P[w.k].toutAt), tagFg: '#8A4500' }; }));
    } else if (s.inTab === 'v') {
      inRows = visIn.map(function (v) { return { name: v.name + (v.n > 1 ? ' + ' + (v.n - 1) : ''), sub: v.org + ' · عند ' + v.host, tag: 'من ' + hm(v.at), tagFg: '#5F5E58' }; });
    } else {
      inRows = vehIn.map(function (o) { return { name: o.v.plate, sub: o.v.kind + ' · السواق ' + o.v.driver, tag: 'من ' + vehSince(o.v), tagFg: '#5F5E58' }; });
    }
    var workersIn = insideW.length + agIn.length - agOut.length, outNow = toutW.length + agOut.length;
    var catCounts = { prd: 0, opr: 0, mnt: 0, cln: 0, whs: 0, adm: 0, eng: 0, sup: 0, sec: 0 }, catExtra = {};
    insideW.forEach(function (w) {
      var rc = w.rc || '', kind = w.kind || 'employee', dept = rc.split('-')[0], cat;
      if (kind === 'guard') cat = 'sec';
      else if (kind === 'cleaner') cat = 'cln';
      else if (kind === 'engineer') cat = 'eng';
      else if (kind === 'supervisor') cat = 'sup';
      else if (kind === 'manager' || kind === 'admin') cat = 'adm';
      else if (rc === 'PRD-5-MIX' || rc === 'PRD-5-OPR') cat = 'opr';
      else if (dept === 'MNT') cat = 'mnt';
      else if (dept === 'WHS') cat = 'whs';
      else cat = 'prd';
      catCounts[cat]++;
    });
    // Agency workers count under the job they came to do, next to our own staff.
    agIn.forEach(function (a) {
      if (a.tout != null) return;
      var cat = agCat(a.role), name = a.role || 'من غير وظيفة';
      if (cat) catCounts[cat]++; else catExtra[name] = (catExtra[name] || 0) + 1;
    });
    var tabs = function (list, cur, key) { return list.map(function (t) { return Object.assign({ name: t.n, pick: function () { var o = {}; o[key] = t.k; self.setState(o); } }, sel(cur === t.k)); }); };
    var arrivedBuses = B.filter(function (b, i) { return b.arr != null && !BUSES[i].self; }).length;

    // ===== ملف العامل =====
    var fTab = s.fTab || 'now', F = W ? wFile(W) : null, fTiles = [], fGroups = [];
    if (W) {
      var pW = P[W.k], todayRows = [];
      if (pW.arr != null) todayRows.push({ a: 'حضور ' + hm(pW.arr), b: pW.via === 'bus' ? 'مع العربية' : 'لوحده' + (pW.why ? ' · ' + pW.why : '') + (pW.chg ? ' · ' + pW.chg : ''), c: pW.lateBy > 0 ? 'متأخر ' + fmtDur(pW.lateBy) : 'في ميعاده', fg: pW.lateBy > 0 ? '#A11E14' : '#1F6A34' });
      if (pW.st === 'tout') todayRows.push({ a: (pW.reason === 'بريك' ? 'في البريك' : 'برة بإذن') + ' من ' + hm(pW.toutAt), b: pW.reason || '', c: 'بقاله ' + fmtDur(now - pW.toutAt), fg: '#8A4500' });
      if (pW.st === 'yard') todayRows.push({ a: 'في الساحة من ' + hm(pW.yardAt), b: '', c: 'بقاله ' + fmtDur(now - pW.yardAt), fg: '#0369A1' });
      (pW.breaks || []).forEach(function (b) { todayRows.push({ a: b.r + (b.why ? ' (' + b.why + ')' : '') + ' ' + hm(b.from) + ' – ' + hm(b.to), b: fmtDur(b.dur), c: b.late ? 'زيادة ' + fmtDur(b.late) : 'في حدوده', fg: b.late ? '#A11E14' : '#1F6A34' }); });
      if (pW.outAt != null) todayRows.push({ a: 'انصراف ' + hm(pW.outAt), b: '', c: '', fg: '#5F5E58' });
      if (pW.absent && pW.arr == null) todayRows.push({ a: 'غايب النهارده', b: 'اتعلّم غايب مع العربية', c: 'اتبلّغ الـ HR', fg: '#A11E14' });
      if (pW.stopped) todayRows.push({ a: 'متوقف عن الحضور', b: 'من ' + pW.stopped, c: '', fg: '#5F5E58' });
      if (W.leave) todayRows.push({ a: W.leave, b: 'النهارده', c: 'معتمدة', fg: '#1D4E89' });
      if (!todayRows.length) todayRows.push({ a: 'لسه ما جاش', b: 'ورديته ' + hm(shiftStart(W.g, now)), c: '', fg: '#5F5E58' });
      var week = ['السبت', 'الأحد', 'الاتنين', 'التلات', 'الأربع', 'الخميس'].map(function (d, i) {
        var x = (W.k + i * 3) % 11, st = W.isNew ? { c: '—', fg: '#9A9890' } : x === 0 ? { c: 'غايب', fg: '#A11E14' } : x === 4 ? { c: 'متأخر ' + (8 + (W.k % 13)) + ' د', fg: '#8A4500' } : x === 7 && F.monthLeaves.length ? { c: 'إجازة', fg: '#1D4E89' } : { c: 'حاضر', fg: '#1F6A34' };
        return { a: d, b: '', c: st.c, fg: st.fg };
      });
      var streak = prevLates(W.k);
      if (fTab === 'now') {
        fTiles = [
          { v: String(26 - 4 - F.absM - F.monthLeaves.length), l: 'يوم حضور الشهر ده', fg: '#1B1B18', bd: '#E3E1DA' },
          { v: String(F.absM), l: 'غياب من غير إذن', fg: F.absM ? '#A11E14' : '#1B1B18', bd: F.absM ? '#A11E14' : '#E3E1DA' },
          { v: String(F.latesM), l: 'مرة تأخير · ' + F.lateMinM + ' د اتخصموا', fg: F.latesM ? '#8A4500' : '#1B1B18', bd: '#E3E1DA' },
          { v: String(F.permsM), l: 'إذن خروج · ' + fmtDur(F.permMinM), fg: '#1B1B18', bd: '#E3E1DA' },
          { v: String(F.otM), l: 'ساعة أوفرتايم', fg: '#1B1B18', bd: '#E3E1DA' },
          { v: (pW.brk || 0) + ' من ' + BRK_TOTAL, l: 'دقيقة بريك النهارده · صلاة ' + (pW.pray || 0) + ' من ' + PRAY_N, fg: (pW.brk || 0) > BRK_TOTAL ? '#A11E14' : '#1B1B18', bd: (pW.brkLate || 0) ? '#A11E14' : '#E3E1DA' },
          { v: String(streak), l: 'تأخير ورا بعض لحد امبارح', fg: streak >= 2 ? '#A11E14' : '#1B1B18', bd: streak >= 2 ? '#A11E14' : '#E3E1DA' }
        ];
        fGroups = [{ title: 'النهارده', rows: todayRows }, { title: 'آخر 6 أيام شغل', rows: week }];
        if (streak >= 2) fGroups.push({ title: 'تنبيه', rows: [{ a: 'لو اتأخر بكرة يبقى تالت تأخير ورا بعض', b: 'وهيتطبق خصم حسب لايحة الجزاءات', c: '', fg: '#A11E14' }] });
      } else if (fTab === 'leave') {
        fTiles = [
          { v: String(F.annual - F.used), l: 'باقي من السنوي (' + F.annual + ' يوم)', fg: '#1F6A34', bd: '#E3E1DA' },
          { v: String(F.used), l: 'اتاخد من السنوي', fg: '#1B1B18', bd: '#E3E1DA' },
          { v: F.casual + ' من 7', l: 'عارضة (من السنوي)', fg: F.casual >= 6 ? '#8A4500' : '#1B1B18', bd: '#E3E1DA' },
          { v: String(F.sick), l: 'يوم مرضي السنة دي', fg: '#1B1B18', bd: '#E3E1DA' },
          { v: String(F.monthLeaves.length), l: 'إجازة الشهر ده', fg: '#1B1B18', bd: '#E3E1DA' },
          { v: String(F.upcoming.length), l: 'إجازة جاية', fg: '#1D4E89', bd: '#E3E1DA' }
        ];
        fGroups = [
          { title: 'الإجازات الجاية', rows: F.upcoming.length ? F.upcoming.map(function (u) { return { a: u.t + ' · ' + u.n, b: u.d, c: u.st, fg: u.fg }; }) : [{ a: 'مفيش إجازات جاية متسجلة', b: '', c: '', fg: '#5F5E58' }] },
          { title: 'إجازات الشهر ده', rows: F.monthLeaves.length ? F.monthLeaves.map(function (u) { return { a: u.t, b: u.d, c: u.n, fg: '#1D4E89' }; }) : [{ a: 'مفيش', b: '', c: '', fg: '#5F5E58' }] },
          { title: 'حسب لايحة الإجازات', rows: [{ a: 'رصيده السنوي ' + F.annual + ' يوم', b: F.annual === 30 ? 'خدمة 10 سنين أو أكتر، أو فوق الخمسين' : F.annual === 21 ? 'من السنة التانية' : 'السنة الأولى', c: '', fg: '#5F5E58' }, { a: 'العارضة بحد أقصى يومين في المرة', b: 'وبتتخصم من السنوي', c: '', fg: '#5F5E58' }] }
        ];
      } else if (fTab === 'pen') {
        fTiles = [
          { v: String(F.pens.length), l: 'جزا السنة دي', fg: F.pens.length ? '#A11E14' : '#1B1B18', bd: F.pens.length ? '#A11E14' : '#E3E1DA' },
          { v: String(F.absY), l: 'غياب من غير إذن السنة دي', fg: F.absY >= 7 ? '#A11E14' : '#1B1B18', bd: '#E3E1DA' },
          { v: (F.penDays ? '¼' : '0') + ' من 5', l: 'أيام خصم الشهر ده (الحد الأقصى)', fg: '#1B1B18', bd: '#E3E1DA' }
        ];
        fGroups = [
          { title: 'الجزاءات', rows: F.pens.length ? F.pens.map(function (x) { return { a: x.t, b: x.d + ' · ' + x.why, c: '', fg: '#A11E14' }; }) : [{ a: 'مفيش جزاءات', b: '', c: '', fg: '#1F6A34' }] },
          { title: 'الغياب', rows: [{ a: F.absY + ' يوم غياب من غير إذن السنة دي', b: 'الإنذار الكتابي قبل 20 يوم متفرقين أو 10 ورا بعض', c: F.absY >= 15 ? 'قرّب من حد الإنذار' : '', fg: '#A11E14' }] }
        ];
      } else {
        var mgr = /^(مدير|مديرة|مسؤولة)/.test(W.job) ? 'المدير العام' : (DEPT_MGR[W.place] || 'م. أحمد قطب');
        fTiles = [];
        fGroups = [
          { title: 'بياناته', rows: [
            { a: 'الكود', b: '', c: wCode(W.k), fg: '#1B1B18' },
            { a: 'الوظيفة', b: W.place, c: W.job, fg: '#1B1B18' },
            { a: 'العربية', b: '', c: BUSES[W.bus].stay ? 'بيات في المصنع' : BUSES[W.bus].self ? 'بييجي لوحده' : BUSES[W.bus].name, fg: '#1B1B18' },
            { a: 'الوردية', b: '', c: (W.g === 'w' ? 'ويفر ' : 'سادة ') + hm(BASE[W.g]) + ' – ' + hm(BASE[W.g] + SHIFT_LEN), fg: '#1B1B18' },
            { a: 'تاريخ التعيين', b: F.svc + ' سنة خدمة', c: F.hire, fg: '#1B1B18' },
            { a: 'المشرف المباشر', b: 'أول موافقة على الإجازات والأذونات', c: /^(مدير|مديرة|مسؤولة)/.test(W.job) ? '—' : supOf(W), fg: '#1B1B18' },
            { a: 'مدير الإدارة', b: '', c: mgr, fg: '#1B1B18' }
          ] },
          { title: 'ملاحظات', rows: F.notes.length ? F.notes.map(function (n) { return { a: n, b: '', c: '', fg: '#5F5E58' }; }) : [{ a: 'مفيش ملاحظات', b: '', c: '', fg: '#5F5E58' }] }
        ];
      }
    }

    // ===== رجوع خطوة واحدة (في كل الشاشات وكل مراحلها) =====
    var homeP = { screen: 'home', wK: -1, wBus: -1, wAg: '', wMode: '', wFrom: '', wQ: '', busMode: '', exitIdx: -1, vErr: '', vhErr: '', agErr: '' };
    var undoN = s.log.filter(function (x) { return self.canUndoEntry(x); }).length;
    var undoOther = s.log.filter(function (x) { return x.id !== s.lastId && self.canUndoEntry(x); }).length;
    var backStep = null;
    if (s.screen === 'register') backStep = { to: 'الدخول', patch: { screen: 'login', pin: '', pinErr: '' } };
    else if (s.screen === 'worker') {
      if (s.wMode === 'chg') backStep = { to: 'السبب', patch: { wMode: 'why' } };
      else if (s.wMode === 'rest') backStep = { to: 'بريك ولا صلاة', patch: { wMode: 'brk' } };
      else if (s.wMode) backStep = { to: 'بيانات الموظف', patch: { wMode: '' } };
      else if (s.wK >= 0 || s.wAg) backStep = { to: s.wFrom === 'bus' ? 'صفحة العربية' : s.wQ ? 'نتيجة البحث' : 'الرئيسية', patch: self.cardBack() };
      else if (s.wBus !== -1) backStep = { to: 'العربيات', patch: { wBus: -1 } };
      else backStep = { to: 'الرئيسية', patch: homeP };
    } else if (s.screen === 'bus') backStep = s.busMode ? { to: 'صفحة العربية', patch: { busMode: '', stay: {} } } : { to: 'الرئيسية', patch: homeP };
    else if (s.screen === 'vehicle') backStep = s.exitIdx >= 0 ? { to: 'العربيات اللي جوه', patch: { exitIdx: -1, exitErr: '' } } : { to: 'الرئيسية', patch: homeP };
    else if (s.screen === 'newW') backStep = s.nwFrom === 'worker' ? { to: 'قايمة الأسامي', patch: { screen: 'worker', wBus: s.nwBus, wK: -1 } } : { to: 'صفحة العربية', patch: { screen: 'bus', busSel: s.nwBus } };
    else if (s.screen === 'leave') backStep = { to: 'الرئيسية', patch: Object.assign({}, homeP, { lf: LF0 }) };
    else if (s.screen !== 'home' && s.screen !== 'login') backStep = { to: 'الرئيسية', patch: homeP };

    return {
      appRef: this.appRef || (this.appRef = function (el) { self.appEl = el; }),
      dateText: dateText(d), timeText: hm(now),
      rosterReady: s.rosterReady, rosterLoading: !s.rosterReady && !s.rosterError,
      hasRosterError: !!s.rosterError, rosterError: s.rosterError || '',
      retryRoster: function () { self.loadRoster(); },
      isLogin: s.screen === 'login' && s.rosterReady, isRegister: s.screen === 'register', isIn: ['login', 'register'].indexOf(s.screen) < 0 && s.rosterReady,
      isHome: s.screen === 'home', isBus: s.screen === 'bus', isAgency: s.screen === 'agency', isWorker: s.screen === 'worker', isVisitor: s.screen === 'visitor', isVehicle: s.screen === 'vehicle',
      isLate: s.screen === 'late', isInside: s.screen === 'inside', isLog: s.screen === 'log', isLeave: s.screen === 'leave',
      userLine: g.name + ' · ' + (g.role ? g.role + (g.sub ? ' (بدل ' + SEC_HEAD + ')' : '') : 'فرد أمن') + ' · ' + (isNightNow(now) ? 'وردية الليل' : 'وردية النهار'), regName: g.name,
      netBg: s.online ? '#E8F3EC' : '#FBE4E2', netFg: s.online ? '#1F6A34' : '#A11E14', netDot: s.online ? '#1F8A4C' : '#B42318', netText: s.online ? 'متصل' : 'من غير نت',
      hasError: !s.online, errorMessage: 'النت فصل — البوابة بتتوقف لحد ما الاتصال يرجع. كلّم الـ IT لو مطولت.',
      refresh: function () { try { window.location.reload(); } catch (e) {} },
      pinDots: pinDots, pinKeys: pinKeys, pinErr: s.pinErr,
      confirmRegister: function () { var dv = s.devices.slice(); dv[s.user] = 'this'; self.setState({ devices: dv, screen: 'home', toast: 'الموبايل اتسجل باسمك' }); },
      logout: function () {
        // End the session too, or a refresh would open the gate again without a PIN.
        if (sinkReady && Sink.signOut) Sink.signOut();
        self.setState({ screen: 'login', pin: '', pinErr: '', toast: '' });
      },
      hasStopped: stoppedRows.length > 0, stoppedCount: stoppedRows.length, stoppedRows: stoppedRows,
      goNewWBus: function () { self.setState({ screen: 'newW', nwBus: bi, nwFrom: 'bus', nwName: '', nwJob: -1, nwG: BUSES[bi].g || 's', nwShot: false, nwErr: '', toast: '' }); },
      wBusNew: s.wBus >= 0 && !W, goNewWWorker: function () { self.setState({ screen: 'newW', nwBus: s.wBus, nwFrom: 'worker', nwName: '', nwJob: -1, nwG: BUSES[s.wBus].g || 's', nwShot: false, nwErr: '', toast: '' }); },
      isNewW: s.screen === 'newW', nwBusName: BUSES[s.nwBus].stay ? 'بيات في المصنع' : BUSES[s.nwBus].self ? 'إدارة ومهندسين · بييجي لوحده' : 'في عربية ' + BUSES[s.nwBus].name,
      newBtnLabel: (s.screen === 'bus' ? mgrGrp(bi) : (s.wBus >= 0 && mgrGrp(s.wBus))) ? '+ موظف جديد في المصنع' : (s.screen === 'bus' ? BUSES[bi].stay : (s.wBus >= 0 && BUSES[s.wBus].stay)) ? '+ عامل جديد بيات في المصنع' : '+ عامل جديد في العربية دي',
      nwTitle: mgrGrp(s.nwBus) ? 'موظف جديد في المصنع' : 'عامل جديد', nwSaveLabel: BUSES[s.nwBus].self ? 'ضيفه للمصنع' : 'ضيفه للعربية',
      nwNote: BUSES[s.nwBus].self ? 'هيظهر في «إدارة ومهندسين» من دلوقتي، وبياناته بتتبعت للـ HR يأكدها ويكمّلها.' : 'هيظهر في كشف العربية من دلوقتي، وبياناته بتتبعت للـ HR يأكدها ويكمّلها.',
      nwName: s.nwName, setNwName: function (e) { self.setState({ nwName: toDig(e.target.value), nwErr: '' }); }, nwNameBd: s.nwErr && !s.nwName.trim() ? '#B42318' : '#D9D7D0',
      nwJobOpts: (BUSES[s.nwBus].self ? NEW_STAFF_JOBS : NEW_JOBS).map(function (j, i) { return Object.assign({ name: j[0], pick: function () { self.setState({ nwJob: i, nwErr: '' }); } }, sel(s.nwJob === i)); }),
      nwGOpts: [{ k: 'w', n: 'ويفر ' + hm(BASE.w) }, { k: 's', n: 'سادة ' + hm(BASE.s) }].map(function (o) { return Object.assign({ name: o.n, pick: function () { self.setState({ nwG: o.k }); } }, sel(s.nwG === o.k)); }),
      toggleNwShot: function () { self.setState({ nwShot: !s.nwShot, nwErr: '' }); },
      nwShotText: s.nwShot ? '✓ صورة البطاقة اتصورت' : '📷 صوّر بطاقته', nwShotBd: s.nwShot ? '#1F6A34' : (s.nwErr ? '#B42318' : '#0E6B63'), nwShotBg: s.nwShot ? '#E8F3EC' : '#F1F8F7', nwShotFg: s.nwShot ? '#1F6A34' : '#0E6B63',
      nwErr: s.nwErr,
      saveNewW: function () {
        var need = [], n = s.nwName.trim();
        if (!n) need.push('الاسم');
        if (s.nwJob < 0) need.push('الوظيفة');
        if (!s.nwShot) need.push('صورة البطاقة');
        if (need.length) { self.setState({ nwErr: 'ناقص: ' + need.join('، ') }); return; }
        var nb = s.nwBus, j = (BUSES[nb].self ? NEW_STAFF_JOBS : NEW_JOBS)[s.nwJob], k = WORKERS.length;
        var isMgmt = mgrGrp(nb);
        // Optimistic local update so UI reacts immediately. RPC follows.
        var newKind = isMgmt ? 'manager' : j[0] === 'عامل نظافة' ? 'cleaner' : 'employee';
        WORKERS.push({ k: k, bus: nb, kind: newKind, rc: '', name: n, job: j[0], place: j[1] || '—', g: s.nwG || 's', leave: '', isNew: true });
        BUSES[nb].riders.push(k);
        var np = P.concat([{ st: 'out', arr: null, absent: false }]);
        self.commit({ P: np, screen: s.nwFrom, wBus: s.nwFrom === 'worker' ? nb : s.wBus, wK: -1, busSel: s.nwFrom === 'bus' ? nb : s.busSel, nwName: '', nwJob: -1, nwShot: false, nwErr: '' },
          (isMgmt ? 'موظف جديد في المصنع · ' : 'عامل جديد · ') + n + ' · ' + j[0] + ' · ' + (BUSES[nb].self ? BUSES[nb].name : 'عربية ' + BUSES[nb].name) + ' · اتبعت للـ HR يأكد بياناته', false, { newK: k, bus: nb, code: 'EVT-HR-HIRE', payload: Object.assign(payloadBus(nb), { name_ar: n, job_ar: j[0], place_ar: j[1] || null, is_mgmt: isMgmt, id_photo_taken: true }) });
        // Persist to DB via SECURITY DEFINER RPC (guards can't INSERT people via RLS).
        if (typeof Sink !== 'undefined' && Sink.rpc) {
          var rpcPayload = {
            name_ar: n,
            job_ar:  j[0],
            kind:    newKind,
            bus_id:  BUSES[nb].id || null,
            shift:   s.nwG === 'w' ? 'wafer' : 'plain',
          };
          Sink.rpc('guard_add_worker', { p_payload: rpcPayload }).then(function (r) {
            if (r && r.ok) {
              WORKERS[k].personId   = r.id;
              WORKERS[k].personCode = r.code;
              if (self.peopleByName) self.peopleByName[n] = { id: r.id, code: r.code, name_ar: n };
            } else {
              self.setState({ toast: 'تحذير: الاسم اتضاف محلياً، الحفظ في القاعدة فشل — اتصل بالـ IT (' + ((r && r.error) || 'unknown') + ')' });
            }
          }).catch(function (e) {
            self.setState({ toast: 'تحذير: الاسم اتضاف محلياً، الحفظ في القاعدة فشل — اتصل بالـ IT' });
            console.warn('[gate] guard_add_worker error:', e && e.message);
          });
        }
      },
      hasFile: !!W && !s.wMode && !isManagerKind(W), fCode: W ? wCode(W.k) : '', fHasTiles: fTiles.length > 0, fTiles: fTiles, fGroups: fGroups,
      fTabs: tabs([{ k: 'now', n: 'الحضور' }, { k: 'leave', n: 'الإجازات' }, { k: 'pen', n: 'الجزاءات' }, { k: 'info', n: 'بياناته' }], fTab, 'fTab'),
      showNav: s.screen !== 'login',
      backTo: backStep ? ('ل' + backStep.to).replace(/^لال/, 'لل') : '',
      backAria: backStep ? 'رجوع لـ ' + backStep.to : 'رجوع',
      backOff: !backStep ? 'true' : 'false', backBd: !backStep ? '#E3E1DA' : '#D9D7D0', backBg: !backStep ? '#F4F3EF' : '#FFFFFF', backFg: !backStep ? '#77756D' : '#1B1B18',
      goBack: function () { if (backStep) self.setState(Object.assign({ toast: '', askOut: '' }, backStep.patch)); },
      homeOff: (s.screen === 'home' || s.screen === 'register') ? 'true' : 'false', homeBd: (s.screen === 'home' || s.screen === 'register') ? '#E3E1DA' : '#D9D7D0', homeBg: (s.screen === 'home' || s.screen === 'register') ? '#F4F3EF' : '#FFFFFF', homeFg: (s.screen === 'home' || s.screen === 'register') ? '#77756D' : '#1B1B18',
      navHome: function () { if (s.screen !== 'home' && s.screen !== 'register') self.setState(Object.assign({ toast: '', askOut: '', stay: {}, wFrom: '', exitErr: '' }, homeP)); },
      exitAsk: s.askOut === s.screen, askExit: function () { self.setState({ askOut: s.screen }); }, exitNo: function () { self.setState({ askOut: '' }); },
      hasBack: !!backStep,
      goHome: function () { self.setState({ screen: 'home', wK: -1, wBus: -1, wAg: '', wMode: '', wFrom: '', wQ: '', busMode: '', exitIdx: -1, vErr: '', vhErr: '', agErr: '', toast: '' }); },
      goVisitor: go('visitor'), goVehicle: go('vehicle'), goLate: go('late'), goInside: go('inside'), goLog: go('log'),
      goLeave: function () { self.setState({ screen: 'leave', lf: LF0, toast: '' }); },
      lf: (function () {
        var lvMe = g.sub ? 'RK' : 'RH', myLvs = s.lvs.filter(function (r) { return r.who === lvMe; });
        return lvForm(self, { me: lvMe, groups: [{ name: 'لنفسي', list: [lvPerson(lvMe)] }], leaves: s.lvs, send: function (r, p, text, ev) {
          self.commit({ lvs: s.lvs.concat([r]), lf: LF0, screen: 'home' }, text + ' · ' + ev.code + ' ← ' + ev.to, true,
            { code: ev.code, payload: { who: r.who, name_ar: r.name, job_ar: r.job, type: r.type, start_date: dayKey(calDate(r.start)), start_day: r.start, days: r.days, sub: r.sub || null, steps: r.steps, by: r.by } });
        } });
      })(),
      lvHasList: (function () { var lvMe = g.sub ? 'RK' : 'RH'; return s.lvs.filter(function (r) { return r.who === lvMe; }).length > 0; })(),
      lvList: (function () { var lvMe = g.sub ? 'RK' : 'RH'; return s.lvs.filter(function (r) { return r.who === lvMe; }).slice().reverse().map(function (r) { return lvCard(self, r, null, [], '', null, null); }); })(),
      myLvSub: (function () { var lvMe = g.sub ? 'RK' : 'RH', myLvs = s.lvs.filter(function (r) { return r.who === lvMe; }), myReq = myLvs.slice(-1)[0]; return 'الرصيد السنوي: ' + lvDays2(lvBal(lvPerson(lvMe), myLvs).ann) + (myReq ? ' · آخر طلب: ' + lvState(myReq) : ''); })(),
      myLvFg: (function () { var lvMe = g.sub ? 'RK' : 'RH', myLvs = s.lvs.filter(function (r) { return r.who === lvMe; }), myReq = myLvs.slice(-1)[0]; return myReq && lvWaits(myReq) ? '#8A4500' : '#5F5E58'; })(),
      canSkipTime: !!SIM,
      skipTime: function () { if (!SIM) return; SIM.skip += 10; self.setState({ toast: 'الساعة بقت ' + hm(nowMin()) + ' (للتجربة بس)', lastId: null }); },
      toast: s.toast, toastBg: s.toast && s.toast.indexOf('⚠') >= 0 ? '#A11E14' : '#1B1B18', canUndo: self.canUndoEntry(s.log.filter(function (x) { return x.id === s.lastId; })[0]),
      undo: function () { self.undoEntry(s.lastId); },
      undoMore: s.screen !== 'log' && undoOther > 0, undoMoreText: (undoOther === 1 ? 'عملية تانية' : 'عمليات تانية') + ' تقدر تلغيها (' + undoOther + ')', goUndoLog: function () { self.setState({ screen: 'log', toast: '' }); },

      expectedBanners: pendExp.map(function (x) {
        return { at: 'الساعة ' + hm(x.at), name: x.name, host: x.host, arrive: function () { self.setState({ screen: 'visitor', vName: x.name, vCompany: x.company || '', vKnown: false, vOrg: x.org, vHost: x.host, vN: 1, vShot: false, vErr: '', toast: '' }); } };
      }),
      cntWorkers: workersIn, cntVisitors: visPeople, cntVehicles: vehIn.length,
      cntPrd: catCounts.prd, cntOpr: catCounts.opr, cntMnt: catCounts.mnt,
      cntCln: catCounts.cln, cntWhs: catCounts.whs, cntAdm: catCounts.adm,
      cntEng: catCounts.eng, cntSup: catCounts.sup, cntSec: catCounts.sec,
      cntExtra: Object.keys(catExtra).map(function (n) { return { name: n, n: catExtra[n] }; }),
      toutLine: [outNow ? outNow + ' برة بإذن' : '', yardW.length ? yardW.length + ' في الساحة' : ''].filter(Boolean).join(' · ') || 'مفيش حد برة بإذن', toutFg: (outNow || yardW.length) ? '#8A4500' : '#5F5E58',
      busesLine: 'وصل ' + arrivedBuses + ' من ' + BUSES.filter(function (b) { return !b.self; }).length, busTiles: busTiles,
      q: s.q || '', setQ: function (e) { self.setState({ q: e.target.value }); }, hasQ: qN.length >= 2, qRows: qAll.slice(0, 8), qNone: qN.length >= 2 && !qAll.length, qMore: qAll.length > 8,
      hasNotes: noteGroups.length > 0, noteGroups: noteGroups,
      visTileSub: 'جوه: ' + visPeople + (pendExp.length ? ' · مستنيين: ' + pendExp.length : ''), visTileFg: pendExp.length ? '#8A4500' : '#5F5E58',
      vehTileSub: 'جوه: ' + vehIn.length + ' · توريد وتحميل',
      lateTileSub: (lateBuses.length ? lateBuses.length + ' عربية متأخرة · ' : '') + absCount + ' غايب · ' + lateRows.length + ' متأخر',
      lateTileFg: lateBuses.length || absCount ? '#8A4500' : '#5F5E58', lateTileBd: lateBuses.length || absCount ? '#C26A00' : '#E3E1DA',
      logCount: s.log.length,

      busName: bsel.self ? bsel.name : 'عربية ' + bsel.name, busInfo: bsel.self ? bsel.from + ' · كل واحد بيتسجل لوحده · الوردية ' + hm(busDue(bi, now)) : 'من ' + bsel.from + ' · ' + bsel.n + ' راكب · لازم توصل ' + hm(busDue(bi, now)),
      busStText: bst.t, busStBg: bst.bg, busStFg: bst.fg,
      busWaiting: bb.arr == null && !bsel.self, busChecking: checking,
      busHint: 'كل اللي في العربية متعلمين حاضر. دوس «غايب» على اللي ما نزلش من العربية بس.',
      rosterRows: rosterRows,
      busArrive: function () {
        var due = busDue(bi, now), late = now - due > GRACE;
        self.commit({ B: setB(bi, { arr: now }), draftAbs: {} }, 'عربية ' + bsel.name + ' وصلت' + (late ? ' متأخرة ' + fmtDur(now - due) + ' · التأخير على السواق مش على الركاب · ' + fineTxt(now - due) + ' · اتبلّغ الـ HR' : ''), true, { code: 'EVT-BUS-ARR', payload: Object.assign(payloadBus(bi), { due_min: due, arr_min: now, lateness_min: late ? now - due : 0, grace_applied: !late && (now - due) > 0, fine_egp: late ? busFine(now - due) : 0 }) });
      },
      // ===== عذر قهري لتأخير العربية =====
      fmShow: !bsel.self && ((bb.arr != null && bb.arr - busDue(bi, now) > GRACE) || !!depI),
      fmLateText: fk === 'fmL' ? depTxt(depI) + ' · التأخير على السواق مش على الركاب' : bb.arr != null ? 'العربية اتأخرت ' + fmtDur(bb.arr - busDue(bi, now)) + ' · التأخير على السواق مش على الركاب' + (bb.fm ? '' : ' · ' + fineTxt(bb.arr - busDue(bi, now))) : '',
      fmAsk: !bb[fk] && s.busMode !== 'fm', fmForm: !bb[fk] && s.busMode === 'fm', fmDone: !!bb[fk],
      fmStart: function () { self.setState({ busMode: 'fm', fmR: '', fmPhoto: false, fmWit: {} }); },
      fmCancel: function () { self.setState({ busMode: '' }); },
      fmReasonOpts: FM_REASONS.map(function (r) { return Object.assign({ name: r, pick: function () { self.setState({ fmR: r }); } }, sel(s.fmR === r)); }),
      fmPhotoText: s.fmPhoto ? '✓ صورة من السواق وقت المشكلة' : 'صوّر الصورة اللي السواق صوّرها وقت المشكلة', fmPhotoBd: s.fmPhoto ? '#1F6A34' : '#9A9890', fmPhotoBg: s.fmPhoto ? '#E8F3EC' : '#FFFFFF', fmPhotoFg: s.fmPhoto ? '#1F6A34' : '#1B1B18',
      fmTogglePhoto: function () { self.setState({ fmPhoto: !s.fmPhoto }); },
      fmWitOpts: riders.filter(function (k) { return !WORKERS[k].leave && !(s.draftAbs || {})[k] && !P[k].absent; }).map(function (k) { var w = WORKERS[k]; return Object.assign({ name: w.name, sub: w.job, pick: function () { var o = Object.assign({}, s.fmWit || {}); if (o[k]) delete o[k]; else o[k] = 1; self.setState({ fmWit: o }); } }, sel(!!(s.fmWit || {})[k])); }),
      fmMissing: !s.fmR ? 'اختار السبب' : (!s.fmPhoto && !Object.keys(s.fmWit || {}).length) ? 'لازم إثبات: صورة من السواق أو شهادة حد من الركاب' : '',
      fmCanSave: !!s.fmR && (s.fmPhoto || Object.keys(s.fmWit || {}).length > 0),
      fmSave: function () {
        var wit = Object.keys(s.fmWit || {}).map(function (k) { return WORKERS[k].name; });
        if (!s.fmR || (!s.fmPhoto && !wit.length)) return;
        var proof = [s.fmPhoto ? 'صورة من السواق' : '', wit.length ? 'شهادة ' + wit.join('، ') : ''].filter(Boolean).join(' + ');
        var fo = {}; fo[fk] = { r: s.fmR, photo: !!s.fmPhoto, wit: wit, st: 'مستني القرار' };
        self.commit({ B: setB(bi, fo), busMode: '' }, 'عربية ' + bsel.name + ' · عذر قهري للتأخير' + (fk === 'fmL' ? ' في الانصراف' : '') + ': ' + s.fmR + ' · الإثبات: ' + proof + ' · خصم التأخير متعلق لحد قرار الـ HR والمدير العام', true, { code: 'EVT-BUS-FM', payload: Object.assign(payloadBus(bi), { kind: fk === 'fmL' ? 'departure' : 'arrival', reason: s.fmR, has_photo: !!s.fmPhoto, witnesses: wit, proof: proof, status: 'pending_review' }) });
      },
      fmDoneText: bb[fk] ? 'عذر قهري' + (fk === 'fmL' ? ' في الانصراف' : '') + ': ' + bb[fk].r + ' · الإثبات: ' + [bb[fk].photo ? 'صورة من السواق' : '', bb[fk].wit.length ? 'شهادة ' + bb[fk].wit.join('، ') : ''].filter(Boolean).join(' + ') + ' · خصم التأخير متعلق لحد قرار الـ HR والمدير العام' : '',
      busConfirmLabel: 'تأكيد الحضور', busConfirmSub: 'حاضر ' + cntPr + ' · غايب ' + cntAbs + (cntSelf ? ' · جه لوحده ' + cntSelf : '') + (cntLv ? ' · إجازة ' + cntLv : ''),
      busConfirm: function () {
        var o = {}, ab = [], pres = [], promises = [];
        riders.forEach(function (k) {
          var w = WORKERS[k];
          if (w.leave || P[k].arr != null) return;
          var pp = payloadPerson(k);
          if (s.draftAbs[k]) {
            o[k] = { absent: true };
            ab.push(w.name);
            if (typeof Sink !== 'undefined' && Sink.currentSession && Sink.currentSession()) {
              promises.push(Sink.log('EVT-ATT-ABS', Object.assign(pp, { bus_code: payloadBus(bi).bus_code, bus_id: payloadBus(bi).bus_id, reason: 'not_on_bus', seat_fare_applies: !bsel.self && !bsel.stay }), 'غياب: ' + w.name).catch(function () { return null; }));
            }
          } else {
            o[k] = { st: 'in', arr: bb.arr, absent: false, via: 'bus' };
            pres.push(w.name);
            if (typeof Sink !== 'undefined' && Sink.currentSession && Sink.currentSession()) {
              promises.push(Sink.log('EVT-ATT-ARR', Object.assign(pp, { bus_code: payloadBus(bi).bus_code, bus_id: payloadBus(bi).bus_id, via: 'bus', arr_min: bb.arr }), 'حضور: ' + w.name).catch(function () { return null; }));
            }
          }
        });
        // Aggregate commit — returns local entry id so we can bind per-rider server ids for undo.
        var entryId = self.commit({ P: setPk(o), B: setB(bi, { confirmed: true }), draftAbs: {} }, 'حضور عربية ' + bsel.name + ' · حاضر ' + cntPr + (ab.length ? ' · غايب: ' + ab.join('، ') + (bsel.self || bsel.stay ? '' : ' · الغايب بيتخصم منه تمن كرسيه') + ' · اتبلّغ المشرف والـ HR' : ''));
        self.trackBatch(entryId, promises);
      },
      busCanLeave: !bsel.self && bb.confirmed && bb.left == null && !leaving && inRiders.length > 0,
      depNote: !bsel.self && !bsel.stay && bb.confirmed && bb.left == null ? 'ميعاد انصراف العربية ' + hm(shiftEndBus) + ' · لازم تسجّل انصرافها هنا ساعتها. التأخير بيتحسب على السواق، ولو ما سجلتش انصراف بيتحسب عليها نص ساعة تأخير.' : '',
      busStartLeave: function () { self.setState({ busMode: 'leave', stay: {} }); },
      busLeaving: leaving,
      busLeaveLabel: 'العربية مشيت', busLeaveSub: 'ماشيين ' + (inRiders.length - cntStay) + (cntStay ? ' · أوفرتايم ' + cntStay : '') + (now < shiftEndBus ? ' · قبل الميعاد بـ ' + fmtDur(shiftEndBus - now) : now - shiftEndBus > GRACE ? ' · هتتسجل متأخرة ' + fmtDur(now - shiftEndBus) : ''),
      busLeave: function () {
        var o = {}, st = [], dep = [], promises = [];
        inRiders.forEach(function (k) {
          var w = WORKERS[k], pp = payloadPerson(k);
          if (s.stay[k]) {
            st.push(w.name);
            if (typeof Sink !== 'undefined' && Sink.currentSession && Sink.currentSession()) {
              promises.push(Sink.log('EVT-ATT-OT', Object.assign(pp, { bus_code: payloadBus(bi).bus_code, bus_id: payloadBus(bi).bus_id }), 'أوفرتايم: ' + w.name).catch(function () { return null; }));
            }
          } else {
            o[k] = { st: 'out', outAt: now };
            dep.push(w.name);
            if (typeof Sink !== 'undefined' && Sink.currentSession && Sink.currentSession()) {
              promises.push(Sink.log('EVT-ATT-OUT', Object.assign(pp, { bus_code: payloadBus(bi).bus_code, bus_id: payloadBus(bi).bus_id, out_min: now, with_bus: true }), 'انصراف مع العربية: ' + w.name).catch(function () { return null; }));
            }
          }
        });
        var dl = now - shiftEndBus;
        // Aggregate bus-departure event + per-rider server-id tracking for batch undo
        var entryId = self.commit({ P: setPk(o), B: setB(bi, { left: now }), busMode: '', stay: {} }, 'انصراف عربية ' + bsel.name + ' · ماشيين ' + (inRiders.length - st.length) + (st.length ? ' · أوفرتايم: ' + st.join('، ') : '') + (dl > GRACE ? ' · متأخرة عن ميعاد الانصراف (' + hm(shiftEndBus) + ') ' + fmtDur(dl) + ' · التأخير على السواق · اتبلّغ الـ HR' : ''), true, { code: 'EVT-BUS-DEP', payload: Object.assign(payloadBus(bi), { left_min: now, due_end_min: shiftEndBus, lateness_min: dl > GRACE ? dl : 0, stayers_count: st.length, departed_count: dep.length }) });
        self.trackBatch(entryId, promises);
      },

      agLateShow: agLateList.length > 0, agLateText: 'تأخير المكتب النهارده: ' + agLateList.length + (agLateList.length === 1 ? ' عامل' : ' عمال') + ' · ' + fmtDur(agLateSum) + ' · على المكتب', agLateRule: 'التأخير على المكتب مش على العمال، والحساب عند الـ HR.',
      agCount: 'جه ' + s.agToday.length + ' من ' + AG_ROLES.reduce(function (t, r) { return t + (s.agReq[r] || 0); }, 0) + ' مطلوبين',
      agReqRows: AG_ROLES.map(function (r) {
        var got = s.agToday.filter(function (a) { return a.role === r; }).length, req = s.agReq[r] || 0;
        var setR = function (d) { return function () { self.setAgencyTarget(r, Math.max(0, (self.state.agReq[r] || 0) + d)); }; };
        return { name: r, got: 'جه ' + got + ' من', req: req, fg: got < req ? '#8A4500' : '#1F6A34', dn: setR(-1), up: setR(1) };
      }),
      agRoleOpts: AG_ROLES.map(function (r) { return Object.assign({ name: r, pick: function () { self.setState({ agRole: r }); } }, sel(s.agRole === r)); }), agRows: agRows, hasAgRecent: agRecent.length > 0, agRecent: agRecent,
      agName: s.agName, setAgName: function (e) { var v = toDig(e.target.value), r = agRoleOf(s.agKnown, v); self.setState(Object.assign({ agName: v, agErr: '' }, r ? { agRole: r } : {})); }, agNameBd: s.agErr && !s.agName.trim() ? '#B42318' : '#D9D7D0',
      toggleAgShot: function () { self.setState({ agShot: !s.agShot, agErr: '' }); },
      agShotText: s.agShot ? '✓ اتأكدت من بطاقته' : 'اتأكد من بطاقته (أول مرة بس)', agShotAria: s.agShot ? 'اتأكدت من بطاقته' : 'اتأكد من بطاقته',
      agShotBd: s.agShot ? '#1F6A34' : (s.agErr ? '#B42318' : '#0E6B63'), agShotBg: s.agShot ? '#E8F3EC' : '#F1F8F7', agShotFg: s.agShot ? '#1F6A34' : '#0E6B63',
      agErr: s.agErr, agAnyIn: agIn.length > 0,
      saveAgent: function () {
        var n = s.agName.trim(), need = [];
        if (!n) need.push('الاسم');
        var known = agFind(s.agKnown, n);
        if (known) n = known[0];  // same person, spelt a little differently
        if (n && !known && !s.agShot) need.push('التأكد من البطاقة');
        var here = s.agToday.filter(function (a) { return normA(a.name) === normA(n); })[0];
        if (n && here) { self.setState({ agErr: here.name + (here.out != null ? ' اتسجل النهارده وانصرف · لو رجع افتحه من البحث في الرئيسية ودوس «دخل تاني»' : ' متسجل النهارده خلاص') }); return; }
        if (AG_ROLES.indexOf(s.agRole) < 0) need.push('نوع الشغل');
        if (need.length) { self.setState({ agErr: 'ناقص: ' + need.join('، ') }); return; }
        var isNew = !known, role = s.agRole;
        self.commit({ agToday: s.agToday.concat([{ name: n, role: role, arr: now, late: agLateMin(now, now), out: null, isNew: isNew }]), agKnown: isNew ? [[n, role]].concat(s.agKnown) : s.agKnown, agName: '', agShot: false, agErr: '' },
          'مكتب البراء · حضور ' + n + ' (' + role + (isNew ? ' · أول مرة' : '') + ')' + agLateTxt(now, now), true, { code: 'EVT-AG-ARR', payload: { name_ar: n, role: role, arr_min: now, late_min: agLateMin(now, now), first_time: isNew } });
        // If first-time, mirror to Supabase agency_workers so HR sees the new name
        if (isNew && typeof Sink !== 'undefined') {
          self.agBook = Sink.upsert('agency_workers', { name_ar: n, role: role, first_seen: dayKey(), deleted_at: null }, 'name_ar')
            .catch(function (e) {
              console.warn('agency_workers upsert failed:', e && e.message);
              self.setState({ toast: '⚠ حضور ' + n + ' اتسجل، بس اسمه ما اتحفظش للمرة الجاية' });
            });
        }
      },
      agAllOut: function () {
        // Emit per-worker EVT-AG-OUT events then aggregate commit; track server ids for batch undo.
        var promises = [];
        s.agToday.forEach(function (a) {
          if (a.out != null) return;
          if (typeof Sink !== 'undefined' && Sink.currentSession && Sink.currentSession()) {
            promises.push(Sink.log('EVT-AG-OUT', { name_ar: a.name, role: a.role, out_min: now, bulk: true }, 'انصراف مع الكل: ' + a.name).catch(function () { return null; }));
          }
        });
        var entryId = self.commit({ agToday: s.agToday.map(function (a) { return a.out == null ? Object.assign({}, a, { out: now }) : a; }) }, 'مكتب البراء · انصراف الكل (' + agIn.length + ')', false, { code: 'EVT-AG-OUT-ALL', payload: { count: agIn.length, out_min: now } });
        self.trackBatch(entryId, promises);
      },

      wHas: !!W || !!(isAgBus && s.wAg),
      wName: W ? W.name : isAgBus ? s.wAg : '', wJob: W ? W.job + ' · ' + W.place + ' · عربية ' + BUSES[W.bus].name : isAgBus && s.wAg ? 'عمالة مؤقتة · مكتب البراء · ' + agKnownRole : '',
      wShift: isAgBus && s.wAg ? 'وردية السادة: ' + hm(shiftStart('s', now)) + ' – ' + hm(shiftStart('s', now) + SHIFT_LEN) : W ? 'الوردية: ' + hm(shiftStart(W.g, now)) + ' – ' + hm(shiftStart(W.g, now) + SHIFT_LEN) : '',
      wStText: wSt.t, wStBg: wSt.bg, wStFg: wSt.fg, wWarn: wWarn, wActs: wActs, wToutMode: (!!W || !!(isAgBus && s.wAg)) && ['tout', 'brk', 'rest'].indexOf(s.wMode) >= 0, toutTitle: s.wMode === 'brk' ? 'بريك ولا صلاة؟' : s.wMode === 'rest' ? 'سبب الراحة الاستثنائية' : 'خارج ليه؟', toutNote: s.wMode === 'brk' ? 'البريك ساعة في اليوم في أي وقت، والمهم المجموع. والصلاة مرتين كل مرة ' + PRAY_MIN + ' دقايق. اللي يزيد بيتحسب تأخير.' : s.wMode === 'rest' ? 'الراحة الاستثنائية ما بتتخصمش من ساعة البريك، بس لازم سبب وبتتبلّغ للمشرف.' : 'الإذن لازم يكون من رئيسه المباشر. هيتسجل وقت الخروج ووقت الرجوع.', wModeBack: function () { self.setState({ wMode: s.wMode === 'rest' ? 'brk' : '' }); }, toutReasons: toutReasons, wChgMode: !!W && (s.wMode === 'chg' || s.wMode === 'why'), wChgTitle: s.wMode === 'chg' ? 'ورديته النهارده إيه؟' : 'جه لوحده ليه؟', chgOpts: chgOpts, wChgBack: function () { self.setState({ wMode: s.wMode === 'chg' ? 'why' : '' }); },

      hasVisInside: visInside.length > 0, visInside: visInside,
      vName: s.vName, setVName: function (e) { self.setState({ vName: toDig(e.target.value), vKnown: false, vErr: '' }); }, vNameBd: vMiss(!!s.vName.trim()),
      vOrgOpts: chipList(V_ORGS, s.vOrg, 'vOrg'), vHostOpts: chipList(V_HOSTS, s.vHost, 'vHost'),
      vCoOpts: uniq(s.vBook.map(function (b) { return b.company; })).map(function (c) { return Object.assign({ name: c, pick: function () { self.setState({ vCo: s.vCo === c ? '' : c }); } }, sel(s.vCo === c)); }),
      hasVBookRows: !!s.vCo, vBookRows: s.vBook.filter(function (b) { return b.company === s.vCo; }).map(function (b) {
        var inside = visIn.some(function (v) { return v.name === b.name; }), picked = s.vName === b.name && s.vKnown;
        return { name: b.name, sub: b.org + ' · آخر مرة عند ' + b.host, act: inside ? 'جوه دلوقتي' : picked ? '✓ اتختار' : 'اختار', bd: picked ? '#0E6B63' : '#D9D7D0',
          pick: function () { if (inside) return; self.setState({ vName: b.name, vCompany: b.company, vOrg: b.org, vHost: b.host, vN: 1, vShot: true, vKnown: true, vErr: '' }); } };
      }),
      vCompany: s.vCompany, setVCompany: function (e) { self.setState({ vCompany: toDig(e.target.value), vKnown: false, vErr: '' }); }, vCompanyBd: vMiss(!!s.vCompany.trim()),
      vNOpts: [1, 2, 3, 4, 5].map(function (n) { return Object.assign({ name: String(n), pick: function () { self.setState({ vN: n }); } }, sel(s.vN === n)); }),
      toggleVShot: function () { self.setState({ vShot: !s.vShot, vErr: '' }); },
      vShotText: s.vKnown ? '✓ بطاقته محفوظة من الزيارة اللي فاتت' : s.vShot ? '✓ صورة البطاقة اتصورت' : '📷 صوّر بطاقة الزائر', vShotAria: s.vShot ? 'البطاقة اتصورت · صوّر تاني' : 'صوّر بطاقة الزائر',
      vShotBd: s.vShot ? '#1F6A34' : (s.vErr ? '#B42318' : '#0E6B63'), vShotBg: s.vShot ? '#E8F3EC' : '#F1F8F7', vShotFg: s.vShot ? '#1F6A34' : '#0E6B63',
      vErr: s.vErr,
      saveVisitor: function () {
        var need = [];
        if (!s.vName.trim()) need.push('الاسم');
        if (!s.vCompany.trim()) need.push('الشركة أو الجهة');
        if (!s.vOrg) need.push('نوع الزيارة');
        if (!s.vHost) need.push('جاي عند مين');
        if (!s.vShot) need.push('صورة البطاقة');
        if (need.length) { self.setState({ vErr: 'ناقص: ' + need.join('، ') }); return; }
        var ex = s.expected.map(function (x) { return x.name === s.vName ? Object.assign({}, x, { done: true }) : x; });
        var vnm = s.vName.trim(), vco = s.vCompany.trim();
        var book = s.vBook.filter(function (b) { return !(b.name === vnm && b.company === vco); }).concat([{ name: vnm, company: vco, org: s.vOrg, host: s.vHost }]);
        self.commit({ visitors: s.visitors.concat([{ name: vnm, company: vco, org: s.vOrg, host: s.vHost, n: s.vN, at: now, out: null }]), expected: ex, vBook: book, vName: '', vCompany: '', vOrg: '', vHost: '', vN: 1, vShot: false, vKnown: false, vErr: '' },
          'زائر دخل · ' + vnm + (s.vN > 1 ? ' ومعاه ' + (s.vN - 1) : '') + ' (' + vco + ' · ' + s.vOrg + ') · اتبلّغ ' + s.vHost, false, { code: 'EVT-VIS-IN', payload: { name_ar: vnm, company: vco, kind: s.vOrg, host: s.vHost, count: s.vN, in_min: now, id_photo_taken: true } });
        self.scrollTop();
        // Mirror the recognition book to Supabase so a reloaded gate remembers this visitor
        if (typeof Sink !== 'undefined') {
          Sink.upsert('visitor_book', { name_ar: vnm, company: vco, kind: s.vOrg, last_host: s.vHost, last_seen: dayKey() }, 'name_ar,company')
            .catch(function (e) { console.warn('visitor_book upsert failed:', e && e.message); });
        }
      },

      vhTabs: tabs([{ k: 'in', n: 'عربية داخلة' }, { k: 'out', n: 'جوه دلوقتي (' + vehIn.length + ')' }], s.vhTab, 'vhTab'),
      vhTabIn: s.vhTab === 'in', vhTabOut: s.vhTab === 'out',
      vhCoOpts: uniq(s.vhBook.map(function (b) { return b.company; })).map(function (c) { return Object.assign({ name: c, pick: function () { self.setState({ vhCo: s.vhCo === c ? '' : c }); } }, sel(s.vhCo === c)); }),
      hasVhBookRows: !!s.vhCo, vhBookRows: s.vhBook.filter(function (b) { return b.company === s.vhCo; }).map(function (b) {
        var inside = vehIn.some(function (o) { return plateKey(o.v.plate) === plateKey(b.plate); }), picked = s.vPlate === b.plate && s.vhKnown;
        return { plate: b.plate, sub: b.kind + (b.mat ? ' · ' + b.mat : '') + ' · السواق: ' + b.drivers.join(' أو '), act: inside ? 'جوه دلوقتي' : picked ? '✓ اتختارت' : 'اختار', fg: inside ? '#5F5E58' : '#0E6B63', bd: picked ? '#0E6B63' : '#D9D7D0',
          pick: function () { if (inside) return; self.setState({ vPlate: b.plate, vhCompany: b.company, vKind: kindNow(b.kind), vMat: b.mat, vDriver: b.drivers[0] || '', vGate: -1, vhShot: true, vhKnown: true, vhErr: '' }); } };
      }),
      vhCompany: s.vhCompany, setVhCompany: function (e) { self.setState({ vhCompany: toDig(e.target.value), vhKnown: false, vhErr: '' }); }, vhCompanyBd: vhMiss(!!s.vhCompany.trim()),
      hasDrvOpts: drvOpts.length > 0, vDrvOpts: drvOpts.map(function (d) { return Object.assign({ name: d, pick: function () { self.setState({ vDriver: d, vhErr: '' }); } }, sel(s.vDriver === d)); }),
      vKindOpts: VH_KINDS.map(function (k) { return Object.assign({ name: k, pick: function () { self.setState({ vKind: k, vGate: -1, vMat: '', vhErr: '' }); } }, sel(s.vKind === k)); }),
      isSupply: kindCode(s.vKind) === 'RAW_IN',
      vMatOpts: VH_MATS.map(function (k) { return Object.assign({ name: k, pick: function () { self.setState({ vMat: k, vhErr: '' }); } }, sel(s.vMat === k)); }),
      vSup: s.vSup, setVSup: function (e) { self.setState({ vSup: toDig(e.target.value) }); },
      vPlate: s.vPlate, setVPlate: function (e) { self.setState({ vPlate: toDig(e.target.value), vhKnown: false, vhErr: '' }); }, vPlateBd: vhMiss(!!s.vPlate.trim()),
      vGateOpts: GATES.map(function (gt, i) { return Object.assign({ name: gt.name, pick: function () { self.setState({ vGate: i }); } }, sel(vGateEff === i)); }),
      vDriver: s.vDriver, setVDriver: function (e) { self.setState({ vDriver: toDig(e.target.value), vhErr: '' }); }, vDriverBd: vhMiss(!!s.vDriver.trim()),
      toggleVhShot: function () { self.setState({ vhShot: !s.vhShot, vhErr: '' }); },
      vhShotText: s.vhKnown ? '✓ عربية متسجلة قبل كده' : s.vhShot ? '✓ اتأكدت من رقم اللوحة' : 'اتأكد من رقم اللوحة على العربية', vhShotAria: s.vhShot ? 'اتأكدت من رقم اللوحة' : 'اتأكد من رقم اللوحة على العربية',
      vhShotBd: s.vhShot ? '#1F6A34' : (s.vhErr ? '#B42318' : '#0E6B63'), vhShotBg: s.vhShot ? '#E8F3EC' : '#F1F8F7', vhShotFg: s.vhShot ? '#1F6A34' : '#0E6B63',
      vhErr: s.vhErr,
      saveVehicle: function () {
        var need = [];
        if (!s.vhCompany.trim()) need.push('الشركة');
        if (!s.vKind) need.push('نوع العربية');
        if (kindCode(s.vKind) === 'RAW_IN' && !s.vMat) need.push('جايبة إيه');
        if (!s.vPlate.trim()) need.push('رقم اللوحة');
        if (!s.vDriver.trim()) need.push('اسم السواق');
        if (!s.vhShot) need.push('التأكد من رقم اللوحة');
        var gi = vGateEff < 0 ? 0 : vGateEff;
        if (!GATES[gi]) need.push('البوابة');
        if (need.length) { self.setState({ vhErr: 'ناقص: ' + need.join('، ') }); return; }
        var pl = s.vPlate.trim(), co = s.vhCompany.trim(), dr = s.vDriver.trim(), kc = kindCode(s.vKind);
        var twin = vehIn.filter(function (o) { return plateKey(o.v.plate) === plateKey(pl); })[0];
        if (twin) { self.setState({ vhErr: 'العربية دي متسجلة جوه من ' + vehSince(twin.v) + ' · سجّل خروجها الأول من «جوه دلوقتي»' }); return; }
        var old = s.vhBook.filter(function (b) { return plateKey(b.plate) === plateKey(pl); })[0];
        if (old) pl = old.plate;  // same truck typed with different spaces
        var vbook = s.vhBook.filter(function (b) { return b.plate !== pl; }).concat([{ plate: pl, company: co, kind: s.vKind, mat: s.vMat, drivers: uniq([dr].concat(old ? old.drivers : [])) }]);
        self.commit({ vehicles: s.vehicles.concat([{ plate: pl, kind: s.vKind, kindCode: kc, mat: s.vMat, sup: co, gateName: GATES[gi].name, driver: dr, atMs: nowMs(), out: null }]), vhBook: vbook,
          vKind: '', vMat: '', vSup: '', vPlate: '', vGate: -1, vDriver: '', vhShot: false, vhErr: '', vhCompany: '', vhKnown: false },
          'عربية نقل دخلت · ' + pl + ' · ' + co + ' · ' + s.vKind + (s.vMat ? ' ' + s.vMat : '') + ' · ' + GATES[gi].name, false, { code: 'EVT-VEH-IN', payload: { plate: pl, company: co, kind: s.vKind, kind_code: kc || null, material: s.vMat || null, gate_code: GATES[gi].code, gate_name_ar: GATES[gi].name, driver: dr, in_min: now } });
        self.scrollTop();
        // Mirror the vehicle book to Supabase. Merge drivers list (old + new).
        if (typeof Sink !== 'undefined') {
          var mergedDrivers = uniq([dr].concat(old ? old.drivers : []));
          Sink.upsert('vehicle_book', { plate: pl, company: co, kind: s.vKind, material: s.vMat || null, drivers: mergedDrivers, deleted_at: null }, 'plate')
            .catch(function (e) {
              console.warn('vehicle_book upsert failed:', e && e.message);
              self.setState({ toast: '⚠ بيانات العربية ما اتحفظتش للمرة الجاية · هتتكتب تاني لما تيجي' });
            });
        }
      },
      noVehInside: vehInside.length === 0, vehInside: vehInside,
      exitOpen: !!EX, exitPlate: EX ? EX.plate : '', exitNeedDoc: !!EX && EX.kindCode === 'FG_OUT', exitNeedLoad: !!EX && EX.kindCode === 'RAW_IN',
      exitDoc: s.exitDoc, setExitDoc: function (e) { self.setState({ exitDoc: toDig(e.target.value).replace(/[^0-9]/g, ''), exitErr: '' }); },
      exitDocBd: s.exitErr && !s.exitDoc ? '#B42318' : '#D9D7D0',
      exitLoadOpts: ['فاضية', 'راجعة بحمولة (مرتجع)'].map(function (k) { return Object.assign({ name: k, pick: function () { self.setState({ exitLoad: k, exitErr: '' }); } }, sel(s.exitLoad === k)); }),
      exitErr: s.exitErr,
      cancelExit: function () { self.setState({ exitIdx: -1, exitErr: '' }); },
      confirmExit: function () {
        if (!EX) return;
        if (EX.kindCode === 'FG_OUT' && !s.exitDoc) { self.setState({ exitErr: 'اكتب رقم إذن الخروج الأول' }); return; }
        if (EX.kindCode === 'RAW_IN' && !s.exitLoad) { self.setState({ exitErr: 'اختار العربية خارجة فاضية ولا بحمولة' }); return; }
        var vs = s.vehicles.slice(); vs[s.exitIdx] = Object.assign({}, EX, { out: now, outMs: nowMs() });
        var extra = EX.kindCode === 'FG_OUT' ? ' · إذن خروج رقم ' + s.exitDoc : ' · ' + s.exitLoad;
        self.commit({ vehicles: vs, exitIdx: -1, exitDoc: '', exitLoad: '', exitErr: '' }, 'عربية نقل خرجت · ' + EX.plate + ' · ' + EX.kind + extra + ' · فضلت جوه ' + fmtDur(vehMins(EX)), false, { code: 'EVT-VEH-OUT', payload: { plate: EX.plate, kind: EX.kind, kind_code: EX.kindCode || null, permit_no: EX.kindCode === 'FG_OUT' ? s.exitDoc : null, load: EX.kindCode === 'RAW_IN' ? s.exitLoad : null, duration_min: vehMins(EX), out_min: now } });
      },

      lateTabs: tabs([{ k: 'b', n: 'عربيات (' + lateBuses.length + ')' }, { k: 'a', n: 'غياب (' + absRows.length + ')' }, { k: 'l', n: 'تأخير (' + lateRows.length + ')' }], s.lateTab, 'lateTab'),
      lateList: lateList, noLateRows: lateList.length === 0,
      noLateText: s.lateTab === 'b' ? 'مفيش عربيات متأخرة' : s.lateTab === 'a' ? 'مفيش غياب لحد دلوقتي' : 'مفيش حد متأخر',
      insideTotal: (workersIn + visPeople) + ' شخص و' + vehIn.length + ' عربية نقل',
      inTabs: tabs([{ k: 'w', n: 'موظفين (' + workersIn + ')' }, { k: 'v', n: 'زوار (' + visPeople + ')' }, { k: 'c', n: 'عربيات (' + vehIn.length + ')' }], s.inTab, 'inTab'), inRows: inRows,
      logRows: s.log.map(function (l) { var can = self.canUndoEntry(l), left = can ? Math.max(1, Math.ceil((UNDO_MS - (nowMs() - l.at)) / 60000)) : 0;
        return { t: hm(l.m), text: l.text, sentText: SIM ? 'تجربة · مش محفوظ' : l.sent ? '✓ اتبعت' : l.sendErr ? '⚠ مش اتحفظ' : 'مستني النت', sentFg: l.sent ? '#1F6A34' : l.sendErr ? '#A11E14' : '#8A4500',
          canUndo: can, undoHint: 'تقدر تلغيها لمدة ' + (left === 1 ? 'دقيقة' : left === 2 ? 'دقيقتين' : left + ' دقايق') + ' كمان', undo: function () { self.undoEntry(l.id); },
          undone: !!l.undone, textDeco: l.undone ? 'line-through' : 'none', textFg: l.undone ? '#8A8880' : '#1B1B18' }; }),
      logHint: undoN ? 'أي عملية عدى عليها أقل من 3 دقايق تقدر تلغيها من هنا.' : 'الإلغاء متاح لأي عملية لحد 3 دقايق من تسجيلها.'
    };
  }
}

AppRuntime.mount(GateApp, {"nightShift": false});

})();
