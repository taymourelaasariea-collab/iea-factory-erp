// End-to-end tests for the gate and admin apps on an in-memory database (fake-db.mjs).
// Nothing here reaches Supabase. Needs Chrome: set CHROME_PATH if it is not found.
import { after, before, beforeEach, afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import puppeteer from 'puppeteer-core';
import { startFakeDb, PINS } from './fake-db.mjs';

const CHROME = [process.env.CHROME_PATH, '/usr/bin/google-chrome', '/usr/bin/chromium', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find((p) => p && existsSync(p));
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
let browser, f, page, errors;

before(async () => { browser = await puppeteer.launch({ executablePath: CHROME, args: ['--no-sandbox'] }); });
after(async () => { await browser?.close(); });
beforeEach(async () => { f = await startFakeDb(); errors = []; });
afterEach(async () => { await page?.close(); page = null; f.close(); assert.deepEqual(errors, [], 'script errors'); });

const at = (cairo) => { f.ctl.clock = Date.parse(cairo) - Date.now(); };   // e.g. '2027-01-10T07:20+02:00'
const text = () => page.evaluate(() => document.body.innerText);
async function until(re, ms = 4000) {
  for (let t = 0; t < ms; t += 50) { const s = await text(); if (re.test(s)) return s; await pause(50); }
  assert.fail(`never saw ${re}\n--- screen ---\n${(await text()).slice(0, 1500)}`);
}
async function open(path) {
  if (!page) {
    page = await browser.newPage();
    await page.setViewport({ width: 390, height: 844 });
    await page.emulateTimezone('Africa/Cairo');
    page.on('pageerror', (e) => errors.push(e.message));
  }
  await page.evaluateOnNewDocument((off) => {
    const Real = window.__RealDate || Date; window.__RealDate = Real;
    window.Date = class extends Real { constructor(...a) { if (a.length) super(...a); else super(Real.now() + off); } static now() { return Real.now() + off; } };
  }, f.ctl.clock);
  await page.goto(f.origin + path, { waitUntil: 'load' });
  await pause(250);
}
async function tap(re, nth = 0) {
  const ok = await page.evaluate((src, i) => {
    const b = [...document.querySelectorAll('button')].filter((x) => new RegExp(src).test(x.innerText.replace(/\s+/g, ' ').trim()) || new RegExp(src).test(x.getAttribute('aria-label') || ''))[i];
    if (!b) return false; b.click(); return true;
  }, re.source, nth);
  assert.ok(ok, `no button ${re}\n${(await text()).slice(0, 1500)}`);
  await pause(80);
}
async function type(sel, value) {
  await page.evaluate((s, v) => { const el = document.querySelector(s); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })); }, sel, value);
  await pause(80);
}
async function pin(p) { for (const d of p) await tap(new RegExp(`^${d}$`)); await pause(300); }
const gate = async (who = 'guard', q = '') => { await open('/gate/' + q); await pin(PINS[who]); await until(/عربيات الموظفين/); };
const reload = async (path = '/gate/') => { await open(path); await pause(300); };
const events = (code) => f.db.events.filter((e) => !code || e.code === code);
const DAY = (n) => new RegExp(n);

// Records an arrived bus with its roll call: everyone present except `absent`.
async function busIn(name, absent) {
  await tap(new RegExp('^' + name)); await tap(/وصلت|العربية وصلت/); await pause(100);
  if (absent) await page.evaluate((n) => { const row = [...document.querySelectorAll('button')].find((b) => (b.getAttribute('aria-label') || '').includes(n)); let el = row; while (el && ![...el.querySelectorAll('button')].some((b) => b.innerText.trim() === 'غايب')) el = el.parentElement; [...el.querySelectorAll('button')].find((b) => b.innerText.trim() === 'غايب').click(); }, absent);
  await tap(/^تأكيد الحضور/); await pause(400);
}
const home = async () => { await tap(/^رجوع لـ|^رجوع/); if (!/عربيات الموظفين/.test(await text())) await tap(/^رجوع لـ|^رجوع/); };
const search = async (q) => { await type('input[type=search]', q); };

// ---------- login ----------
test('login: wrong PIN, manager refused, substitute recorded', async () => {
  at('2027-01-10T07:20+02:00');
  await open('/gate/'); await pin('99999'); await until(/الرقم غلط/);
  await pin(PINS.manager); await until(/مش لفرد أمن/);
  await pin(PINS.sub); await until(/بديل فرد الأمن/);
});
test('login: an expired session asks for the PIN again', async () => {
  at('2027-01-10T07:20+02:00'); await gate();
  at('2027-01-10T16:20+02:00'); await reload(); await until(/اكتب رقمك السري/);
});

// ---------- leave ----------
async function askLeave(from, days, sub) {
  await tap(/^اطلب إجازة/); await tap(/^سنوية$/); await tap(from); for (let i = 1; i < days; i++) await tap(/^\+$/); await tap(sub); await tap(/^ابعت طلب الإجازة$/); await pause(400);
}
test('leave: send, balance and history survive a refresh and the next morning', async () => {
  at('2027-01-10T09:00+02:00'); await gate();
  await until(/الرصيد السنوي: 14 يوم/);
  await askLeave(DAY('^الاثنين 25 يناير'), 3, /رجب خليفة/);
  await until(/الرصيد السنوي: 11 يوم · آخر طلب: مستنية ياسمين أشرف/);
  const [r] = events('EVT-LV-REQ');
  assert.equal(r.payload.start_date, '2027-01-25'); assert.equal(r.payload.days, 3); assert.deepEqual(r.payload.steps, ['HR', 'GM']);
  await reload(); await until(/الرصيد السنوي: 11 يوم/);
  await tap(/^اطلب إجازة/); await until(/من الاثنين 25 يناير/);
  // two days later, first login of the day: no events yet
  at('2027-01-12T06:30+02:00'); f.db.app_sessions.length = 0; await page.evaluate(() => localStorage.clear()); await gate();
  await until(/الرصيد السنوي: 11 يوم/);
  await tap(/^اطلب إجازة/); await until(/من الاثنين 25 يناير/);
  await tap(/^سنوية$/); await tap(DAY('^الثلاثاء 26 يناير')); await until(/فيه إجازة تانية في نفس الأيام/);
});
test('leave: two requests add up, an undone one gives the days back', async () => {
  at('2027-01-10T09:00+02:00'); await gate();
  await askLeave(DAY('^الاثنين 25 يناير'), 2, /رجب خليفة/);
  await askLeave(DAY('^الاثنين 1 فبراير'), 2, /رجب خليفة/);
  await until(/الرصيد السنوي: 10 أيام/);
  await tap(/^إلغاء$/); await pause(300); await until(/الرصيد السنوي: 12 يوم/);
  assert.equal(events('EVT-CANCEL').length, 1);
  await reload(); await until(/الرصيد السنوي: 12 يوم/);
});
test('leave: older requests without a date keep their real day', async () => {
  at('2027-01-10T09:00+02:00');
  f.db.events.push({ id: 5, code: 'EVT-LV-REQ', at_server: '2026-12-27T13:56:22Z', cancels_event_id: null, payload: { by: 'RH', who: 'RH', sub: 'رجب أبو خليفة', days: 2, type: 'سنوية', steps: ['HR', 'GM'], name_ar: 'رجب حامد', job_ar: 'فرد الأمن', start_day: 57 } });
  await gate(); await tap(/^اطلب إجازة/); await until(/من الاثنين 22 فبراير/);
});
test('leave: the substitute sees his own name and balance', async () => {
  at('2027-01-10T09:00+02:00'); await gate('sub'); await until(/الرصيد السنوي: 12 يوم/);
  await tap(/^اطلب إجازة/); const s = await until(/رجب خليفة · مساعد أمين المخازن/); assert.doesNotMatch(s, /أبو خليفة/);
});

// ---------- buses ----------
test('bus: arrival, roll call, refresh, departure', async () => {
  at('2027-01-10T07:10+02:00'); await gate();
  await busIn('ابشواي بنات', 'أميرة جمعة');
  assert.equal(events('EVT-BUS-ARR').length, 1); assert.equal(events('EVT-ATT-ARR').length, 14); assert.equal(events('EVT-ATT-ABS').length, 1);
  await reload(); await until(/ابشواي بنات\s+من الفيوم · 15 راكب\s+وصلت 7:10 ص · 14 من 15/);
  at('2027-01-10T19:30+02:00'); f.db.app_sessions.forEach((s) => { s.expires_at = '2027-01-11T00:00:00Z'; });
  await page.evaluate(() => { const k = 'iea_sink_session_v2', s = JSON.parse(localStorage[k]); s.expiresAt = '2027-01-11T00:00:00Z'; localStorage[k] = JSON.stringify(s); });
  await reload(); await tap(/^ابشواي بنات/); await tap(/انصراف العربية/); await tap(/^العربية مشيت/); await pause(400);
  assert.equal(events('EVT-BUS-DEP').length, 1); assert.equal(events('EVT-ATT-OUT').length, 14);
  await reload(); await until(/مشيت 7:30 م/);
});
test('bus: a late bus takes a force majeure reason with a witness', async () => {
  at('2027-01-10T07:40+02:00'); await gate(); await busIn('ابشواي بنات');
  await tap(/لعذر قهري/); await tap(/^شبورة$/); await tap(/^أميرة جمعة/); await tap(/سجّل العذر|احفظ|تسجيل العذر|ابعت/); await pause(300);
  const [e] = events('EVT-BUS-FM'); assert.equal(e.payload.reason, 'شبورة'); assert.deepEqual(e.payload.witnesses, ['أميرة جمعة']);
  await reload(); await until(/متأخرة 25 د · عذر قهري/);
});
test('bus: no departure an hour after the shift is flagged', async () => {
  at('2027-01-10T07:10+02:00'); await gate(); await busIn('ابشواي بنات');
  at('2027-01-10T20:35+02:00'); await page.evaluate(() => localStorage.clear()); await gate(); await until(/ما سجلتش انصراف · بيتحسب نص ساعة تأخير/);
});
test('bus: names that fail to save are reported, not shown as sent', async () => {
  at('2027-01-10T07:10+02:00'); await gate();
  f.ctl.fail = (c) => c.method === 'POST' && c.name === 'events' && /أميرة جمعة|شهد هاني/.test(c.body.narrative_ar);
  await busIn('ابشواي بنات'); await until(/2 من 15 ما اتحفظوش على السيرفر/);
  await home(); await tap(/^سجل الوردية/); await until(/⚠ مش اتحفظ/);
});
test('bus: undoing a roll call cancels every name', async () => {
  at('2027-01-10T07:10+02:00'); await gate(); await busIn('ابشواي بنات');
  await tap(/^إلغاء$/); await pause(500); assert.equal(events('EVT-CANCEL').length, 15);
  await reload(); await until(/علّم الغياب/);
});
test('bus: someone who came alone does not hide the roll call after a refresh', async () => {
  at('2027-01-10T07:10+02:00'); await gate();
  await search('أميرة جمعة'); await tap(/^أميرة جمعة/); await tap(/^حضور لوحده/); await tap(/^فاتته العربية/); await pause(300);
  await reload(); await tap(/^ابشواي بنات/); await tap(/وصلت/); await pause(300);
  await reload(); await until(/وصلت 7:10 ص · علّم الغياب/);
});

// ---------- worker card ----------
const card = async (n) => { await search(n); await tap(new RegExp('^' + n)); };
test('worker: early exit with and without a visa stays out after a refresh', async () => {
  at('2027-01-10T07:10+02:00'); await gate(); await busIn('ابشواي بنات'); at('2027-01-10T11:00+02:00'); await reload();
  await card('أميرة جمعة'); await until(/لسه بدري/); await tap(/^معاه تأشيرة/); await pause(300);
  await reload(); await card('شهد هاني'); await tap(/^من غير تأشيرة/); await pause(300);
  assert.equal(events('EVT-ATT-OUT-VISA').length, 1); assert.equal(events('EVT-ATT-OUT-NOVISA').length, 1);
  await reload(); await search('أميرة جمعة'); await until(/انصرف 11:00 ص/); await search('شهد هاني'); await until(/انصرف 11:00 ص/);
  await tap(/^مين جوه/); await until(/الإجمالي: 13 شخص/);
});
test('worker: permission out and back, yard out and back, each kept after a refresh', async () => {
  at('2027-01-10T07:10+02:00'); await gate(); await busIn('ابشواي بنات'); at('2027-01-10T11:00+02:00'); await reload();
  await card('أميرة جمعة'); await tap(/^خروج مؤقت بإذن/); await until(/ظرف شخصي/); await tap(/^مشوار شغل/); await pause(300);
  await reload(); await until(/برة بإذن ولسه ما رجعوش \(1\)/); await tap(/^رجع من الإذن$/); await pause(300);
  await reload(); assert.doesNotMatch(await text(), /محتاج تسجيل/);
  await card('أميرة جمعة'); await tap(/^نقل للساحة الخارجية/); await pause(300);
  await reload(); await until(/في الساحة الخارجية \(1\)/); await tap(/^رجع جوه$/); await pause(300);
  await reload(); assert.doesNotMatch(await text(), /محتاج تسجيل/);
  assert.deepEqual(events().slice(-4).map((e) => e.code), ['EVT-ATT-BRK', 'EVT-ATT-BRK-END', 'EVT-ATT-YARD-OUT', 'EVT-ATT-YARD-IN']);
});
test('worker: a visa-exempt manager gets the other two buttons', async () => {
  at('2027-01-10T08:00+02:00'); await gate();
  const name = f.db.people.find((p) => p.code === f.db.visa_exemptions[0].person_code).name_ar.replace(/^(م|أ)\. /, '');
  await search(name); await tap(new RegExp(name)); await tap(/^حضور/); await pause(300); await tap(new RegExp(name + '.*جوه من'));  // saving went back to the results
  const s = await until(/انصراف بإذن من رئيسه/); assert.match(s, /انصراف من غير إذن/); assert.doesNotMatch(s, /معاه تأشيرة\n/);
});
test('worker: back from a search result goes to the same results', async () => {
  at('2027-01-10T08:00+02:00'); await gate(); await card('شهد هاني'); await tap(/^رجوع لـ نتيجة البحث$/); await until(/عربيات الموظفين/);
  assert.equal(await page.evaluate(() => document.querySelector('input[type=search]').value), 'شهد هاني');
});

// ---------- login ended on the server (the 29 December data loss) ----------
test('session ended on the server: the first refused save asks for the PIN and names what was lost', async () => {
  at('2027-01-10T07:10+02:00'); await gate(); await busIn('ابشواي بنات'); const saved = events().length;
  await home(); f.db.app_sessions.length = 0;
  await tap(/^الروبي/); await tap(/وصلت|العربية وصلت/);
  const s = await until(/اكتب رقمك السري/); assert.match(s, /آخر تسجيل ماتحفظش، سجّله تاني: .*الروبي/); assert.equal(events().length, saved);
  await pin(PINS.guard); await until(/ماتحفظش، سجّله تاني: .*الروبي/); await until(/وصل 1 من 7/);  // only the saved bus is shown
  await tap(/^سجل الوردية/); await until(/⚠ مش اتحفظ/); await home();
  await tap(/^الروبي/); await tap(/وصلت|العربية وصلت/); await pause(300); assert.equal(events('EVT-BUS-ARR').length, 2);
  await reload(); await until(/وصل 2 من 7/);
});
test('session ended on the server: noticed without saving anything, on refresh and when the phone wakes', async () => {
  at('2027-01-10T07:10+02:00'); await gate(); f.db.app_sessions.length = 0;
  await reload(); await until(/اكتب رقمك السري/); await pin(PINS.guard); await until(/عربيات الموظفين/);
  f.db.app_sessions.length = 0; await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await until(/اكتب رقمك السري/);
});
test('a roll call after the session ended: nothing stays on screen as saved', async () => {
  at('2027-01-10T07:10+02:00'); await gate(); await tap(/^ابشواي بنات/); await tap(/وصلت|العربية وصلت/); await pause(300);
  f.db.app_sessions.length = 0; await tap(/^تأكيد الحضور/); await until(/اكتب رقمك السري/); await pin(PINS.guard); await until(/عربيات الموظفين/);
  assert.equal((await panel())['موظف وعامل'], 0); assert.equal(events('EVT-ATT-ARR').length, 0);
});
test('one refused save with a live login: removed from the screen, still signed in', async () => {
  at('2027-01-10T07:10+02:00'); await gate(); f.ctl.fail = (c) => c.name === 'events' && c.method === 'POST';
  await tap(/^الروبي/); await tap(/وصلت|العربية وصلت/); await until(/ماتحفظش، سجّله تاني/); f.ctl.fail = null;
  await tap(/^رجوع للرئيسية/); await until(/وصل 0 من 7/);
});
test('server unreachable while checking the login: the guard is not thrown out', async () => {
  at('2027-01-10T07:10+02:00'); await gate(); f.ctl.fail = (c) => c.name === 'rpc/app_current_role';
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await pause(400); assert.match(await text(), /عربيات الموظفين/);
});

// ---------- headcount panel and loading ----------
const panel = () => page.evaluate(() => { const L = [...document.querySelectorAll('button')].find((b) => /جوه المصنع دلوقتي/.test(b.innerText)).innerText.split('\n').map((x) => x.trim()).filter(Boolean), o = {}; L.forEach((x, i) => { if (/^\d+$/.test(x)) o[L[i + 1]] = +x; }); return o; });
test('panel: agency workers count under their own job, and it all adds up', async () => {
  at('2027-01-10T07:10+02:00'); await gate();
  const guard = f.db.people.find((p) => p.role_code === 'SEC-5-GRD'), rides = new Set(f.db.bus_riders.map((r) => r.person_id));
  const ev = (code, payload) => f.db.events.push({ id: 1e6 + f.db.events.length, code, at_server: new Date(f.now()).toISOString(), cancels_event_id: null, by_person_id: guard.id, payload, narrative_ar: 'x' });
  for (const p of f.db.people) if (rides.has(p.id)) ev('EVT-ATT-ARR', { person_id: p.id, person_name_ar: p.name_ar, arr_min: 430, via: 'bus' });
  await reload(); const own = await panel();
  const jobs = ['إنتاج', 'إنتاج', 'نظافة', 'مخازن', 'فني صيانة', 'عجان', 'فرد أمن', 'مشرف تغليف', 'مهندس جودة', 'تحميل', 'نظافة'];
  jobs.forEach((role, i) => ev('EVT-AG-ARR', { name_ar: 'براء ' + i, role, arr_min: 430 }));
  ev('EVT-AG-BRK', { name_ar: 'براء 10', role: 'نظافة', out_min: 430, reason: 'x' });  // out with permission: not inside
  await reload(); const n = await panel(), { 'موظف وعامل': total, 'زائر': _v, 'عربية نقل': _t, ...parts } = n;
  assert.equal(Object.values(parts).reduce((a, b) => a + b, 0), total, JSON.stringify(n));
  assert.equal(own['أمن'], f.db.people.filter((p) => rides.has(p.id) && p.kind === 'guard').length); assert.ok(own['أمن'] > 0); assert.equal(own['نظافة'], 1);
  assert.equal(n['مكتب البراء'], undefined);
  const added = Object.fromEntries(Object.keys(n).map((k) => [k, n[k] - (own[k] || 0)]).filter((x) => x[1]));
  assert.deepEqual(added, { 'موظف وعامل': 10, 'إنتاج': 2, 'نظافة': 1, 'مخازن': 1, 'صيانة': 1, 'مشغلين': 1, 'أمن': 1, 'مشرفين': 1, 'مهندسين': 1, 'تحميل': 1 });
});
test('loading: home waits for today, and a failed load offers a retry', async () => {
  at('2027-01-10T07:10+02:00'); await gate(); await busIn('ابشواي بنات');
  f.ctl.delay = (c) => (c.name === 'v_events_today' ? 1200 : 0); await reload();
  assert.match(await text(), /جاري تحميل حركات النهارده/); assert.doesNotMatch(await text(), /عربيات الموظفين/); await until(/وصلت 7:10 ص · 15 من 15/);
  f.ctl.delay = null; f.ctl.fail = (c) => c.name === 'v_events_today'; await reload(); await until(/فشل تحميل بيانات اليوم/);
  f.ctl.fail = null; await tap(/^حاول تاني$/); await until(/وصلت 7:10 ص · 15 من 15/);
});

// ---------- agency, visitors, vehicles ----------
test('agency: arrive, break, back, leave, everyone out, refresh', async () => {
  at('2027-01-10T07:20+02:00'); await gate(); await tap(/^مكتب البراء/);
  const names = f.db.agency_workers.slice(0, 3).map((a) => a.name_ar);
  for (const n of names) { await tap(new RegExp('^\\+ ' + n)); await pause(150); }
  assert.equal(events('EVT-AG-ARR').length, 3);
  await reload(); await until(/جه 3 من/);
  await search(names[0]); await until(/مكتب البراء · .* جوه/); await tap(new RegExp('^' + names[0])); await tap(/^خروج مؤقت بإذن/); await tap(/^علاج/); await pause(300);
  await reload(); const s = await until(/برة بإذن ولسه ما رجعوش \(1\)/); assert.match(s, new RegExp(names[0]));
  await tap(/^مين جوه/); await until(/الإجمالي: 2 شخص/); await home(); await tap(/^رجع من الإذن$/); await pause(300);
  assert.equal(events('EVT-AG-BRK').length, 1); assert.equal(events('EVT-AG-BRK-END').length, 1);
  await tap(/^مكتب البراء/); await tap(/^انصرف$/); await pause(300); assert.equal(events("EVT-AG-OUT").length, 1);
  await tap(/^انصراف كل عمالة المكتب/); await pause(400); assert.equal(events('EVT-AG-OUT').length, 3); assert.equal(events('EVT-AG-OUT-ALL').length, 1);
  await reload(); await tap(/^مين جوه/); await until(/الإجمالي: 0 شخص/);
});
const agent = async (name, role) => { await type('#agname', name); if (role) await tap(new RegExp('^' + role + '$')); await tap(/بطاقته/); await tap(/^سجّل حضوره/); await pause(300); };
test('card: a saved change goes one level up, not to the home page', async () => {
  const on = (sel) => page.evaluate((x) => document.querySelector(x)?.value ?? null, sel);
  at('2027-01-10T07:20+02:00'); await gate(); await busIn('الروبي');
  const openCard = async () => { await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /^أحمد أيمن عويس/.test((x.innerText || x.getAttribute('aria-label') || '').trim())); if (!b) throw Error('no card button'); b.click(); }); await pause(150); };
  if (!/انصراف العربية|جوه|الروبي/.test(await text()) || /عربيات الموظفين/.test(await text())) await tap(/^الروبي/);
  await openCard(); await tap(/^نقل للساحة/); await pause(200);
  let s = await text(); assert.match(s, /عربية الروبي|الروبي/); assert.doesNotMatch(s, /عربيات الموظفين/, 'went to the home page');
  await openCard(); await tap(/^رجوع لصفحة العربية$/); assert.doesNotMatch(await text(), /عربيات الموظفين/);
  // from search: back to the same results, for staff and for agency workers
  await goHome(); await search('تامر'); await tap(/^تامر/); await tap(/^حضور/); await pause(300);
  assert.equal(await on('input[type=search]'), 'تامر'); assert.match(await text(), /مكتب البراء · إنتاج · جوه/);
  // a card opened from a bus still goes back to the bus after an earlier search
  await search(''); await tap(/^الروبي/); await openCard(); await tap(/^رجوع لصفحة العربية$/); assert.doesNotMatch(await text(), /عربيات الموظفين/);
});
test('agency: the target is saved, survives a refresh and carries over to the next day', async () => {
  f.db.agency_requirements.push({ date: '2027-01-08', role: 'إنتاج', required_count: 8 }, { date: '2027-01-08', role: 'نظافة', required_count: 3 });
  at('2027-01-10T07:20+02:00'); await gate(); await until(/جه 0 من 11 مطلوبين/); await tap(/^مكتب البراء/);
  await tap(/^أكتر$/, 0); await tap(/^أكتر$/, 0); await tap(/^أقل$/, 1); await until(/جه 0 من 12 مطلوبين/); await pause(1000);
  const rows = f.db.agency_requirements.filter((r) => r.date === '2027-01-10');
  assert.deepEqual(rows.map((r) => [r.role, r.required_count]).sort(), [['إنتاج', 10], ['نظافة', 2]]); assert.ok(rows[0].set_by);
  at('2027-01-11T07:20+02:00'); await reload(); await pin(PINS.guard); await until(/جه 0 من 12 مطلوبين/);  // yesterday's login has expired
});
test('agency: a target that does not save goes back and says so', async () => {
  at('2027-01-10T07:20+02:00'); await gate(); await tap(/^مكتب البراء/); f.ctl.fail = (c) => c.name === 'agency_requirements' && c.method === 'POST';
  await tap(/^أكتر$/, 0); await pause(1100); await until(/المطلوب من المكتب ما اتحفظش/); await until(/جه 0 من 0 مطلوبين/);
});
test('agency: one person spelt two ways is not counted twice', async () => {
  at('2027-01-10T07:20+02:00'); await gate(); await tap(/^مكتب البراء/);
  await agent('احمد عبدالمنعم'); await agent('أحمد  عبدالمنعم'); await until(/متسجل النهارده خلاص/); assert.equal(events('EVT-AG-ARR').length, 1);
});
test('agency: the chosen kind of work is what gets saved for a known worker', async () => {
  at('2027-01-10T07:20+02:00'); await gate(); await tap(/^مكتب البراء/);
  await type('#agname', 'تامر ابراهيم موسي'); await tap(/^نظافة$/); await tap(/^سجّل حضوره/); await pause(300);
  const p = events('EVT-AG-ARR')[0].payload; assert.deepEqual([p.name_ar, p.role, p.first_time], ['تامر إبراهيم موسى', 'نظافة', false]);
});
test('agency: a worker who left can come back the same day', async () => {
  at('2027-01-10T07:20+02:00'); await gate(); await tap(/^مكتب البراء/); await tap(/^\+ تامر/); await tap(/^انصرف$/); await pause(200);
  await goHome(); await search('تامر'); await tap(/^تامر/); await tap(/^دخل تاني/); await pause(300);
  await reload(); await tap(/^مين جوه/); await until(/الإجمالي: 1 شخص/); await home(); await tap(/^مكتب البراء/); await until(/جه 1 من/);
});
test('agency: undoing "everyone out" after a refresh brings everyone back', async () => {
  at('2027-01-10T07:20+02:00'); await gate(); await tap(/^مكتب البراء/); await tap(/^\+ تامر/); await tap(/^\+ محمد سعد/);
  await tap(/^انصراف كل عمالة المكتب/); await pause(400); await reload(); await tap(/سجل الوردية|^سجل/);
  const i = await page.evaluate(() => { const row = [...document.querySelectorAll('button')].filter((b) => /إلغاء|الغي/.test(b.innerText)); return row.findIndex((b) => { let e = b; for (let n = 0; n < 5 && e; n++, e = e.parentElement) if (/انصراف الكل/.test(e.innerText) && !/انصراف مع الكل/.test(e.innerText)) return true; return false; }); });
  await tap(/إلغاء|الغي/, i); await pause(600); await goHome(); await tap(/^مين جوه/); await until(/الإجمالي: 2 شخص/);
});
test('agency: a failed exit inside "everyone out" still shows that person as inside', async () => {
  at('2027-01-10T07:20+02:00'); await gate(); await tap(/^مكتب البراء/); await tap(/^\+ تامر/); await tap(/^\+ محمد سعد/);
  f.ctl.fail = (c) => c.name === 'events' && c.body?.code === 'EVT-AG-OUT' && /تامر/.test(c.body.payload.name_ar);
  await tap(/^انصراف كل عمالة المكتب/); await until(/ما اتحفظوش/); f.ctl.fail = null; await reload(); await tap(/^مين جوه/); await until(/الإجمالي: 1 شخص/);
});
test('agency: undoing a first-time worker takes the name off the list', async () => {
  at('2027-01-10T07:20+02:00'); await gate(); await tap(/^مكتب البراء/); await agent('اسم غلط'); await goHome();
  await tap(/سجل الوردية|^سجل/); await tap(/إلغاء|الغي/); await pause(400); await reload(); await tap(/^مكتب البراء/); assert.doesNotMatch(await text(), /اسم غلط/);
});
test('agency: attendance and admin show the real numbers', async () => {
  f.db.agency_requirements.push({ date: '2027-01-10', role: 'إنتاج', required_count: 5 });
  for (const v of ['v_buses_today', 'v_areas_today', 'v_absent_today', 'v_late_today', 'v_monthly_attendance', 'v_on_break_now', 'v_month_kpis', 'v_inside_now']) f.db[v] = [];
  at('2027-01-10T08:00+02:00'); await gate(); await tap(/^مكتب البراء/); await tap(/^\+ تامر/); await agent('وش جديد', 'نظافة'); await tap(/^انصرف$/); await pause(300);
  f.db.v_gate_timeline = [...f.db.events].reverse().map((e) => ({ ...e, ui_category: 'worker' }));
  await open('/admin/'); await pin(PINS.manager); const a = await until(/مكتب البراء · جوه \(1\)/); assert.match(a, /وش جديد/);
  await open('/attendance/'); await pause(400); const s = await until(/إنتاج 1 من 5/);
  assert.match(s, /نظافة 1 من 0/); assert.match(s, /1 أول مرة/); assert.match(s, /2 متأخرين · 1 س 0 د/); assert.doesNotMatch(s, /6 وشوش/);
  await tap(/^البوابة$/); const g = await text(); assert.match(g, /البراء/); assert.doesNotMatch(g, /حضور متأخر/);
});
async function visitor(name) {
  await tap(/^زائر/); await type('input', name);
  await page.evaluate(() => { const i = document.querySelectorAll('input')[1]; Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(i, 'شركة تجربة'); i.dispatchEvent(new Event('input', { bubbles: true })); });
  await tap(/^عميل$/); await tap(/^المدير العام$/); await tap(/صوّر بطاقة/); await tap(/^سجّل دخول الزائر/); await pause(300);
}
test('visitor: grouped box, search, exit, and the result is on screen after saving', async () => {
  at('2027-01-10T10:00+02:00'); await gate(); assert.doesNotMatch(await text(), /زيارة متوقعة|مندوب مورد السكر/);
  await visitor('زائر اختبار'); assert.ok(await page.evaluate(() => { const e = [...document.querySelectorAll('[role=status]')].find((x) => /زائر دخل/.test(x.innerText)); const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }), 'saved message is off screen');
  await reload(); await until(/زوار جوه المصنع \(1\)/); await search('زائر اختبار'); await until(/زائر · عميل · جوه من/); await search('');
  await tap(/^خرج$/); await pause(300); await reload(); assert.doesNotMatch(await text(), /زوار جوه المصنع/); await search('زائر اختبار'); await until(/مفيش حد بالاسم ده/);
});
test('vehicle: known truck in, refresh, out needs its load', async () => {
  at('2027-01-10T10:00+02:00'); await gate(); await tap(/^عربية نقل/);
  await tap(/^مطاحن مصر الوسطى/); await tap(/ن ص ر 4821/); await tap(/^سجّل دخول|^سجل دخول/); await pause(300);
  assert.equal(events('EVT-VEH-IN')[0].payload.plate, 'ن ص ر 4821');
  await reload(); await until(/عربية نقل أو تريلا\s+جوه: 1/); await tap(/^عربية نقل/); await tap(/^جوه دلوقتي/); await tap(/^خروج$/, 1); await pause(100);
  await tap(/^فاضية$/); await tap(/تأكيد|سجّل خروج|خرجت/); await pause(300);
  assert.equal(events('EVT-VEH-OUT')[0].payload.load, 'فاضية'); await reload(); await until(/عربية نقل أو تريلا\s+جوه: 0/);
});

const truckIn = async ({ co = 'المصنع', kind = 'عربية الشركة', plate = 'س 1', gateName } = {}) => {
  await tap(/^عربية نقل/); await type('#vhco', co); await tap(new RegExp('^' + kind + '$')); await type('#vplate', plate);
  if (gateName) await tap(new RegExp('^' + gateName + '$'));
  await type('#vdrv', 'علي'); await tap(/اتأكد من رقم اللوحة/); await tap(/^سجّل دخول العربية/); await pause(300);
};
const goHome = async () => { await tap(/^الرئيسية$/); await pause(100); };

test('vehicle: a truck that stays overnight can still be checked out', async () => {
  at('2027-01-10T22:00+02:00'); await gate(); await truckIn();
  at('2027-01-11T05:00+02:00'); await reload(); await until(/عربية نقل أو تريلا\s+جوه: 1/);
  await tap(/^عربية نقل/); await tap(/^جوه دلوقتي/); await until(/جوه من 7 س/); await tap(/^خروج$/, 1); await pause(300);
  assert.equal(events('EVT-VEH-OUT')[0].payload.duration_min, 420);
  await reload(); await until(/عربية نقل أو تريلا\s+جوه: 0/);
});
test('vehicle: the same plate cannot be entered twice, whatever the spaces', async () => {
  at('2027-01-10T10:00+02:00'); await gate(); await truckIn({ plate: 'س ص 12' }); await goHome(); await truckIn({ plate: 'سص12' });
  await until(/متسجلة جوه من/); assert.equal(events('EVT-VEH-IN').length, 1);
});
test('vehicle: renaming a type in admin keeps the permit check', async () => {
  f.db.vehicle_kinds.find((k) => k.code === 'FG_OUT').name_ar = 'تحميل بضاعة';
  at('2027-01-10T10:00+02:00'); await gate(); await truckIn({ kind: 'تحميل بضاعة' });
  await tap(/^جوه دلوقتي/); await tap(/^خروج$/, 1); await tap(/^تأكيد الخروج$/); await until(/اكتب رقم إذن الخروج/);
  assert.equal(events('EVT-VEH-OUT').length, 0);
});
test('vehicle: a gate removed or added in admin keeps its name on the truck', async () => {
  f.db.gates.push({ code: 'GATE-T3', name_ar: 'بوابة العربيات 3', sort_order: 3, deleted_at: null });
  at('2027-01-10T10:00+02:00'); await gate(); await truckIn({ gateName: 'بوابة العربيات 3' });
  f.db.gates.find((g) => g.code === 'GATE-T3').deleted_at = 'x';
  await reload(); await tap(/^عربية نقل/); await tap(/^جوه دلوقتي/); await until(/بوابة العربيات 3/);
});
test('vehicle: another phone\'s truck appears, and an entry can still be undone after that', async () => {
  at('2027-01-10T10:00+02:00'); await gate(); await truckIn();
  f.db.events.push({ id: 9001, code: 'EVT-VEH-IN', at_server: new Date(f.now()).toISOString(), cancels_event_id: null, payload: { plate: 'ب 2', kind: 'أخرى', company: 'x', driver: 'y', gate_name_ar: 'بوابة العربيات 1' }, narrative_ar: 'x' });
  await pause(15500); await goHome(); await until(/عربية نقل أو تريلا\s+جوه: 2/);
  await tap(/سجل الوردية|^سجل/); await tap(/إلغاء|الغي/); await pause(300);
  assert.equal(events('EVT-CANCEL').length, 1); await goHome(); await until(/عربية نقل أو تريلا\s+جوه: 1/);
});
test('vehicle: a failed truck-book save is reported', async () => {
  at('2027-01-10T10:00+02:00'); await gate(); f.ctl.fail = (c) => c.name === 'vehicle_book' && c.method === 'POST';
  await truckIn(); await until(/ما اتحفظتش للمرة الجاية/); assert.equal(events('EVT-VEH-IN').length, 1);
});
test('admin: the status tab lists the trucks inside', async () => {
  at('2027-01-10T10:00+02:00');
  f.db.events.push({ id: 9001, code: 'EVT-VEH-IN', at_server: '2027-01-09T20:00:00Z', cancels_event_id: null, payload: { plate: 'ب 2', kind: 'أخرى', company: 'شركة', driver: 'سمير', gate_name_ar: 'بوابة العربيات 1' }, narrative_ar: 'x' });
  await admin(); await until(/عربيات نقل جوه \(1\)/); await until(/ب 2/); await until(/22:00 يوم 9 يناير 2027/);
});

// ---------- log and undo ----------
test('log: kept after a refresh, undo works from it, newest first, and stops after 3 minutes', async () => {
  at('2027-01-10T10:00+02:00'); await gate(); await visitor('زائر أول'); await home(); await visitor('زائر تاني');
  await reload(); await until(/سجل الوردية \(2\)/); await tap(/^سجل الوردية/); await until(/زائر أول[\s\S]*تقدر تلغيها/);
  await tap(/^إلغاء$/, 1); await until(/الغي الأحدث الأول/); assert.equal(events('EVT-CANCEL').length, 0);
  await tap(/^إلغاء$/, 0); await until(/اتلغت: زائر دخل · زائر تاني/); assert.equal(events('EVT-CANCEL').length, 1);
  await reload(); await until(/زوار جوه المصنع \(1\)/);
  at('2027-01-10T10:04+02:00'); await reload(); await tap(/^سجل الوردية/); await pause(100);
  assert.equal(await page.evaluate(() => [...document.querySelectorAll('button')].filter((b) => b.innerText.trim() === 'إلغاء').length), 0);
});
test('undo: an entry still being sent is cancelled once it lands', async () => {
  at('2027-01-10T10:00+02:00'); await gate(); f.ctl.delay = (c) => (c.name === 'events' && c.body?.code === 'EVT-VIS-IN' ? 700 : 0);
  await visitor('زائر سريع'); await tap(/^إلغاء$/); await pause(1100);
  assert.equal(events('EVT-CANCEL')[0]?.cancels_event_id, events('EVT-VIS-IN')[0].id);
});

// ---------- simulation ----------
test('simulation: opens at the given time, moves on, and writes nothing', async () => {
  await gate('guard', '?sim=07:30'); await until(/7:30 ص/); await tap(/قدّم الساعة/); await until(/7:40 ص/);
  await until(/مندوب مورد السكر/); await visitor('زائر وهمي'); await home(); await tap(/^سجل الوردية/); await until(/تجربة · مش محفوظ/);
  assert.equal(events().length, 0); assert.equal(f.db.visitor_book.some((v) => v.name_ar === 'زائر وهمي'), false);
});

// ---------- admin ----------
const admin = async () => { await open('/admin/'); await pin(PINS.manager); await until(/الوضع الآن/); };
const box = 'main input';
test('admin: people search ignores hamza and reads Arabic digits; rows show the job', async () => {
  at('2027-01-10T10:00+02:00'); await admin(); await tap(/^الناس$/); await until(/ابحث|عمال/); await until(/أحمد/);
  await type(box, 'احمد ايمن'); let s = await until(/أحمد أيمن عويس/); assert.match(s, /تقفيل كراتين · الروبي/);
  const code = f.db.people.find((p) => p.name_ar === 'أحمد أيمن عويس').code.replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[d]);
  await type(box, code.replace(/^\D+/, '')); await until(/أحمد أيمن عويس/); await type(box, 'zzz'); await until(/مفيش حد مطابق/);
  assert.doesNotMatch(s, /العربيات ·|إعدادات ·|إعفاءات ·/);
});
test('admin: a slow answer for another day never fills the list', async () => {
  at('2027-01-10T10:00+02:00');
  f.db.events.push({ id: 900001, code: 'EVT-VIS-IN', at_server: '2027-01-10T07:00:00Z', cancels_event_id: null, payload: {}, narrative_ar: 'حركة النهارده' });
  await admin(); await tap(/^الحركات$/); await until(/حركة النهارده/);
  await tap(/يوم بعد/); assert.doesNotMatch(await text(), /حركة النهارده/); await until(/مفيش حركات في اليوم ده/);
  f.ctl.delay = (c) => (c.q.get('at_server')?.startsWith('gte.2027-01-09T22') ? 600 : 0);
  await tap(/يوم قبل/); await tap(/يوم بعد/); await pause(900); assert.doesNotMatch(await text(), /حركة النهارده/);
});
test('admin: summer events show Cairo summer time', async () => {
  at('2027-07-10T09:00+03:00');
  f.db.events.push({ id: 900002, code: 'EVT-VIS-IN', at_server: '2027-07-10T04:30:00Z', cancels_event_id: null, payload: {}, narrative_ar: 'حركة الصيف' }, { id: 900003, code: 'EVT-VIS-IN', at_server: '2027-07-10T21:30:00Z', cancels_event_id: null, payload: {}, narrative_ar: 'بعد نص الليل' });
  await admin(); await tap(/^الحركات$/); const s = await until(/حركة الصيف/); assert.match(s, /07:30/); assert.doesNotMatch(s, /بعد نص الليل/);
});
test('admin: an exemption needs two taps', async () => {
  at('2027-01-10T10:00+02:00'); await admin(); await tap(/^إعفاءات$/); await until(/3 معفي/); await type(box, 'شهد هاني');
  await tap(/^شهد هاني/); await until(/دوس تاني للإعفاء/); assert.equal(f.db.visa_exemptions.length, 3);
  await tap(/^شهد هاني/); await pause(300); assert.equal(f.db.visa_exemptions.length, 4); await until(/4 معفي/);
});
test('admin: add with a bus, stop after midnight, delete with a visible question; the gate follows', async () => {
  at('2027-01-10T00:30+02:00'); await admin(); await tap(/^الناس$/); await tap(/ضيف شخص/);
  const inputs = '[role=dialog] input, input'; const set = async (label, v) => page.evaluate((l, val) => { const lab = [...document.querySelectorAll('label')].find((x) => x.innerText.trim().startsWith(l)); const el = lab.querySelector('input,select'); Object.getOwnPropertyDescriptor(el.constructor.prototype, 'value').set.call(el, val); el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true })); }, label, v);
  await set('الكود', 'TEST-9'); await set('الاسم', 'عامل اختبار'); await set('العربية', f.db.buses.find((b) => b.name_ar === 'الروبي').id); await tap(/^حفظ$/); await pause(400);
  const p = f.db.people.find((x) => x.code === 'TEST-9'); assert.ok(p); assert.equal(f.db.bus_riders.find((r) => r.person_id === p.id).since, '2027-01-10');
  await type(box, 'TEST-9'); await tap(/^عامل اختبار/); await tap(/^وقّف الحضور$/); await pause(400); assert.equal(p.stopped_at, '2027-01-10');
  await tap(/^عامل اختبار/); await tap(/^امسح الشخص$/); await pause(150);
  assert.ok(await page.evaluate(() => { const r = document.querySelector('[data-delete-confirm]').getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight - 60; }), 'question is off screen');
  await tap(/^امسح$/); await pause(400); assert.ok(p.deleted_at); assert.equal(f.db.bus_riders.find((r) => r.person_id === p.id).until, '2027-01-10');
});
test('admin: bus and setting edits are saved', async () => {
  at('2027-01-10T10:00+02:00'); await admin(); await tap(/^العربيات$/); await tap(/^الروبي/);
  const set = async (label, v) => page.evaluate((l, val) => { const lab = [...document.querySelectorAll('label')].find((x) => x.innerText.trim().startsWith(l)); const el = lab.querySelector('input'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, val); el.dispatchEvent(new Event('input', { bubbles: true })); }, label, v);
  await set('اسم السواق', 'سواق تجربة'); await tap(/^حفظ$/); await pause(400); assert.equal(f.db.buses.find((b) => b.name_ar === 'الروبي').driver_name, 'سواق تجربة');
  await tap(/^إعدادات$/); await tap(/^break_total_min/); await set('القيمة', '٤٥'); await tap(/^حفظ$/); await pause(400); assert.equal(f.db.app_settings.find((x) => x.key === 'break_total_min').value, '45');
});
// Older browsers (Chrome 130 and before, for one) drop unknown tags inside <select>, so a
// loop there leaves one blank option. Current Chrome hides the bug, hence a check on the source.
test('no <sc-for> or <sc-if> inside a <select>', () => {
  const apps = new URL('../apps/', import.meta.url).pathname;
  for (const file of readdirSync(apps, { recursive: true }).filter((f) => f.endsWith('.html'))) {
    for (const [select] of readFileSync(apps + file, 'utf8').matchAll(/<select\b[\s\S]*?<\/select>/g)) assert.doesNotMatch(select, /<sc-/, `${file}: use <option sc-each>`);
  }
});
test('admin: the person drawer lists every option and shows the saved one', async () => {
  at('2027-01-10T10:00+02:00'); await admin(); await tap(/^الناس$/); await until(/أحمد أيمن عويس/); await tap(/أحمد أيمن عويس/); await until(/تعديل/);
  const got = await page.evaluate(() => [...document.querySelectorAll('select')].map((s) => [s.options.length, s.selectedOptions[0]?.text]));
  assert.deepEqual(got, [[9, 'عامل (employee)'], [27, 'PRD-6-PK · عامل تعبئة'], [3, 'ويفر'], [10, 'الروبي (BUS-RUBI)']]);
});

test('admin: a cleaner can be filtered and chosen', async () => {
  at('2027-01-10T10:00+02:00'); await admin(); await tap(/^الناس$/); await until(/أحمد/); await tap(/^نظافة$/); await until(/أحمد حسين عبد العال/); assert.doesNotMatch(await text(), /أحمد أيمن عويس/);
  await tap(/^أحمد حسين عبد العال/); assert.ok(await page.evaluate(() => [...document.querySelectorAll('option')].some((o) => o.value === 'cleaner')));
});
test('no page ever threw', async () => { for (const p of ['/gate/', '/gate/?sim=1', '/admin/']) { await open(p); await pause(300); } });
