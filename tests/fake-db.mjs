// A small in-memory stand-in for Supabase, filled from supabase/seed-data, so the
// gate and admin apps can be tested end to end without touching the live database.
// It serves the apps too, and points them at itself through /shared/env.js.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const seed = (n) => JSON.parse(readFileSync(join(ROOT, 'supabase/seed-data', n + '.json'), 'utf8'));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.woff2': 'font/woff2' };
export const PINS = { guard: '11111', sub: '22222', manager: '33333' };
const cairoDay = (ms) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' }).format(new Date(ms));

export async function startFakeDb() {
  let n = 0;
  const uid = () => 'id-' + (++n);
  const ref = (name) => seed(name).map((r, i) => ({ sort_order: i + 1, deleted_at: null, ...r }));
  const buses = seed('buses').map((b) => ({ id: uid(), deleted_at: null, due_offset_min: -15, grace_min: 5, ...b }));
  const busId = (code) => buses.find((b) => b.code === code)?.id ?? null;
  const riders = seed('bus_riders');
  const people = seed('people').map(({ pin_plain, bus_code, ...p }) => ({
    id: uid(), deleted_at: null, stopped_at: null, is_pending_hr: false, phone: null, pin_hash: null,
    ...p, bus_id: busId(bus_code ?? riders.find((r) => r.person_code === p.code)?.bus_code),
  }));
  const db = {
    buses, people, events: [], app_sessions: [],
    bus_riders: riders.map((r) => ({ bus_id: busId(r.bus_code), person_id: people.find((p) => p.code === r.person_code)?.id, since: '2026-12-01', until: null })),
    roles: ref('roles'), event_codes: ref('event_codes'), agency_roles: ref('agency_roles'), agency_workers: ref('agency_workers'),
    visitor_book: ref('visitor_book'), vehicle_book: ref('vehicle_book'), visit_orgs: ref('visit_orgs'), vehicle_kinds: ref('vehicle_kinds'),
    material_kinds: ref('material_kinds'), gates: ref('gates'), enum_options: ref('enum_options'),
    agency_requirements: [], app_settings: seed('app_settings'), visa_exemptions: seed('visa_exemptions'),
  };
  // Test controls: clock moves the server's time, fail(req) can refuse a request, delay(req) can slow it.
  const ctl = { clock: 0, fail: null, delay: null, log: [] };
  const now = () => Date.now() + ctl.clock;
  const isCancelled = (e) => db.events.some((c) => c.cancels_event_id === e.id);
  const today = () => db.events.filter((e) => cairoDay(Date.parse(e.at_server)) === cairoDay(now()));
  const agencyNow = () => {
    const evs = today().filter((e) => ['EVT-AG-ARR', 'EVT-AG-OUT', 'EVT-AG-BRK', 'EVT-AG-BRK-END'].includes(e.code) && !isCancelled(e));
    return [...new Set(evs.filter((e) => e.code === 'EVT-AG-ARR').map((e) => e.payload.name_ar))].map((name_ar) => {
      const own = evs.filter((e) => e.payload.name_ar === name_ar), first = own.find((e) => e.code === 'EVT-AG-ARR'), last = own.at(-1);
      return { name_ar, role: first.payload.role, status: { 'EVT-AG-OUT': 'out', 'EVT-AG-BRK': 'tout' }[last.code] ?? 'in', since: last.at_server, reason: last.payload.reason ?? null, late_min: first.payload.late_min ?? 0, first_time: !!first.payload.first_time };
    });
  };
  const views = {
    v_agency_now: agencyNow,
    v_agency_today: () => {
      const now_ = agencyNow(), day = cairoDay(now());
      return [...new Set([...db.agency_roles.filter((r) => !r.deleted_at).map((r) => r.name_ar), ...now_.map((a) => a.role)])].map((role) => {
        const mine = now_.filter((a) => a.role === role), t = db.agency_requirements.filter((r) => r.role === role && r.date <= day).sort((a, b) => (a.date < b.date ? 1 : -1))[0];
        return { date: day, role, required_count: t?.required_count ?? 0, arrived_count: mine.length, missing_count: (t?.required_count ?? 0) - mine.length, first_time_count: mine.filter((a) => a.first_time).length, late_count: mine.filter((a) => a.late_min > 0).length, late_minutes_total: mine.reduce((n, a) => n + a.late_min, 0) };
      });
    },
    v_vehicles_inside: () => {
      const last = {};
      db.events.filter((e) => ['EVT-VEH-IN', 'EVT-VEH-OUT'].includes(e.code) && !isCancelled(e))
        .sort((a, b) => Date.parse(a.at_server) - Date.parse(b.at_server) || a.id - b.id)
        .forEach((e) => { last[e.payload.plate.replace(/\s+/g, '')] = e; });
      return Object.values(last).filter((e) => e.code === 'EVT-VEH-IN').map((e) => ({ event_id: e.id, at_server: e.at_server, ...e.payload }));
    },
    v_events_today: () => today().filter((e) => e.code !== 'EVT-CANCEL' && !isCancelled(e))
      .map((e) => ({ ...e, by_person_name: people.find((p) => p.id === e.by_person_id)?.name_ar })),
    current_worker_status: () => db.people.filter((p) => !['guard', 'agency'].includes(p.kind) && !p.deleted_at).map((p) => {
      const S = { 'EVT-ATT-ARR': 'in', 'EVT-ATT-BRK-END': 'in', 'EVT-ATT-YARD-IN': 'in', 'EVT-ATT-BRK': 'tout', 'EVT-ATT-YARD-OUT': 'yard', 'EVT-ATT-OUT': 'out', 'EVT-ATT-OUT-VISA': 'out', 'EVT-ATT-OUT-NOVISA': 'out', 'EVT-ATT-ABS': 'absent' };
      const last = today().filter((e) => e.payload?.person_id === p.id && S[e.code] && !isCancelled(e)).pop();
      return { ...p, bus_name_ar: buses.find((b) => b.id === p.bus_id)?.name_ar ?? null, status: last ? S[last.code] : 'none', since: last?.at_server ?? null };
    }),
  };
  const OPS = { eq: (a, b) => String(a) === b, gte: (a, b) => a != null && (typeof a === 'number' ? a >= +b : a >= b), lte: (a, b) => a != null && (typeof a === 'number' ? a <= +b : a <= b), lt: (a, b) => a != null && (typeof a === 'number' ? a < +b : a < b), is: (a) => a == null, in: (a, b) => b.slice(1, -1).split(',').includes(String(a)) };
  const match = (q) => (row) => [...q].every(([k, v]) => {
    if (['select', 'order', 'on_conflict', 'limit'].includes(k)) return true;
    const not = v.startsWith('not.'), [, op, arg] = /^(\w+)\.(.*)$/s.exec(not ? v.slice(4) : v);
    return OPS[op](row[k] ?? null, arg) !== not;
  });
  const rpc = {
    app_login({ pin }) {
      const p = pin === PINS.guard ? people.find((x) => x.role_code === 'SEC-5-GRD') : pin === PINS.sub ? people.find((x) => x.role_code === 'SEC-5-GRD-SUB')
        : pin === PINS.manager ? people.find((x) => x.kind === 'manager') : null;
      if (!p) return { ok: false, error: 'pin_invalid' };
      const s = { token: uid(), person_id: p.id, app_role: p.kind, expires_at: new Date(now() + 8 * 36e5).toISOString() };
      db.app_sessions.push(s);
      return { ok: true, ...s, name_ar: p.name_ar };
    },
    app_logout: (_, token) => { db.app_sessions = db.app_sessions.filter((s) => s.token !== token); return { ok: true }; },
    app_extend: () => ({ ok: true }),
    app_current_role: (_, token) => db.app_sessions.find((s) => s.token === token && Date.parse(s.expires_at) > now())?.app_role ?? null,
    guard_add_worker: ({ p_payload }) => { const p = { id: uid(), code: 'NEW-' + n, deleted_at: null, is_pending_hr: true, ...p_payload }; people.push(p); db.bus_riders.push({ bus_id: p.bus_id, person_id: p.id, since: cairoDay(now()), until: null }); return { ok: true, id: p.id, code: p.code }; },
  };

  const server = createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    const send = (code, body, type = 'application/json') => { res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store' }); res.end(type === 'application/json' ? JSON.stringify(body) : body); };
    try {
      if (url.pathname === '/shared/env.js') return send(200, `window.SUPABASE_URL='http://localhost:${server.address().port}';window.SUPABASE_ANON_KEY='test';`, TYPES['.js']);
      if (!url.pathname.startsWith('/rest/v1/')) {
        const file = join(ROOT, 'apps', url.pathname.endsWith('/') ? url.pathname + 'index.html' : url.pathname);
        return send(200, await readFile(file), TYPES[extname(file)] ?? 'application/octet-stream');
      }
      let raw = ''; for await (const c of req) raw += c;
      const body = raw ? JSON.parse(raw) : null, name = url.pathname.slice(9), q = url.searchParams, method = req.method;
      const token = req.headers['x-app-session-token'];
      const call = { method, name, q, body };
      ctl.log.push(call);
      if (ctl.delay) await new Promise((r) => setTimeout(r, ctl.delay(call) || 0));
      if (ctl.fail?.(call)) return send(400, { message: 'refused by test' });
      if (name.startsWith('rpc/')) return send(200, rpc[name.slice(4)](body, token));
      if (method === 'GET') {
        const rows = (views[name]?.() ?? db[name]).filter(match(q));
        const order = (q.get('order') || '').split(',').filter(Boolean).map((o) => o.split('.'));
        return send(200, [...rows].sort((a, b) => { for (const [k, d] of order) { const c = a[k] < b[k] ? -1 : a[k] > b[k] ? 1 : 0; if (c) return d === 'desc' ? -c : c; } return 0; }));
      }
      if (!db.app_sessions.some((s) => s.token === token)) return send(401, { message: 'no session' });
      if (method === 'POST') {
        const key = q.get('on_conflict')?.split(','), old = key && db[name].find((r) => key.every((k) => (r[k] ?? null) === (body[k] ?? null)));
        if (old) return send(201, [Object.assign(old, body)]);
        const row = name === 'events' ? { id: ++n, at_server: new Date(now()).toISOString(), cancels_event_id: null, ...body } : { id: uid(), deleted_at: null, ...body };
        db[name].push(row);
        return send(201, [row]);
      }
      const hit = db[name].filter(match(q));
      if (method === 'PATCH') hit.forEach((r) => Object.assign(r, body));
      if (method === 'DELETE') db[name] = db[name].filter((r) => !hit.includes(r));
      return send(200, hit);
    } catch (e) { send(e.code === 'ENOENT' ? 404 : 500, { message: String(e) }); }
  });
  await new Promise((r) => server.listen(0, r));
  return { db, ctl, origin: `http://localhost:${server.address().port}`, close: () => server.close(), now, cairoDay };
}
