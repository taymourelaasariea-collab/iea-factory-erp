/* لوحة متابعة الحضور — wired to Supabase.
 * Reads from the views in supabase/migrations/20261225120000_attendance_views.sql.
 * Polls every 30s; manual refresh button; empty + red banner on connection failure.
 */
(function () {

// ---- Palette (unchanged from pre-wiring version) ----
const C = { g: ['#E8F3EC','#1F6A34'], a: ['#FDF0DC','#8A4500'], r: ['#FBE9E7','#A11E14'], b: ['#E6EEF8','#1D4E89'], n: ['#EFEDE7','#3D3C38'] };
const ok    = { bg: '#E8F3EC', fg: '#1F6A34' };
const mid   = { bg: '#E6F0EF', fg: '#0B5A53' };
const red   = { bg: '#FBE9E7', fg: '#A11E14' };
const amber = { bg: '#FDF0DC', fg: '#8A4500' };
const grey  = { bg: '#EFEDE7', fg: '#3D3C38' };
const K = {
  bus:     { kind: 'عربية عمال',   bg: '#E8F3EC', fg: '#1F6A34', t: 'b' },
  busLate: { kind: 'عربية متأخرة', bg: '#FBE9E7', fg: '#A11E14', t: 'b' },
  temp:    { kind: 'البراء',       bg: '#F0E9F7', fg: '#5B2D86', t: 'b' },
  lateIn:  { kind: 'حضور متأخر',   bg: '#FDF0DC', fg: '#8A4500', t: 'w' },
  out:     { kind: 'خروج بإذن',    bg: '#E6EEF8', fg: '#1D4E89', t: 'w' },
  early:   { kind: 'انصراف بدري',  bg: '#FBE9E7', fg: '#A11E14', t: 'w' },
  vis:     { kind: 'زائر',         bg: '#F0E9F7', fg: '#5B2D86', t: 'v' },
  car:     { kind: 'نقل',          bg: '#EFEDE7', fg: '#3D3C38', t: 'c' },
  inn:     { kind: 'حضور',         bg: '#E8F3EC', fg: '#1F6A34', t: 'w' },
  left:    { kind: 'انصراف',       bg: '#EFEDE7', fg: '#3D3C38', t: 'w' },
  back:    { kind: 'رجع من الإذن', bg: '#E6EEF8', fg: '#1D4E89', t: 'w' },
  yard:    { kind: 'الساحة',       bg: '#EFEDE7', fg: '#3D3C38', t: 'w' },
  absent:  { kind: 'غياب',         bg: '#FBE9E7', fg: '#A11E14', t: 'w' },
  person:  { kind: 'أفراد',        bg: '#EFEDE7', fg: '#3D3C38', t: 'w' },
  other:   { kind: 'أخرى',         bg: '#EFEDE7', fg: '#3D3C38', t: 'other' }
};

// Map v_gate_timeline.ui_category → filter letter + chip style
const uiToFilter = { bus: 'b', worker: 'w', visitor: 'v', vehicle: 'c', security: 'other', hr: 'other', other: 'other' };
const uiToChip   = { bus: K.bus, worker: K.person, visitor: K.vis, vehicle: K.car };
const codeToChip = {
  'EVT-ATT-OUT': K.left, 'EVT-ATT-OUT-VISA': K.early, 'EVT-ATT-OUT-NOVISA': K.early, 'EVT-ATT-ABS': K.absent,
  'EVT-ATT-BRK': K.out, 'EVT-ATT-BRK-END': K.back, 'EVT-ATT-YARD-OUT': K.yard, 'EVT-ATT-YARD-IN': K.yard,
};
const chipOf = (e) => {
  if (/^EVT-AG-/.test(e.code)) return K.temp;
  if (e.code === 'EVT-ATT-ARR') return ((e.payload || {}).lateness_min || 0) > 0 ? K.lateIn : K.inn;
  return codeToChip[e.code] || uiToChip[e.ui_category] || K.other;
};
const dur = (m) => { const h = Math.floor(m / 60), r = m % 60; return h ? h + ' س ' + r + ' د' : r + ' د'; };

const hm = (min) => { if (min == null) return ''; const h = Math.floor(min / 60), m = min % 60; return h + ':' + (m < 10 ? '0' : '') + m; };
const fmtTime = (iso) => { if (!iso) return ''; const d = new Date(iso); return d.toLocaleTimeString('ar-EG', { hour: 'numeric', minute: '2-digit', hour12: false, timeZone: 'Africa/Cairo' }); };
const SOON = 'قريباً · محتاج شاشة الـ HR';

class AttendanceDashboard extends AppRuntime.View {
  constructor(p) {
    super(p);
    this.state = {
      // Navigation
      tab: 'today', gf: 'all', shift: 'day', person: null, bus: null, hist: [],
      // Data from Supabase
      loading: true, error: null, lastUpdated: null,
      insideNow: null, buses: [], areas: [], absent: [], late: [], gateEvents: [], monthly: [], onBreak: [], monthKpis: null, agency: null,
      busRidersIndex: {},   // bus_code → [{ person_id, code, name_ar, job_ar }]
      peopleByCode: {},     // code → { id, name_ar, job_ar }
      // Drill-ins (loaded on demand)
      personCard: null, personLoading: false, personError: null,
      // Manager session (null = login required, no view access)
      mgrSession: null,            // { token, personId, nameAr, expiresAt }
      pinInput: '', pinError: '',
      // Clock tick for session countdown (bumped every minute)
      clockTick: 0,
    };
  }

  componentDidMount() {
    this.hydrateCache();
    this.hydrateSession();
    this.refreshAll();
    this.pollTimer = setInterval(() => this.refreshAll(), 30000);
    // Session countdown + expiry check tick (every 60s)
    this.sessTimer = setInterval(() => this.tickSession(), 60000);
  }

  hydrateSession() {
    if (typeof Sink === 'undefined' || !Sink.currentSession) return;
    const s = Sink.currentSession();
    if (!s || s.appRole !== 'manager') return;
    if (s.expiresAt && new Date(s.expiresAt).getTime() <= Date.now()) {
      Sink.clearSession && Sink.clearSession();
      return;
    }
    this.setState({ mgrSession: { token: s.token, personId: s.personId, nameAr: s.nameAr, expiresAt: s.expiresAt } });
  }

  tickSession() {
    const m = this.state.mgrSession;
    if (!m) { this.setState({ clockTick: this.state.clockTick + 1 }); return; }
    if (new Date(m.expiresAt).getTime() <= Date.now()) {
      Sink.clearSession && Sink.clearSession();
      this.setState({ mgrSession: null, clockTick: this.state.clockTick + 1 });
      return;
    }
    this.setState({ clockTick: this.state.clockTick + 1 });
  }

  pinDigit(d) {
    if (this.state.pinInput.length >= 5) return;
    const next = this.state.pinInput + d;
    this.setState({ pinInput: next, pinError: '' });
    if (next.length === 5) this.submitPin(next);
  }
  pinBack()  { this.setState({ pinInput: this.state.pinInput.slice(0, -1), pinError: '' }); }
  pinClear() { this.setState({ pinInput: '', pinError: '' }); }

  submitPin(pin) {
    if (typeof Sink === 'undefined' || !Sink.validatePin) {
      this.setState({ pinError: 'الـ Sink مش محمّل' });
      return;
    }
    Sink.validatePin(pin).then(r => {
      if (!r || !r.ok) {
        this.setState({ pinInput: '', pinError: 'الرقم غلط · حاول تاني' });
        return;
      }
      if (r.appRole !== 'manager') {
        // Guard PIN typed into dashboard — delete the server session row too.
        // Set locally so headers() carries the token, fire logout, then clear.
        Sink.setSession && Sink.setSession(r);
        try { Sink.rpc && Sink.rpc('app_logout', {}); } catch (e) {}
        Sink.clearSession && Sink.clearSession();
        this.setState({ pinInput: '', pinError: 'الـ PIN ده مش للمدير' });
        return;
      }
      Sink.setSession && Sink.setSession(r);
      this.setState({
        pinInput: '', pinError: '',
        mgrSession: { token: r.token, personId: r.personId, nameAr: r.nameAr, expiresAt: r.expiresAt },
      });
      // Pull fresh data immediately — until now, anon fetches during the
      // lockout may have returned empty/stale slices.
      this.refreshAll();
    }).catch(() => {
      this.setState({ pinInput: '', pinError: 'مفيش اتصال · حاول تاني' });
    });
  }

  logoutManager() {
    if (typeof Sink !== 'undefined') {
      try { Sink.rpc && Sink.rpc('app_logout', {}); } catch (e) {}
      Sink.clearSession && Sink.clearSession();
    }
    this.setState({ mgrSession: null });
  }

  hydrateCache() {
    try {
      const raw = localStorage.getItem('att_lkg_v1');
      if (!raw) return;
      const c = JSON.parse(raw);
      if (!c || !c.lastUpdated) return;
      // Only hydrate if cache is < 24h old (stale data beyond that is misleading).
      const age = Date.now() - new Date(c.lastUpdated).getTime();
      if (age > 86400000) return;
      this.setState({
        insideNow: c.insideNow, buses: c.buses || [], areas: c.areas || [],
        absent: c.absent || [], late: c.late || [], gateEvents: c.gateEvents || [],
        monthly: c.monthly || [], onBreak: c.onBreak || [], monthKpis: c.monthKpis || null, agency: c.agency || null,
        busRidersIndex: c.busRidersIndex || {}, peopleByCode: c.peopleByCode || {},
        lastUpdated: new Date(c.lastUpdated),
      });
    } catch (e) { /* cache corrupt — ignore */ }
  }

  saveCache(payload) {
    try {
      localStorage.setItem('att_lkg_v1', JSON.stringify({ ...payload, lastUpdated: new Date().toISOString() }));
    } catch (e) { /* quota or disabled — silent */ }
  }

  componentWillUnmount() {
    if (this.pollTimer) clearInterval(this.pollTimer);
    if (this.sessTimer) clearInterval(this.sessTimer);
  }

  async refreshAll() {
    if (typeof Sink === 'undefined' || !Sink.get) {
      this.setState({ loading: false, error: 'Sink client not loaded. Check that apps/shared/env.js exists and sets SUPABASE_URL + SUPABASE_ANON_KEY.' });
      return;
    }
    try {
      const [insideNow, buses, areas, absent, late, gateEvents, monthly, onBreak, monthKpis, agency, ridersRaw] = await Promise.all([
        Sink.get('/rest/v1/v_inside_now').then(r => (r && r[0]) || null),
        Sink.get('/rest/v1/v_buses_today?order=due_min.asc.nullslast'),
        Sink.get('/rest/v1/v_areas_today?order=department_code.asc'),
        Sink.get('/rest/v1/v_absent_today?order=marked_at.desc'),
        Sink.get('/rest/v1/v_late_today?order=lateness_min.desc'),
        Sink.get('/rest/v1/v_gate_timeline?order=at_server.desc&limit=1000'),
        Sink.get('/rest/v1/v_monthly_attendance?order=day.asc'),
        Sink.get('/rest/v1/v_on_break_now'),
        Sink.get('/rest/v1/v_month_kpis').then(r => (r && r[0]) || null),
        Sink.get('/rest/v1/v_agency_today'),
        Sink.get('/rest/v1/bus_riders?until=is.null&select=bus_id,person_id,people(id,code,name_ar,job_ar),buses(code,name_ar)'),
      ]);
      const busRidersIndex = {};
      const peopleByCode = {};
      for (const r of (ridersRaw || [])) {
        if (!r.people) continue;
        peopleByCode[r.people.code] = { id: r.people.id, name_ar: r.people.name_ar, job_ar: r.people.job_ar };
        if (r.buses) {
          const code = r.buses.code;
          if (!busRidersIndex[code]) busRidersIndex[code] = [];
          busRidersIndex[code].push({ person_id: r.people.id, code: r.people.code, name_ar: r.people.name_ar, job_ar: r.people.job_ar });
        }
      }
      const next = {
        insideNow, buses: buses || [], areas: areas || [], absent: absent || [], late: late || [],
        gateEvents: gateEvents || [], monthly: monthly || [], onBreak: onBreak || [], monthKpis, agency: agency || [],
        busRidersIndex, peopleByCode,
      };
      this.saveCache(next);
      this.setState({ loading: false, error: null, lastUpdated: new Date(), ...next });
    } catch (e) {
      console.error('[attendance] refreshAll failed:', e);
      this.setState({ loading: false, error: e.message || 'Unknown error' });
    }
  }

  go(next) {
    const s = this.state;
    this.setState({ ...next, hist: s.hist.concat([{ tab: s.tab, shift: s.shift, gf: s.gf, person: s.person, bus: s.bus }]) });
    if (next.person && next.person !== s.person) this.loadPersonCard(next.person);
  }

  back() {
    const h = this.state.hist;
    if (!h.length) return;
    this.setState({ ...h[h.length - 1], hist: h.slice(0, -1), personCard: null, personError: null });
  }

  async loadPersonCard(personIdOrCode) {
    // Resolve: if we got a code like E-0012, look up id; if already uuid, use as-is.
    const idRe = /^[0-9a-f]{8}-/;
    const id = idRe.test(personIdOrCode) ? personIdOrCode : (this.state.peopleByCode[personIdOrCode] || {}).id;
    if (!id) {
      this.setState({ personCard: null, personLoading: false, personError: 'لم نستطع إيجاد هذا الشخص' });
      return;
    }
    this.setState({ personCard: null, personLoading: true, personError: null });
    try {
      const card = await Sink.rpc('person_card', { p_id: id });
      this.setState({ personCard: card, personLoading: false });
    } catch (e) {
      console.error('[attendance] person_card failed:', e);
      this.setState({ personLoading: false, personError: e.message });
    }
  }

  // ---- Adapters: Supabase row shapes → template row shapes ----

  busesAdapter(rows) {
    return rows.map(b => {
      let st, c;
      if (b.status === 'not_yet') {
        st = 'لسه ما جتش · ميعادها ' + hm(b.due_min);
        c = grey;
      } else if (b.status === 'departed') {
        st = 'مشيت ' + fmtTime(b.departed_at);
        c = grey;
      } else {
        const d = b.arrival_lateness_min || 0;
        const timeStr = hm(b.arr_min);
        if (d <= 0)      { st = 'وصلت ' + timeStr + ' في المعاد';         c = ok; }
        else if (d <= 5) { st = 'وصلت ' + timeStr + ' في السماح';         c = mid; }
        else {
          const fine = b.arrival_fine_egp ? ' · خصم ' + Math.round(b.arrival_fine_egp) + ' ج' : '';
          st = 'وصلت ' + timeStr + ' · متأخرة ' + d + ' د' + fine;
          c = red;
        }
      }
      const note = b.force_majeure ? 'عذر قهري متسجل' : '';
      return {
        name: b.bus_name_ar,
        from: b.origin || '',
        present: b.present_count || 0,
        expected: b.expected_count || 0,
        note, hasList: true,
        open: () => this.go({ bus: b.bus_code }),
        status: st, bg: c.bg, fg: c.fg,
        countColor: (b.present_count || 0) < (b.expected_count || 0) ? '#A11E14' : '#1B1B18',
      };
    });
  }

  areasAdapter(rows) {
    return rows.map(a => {
      const present = a.present_count || 0, expected = a.expected_count || 0;
      const full = present >= expected && expected > 0, bad = expected - present >= 2;
      return {
        name: a.department_name_ar,
        code: a.department_code,
        present, expected, note: '',
        pct: expected ? Math.round(present / expected * 100) + '%' : '—',
        bar: full ? '#0E6B63' : (bad ? '#C9372C' : '#E08A1E'),
        color: full ? '#1B1B18' : (bad ? '#A11E14' : '#8A4500'),
      };
    });
  }

  absentAdapter(rows) {
    return rows.map(a => {
      const bus = a.bus_name_ar ? 'عربية ' + a.bus_name_ar : '';
      const seat = a.seat_fare_applies ? ' · بيتخصم منه تمن كرسيه' : '';
      return {
        name: a.person_name_ar,
        role: (a.job_ar || '') + (bus ? ' · ' + bus : ''),
        bus,
        detail: 'ما ركبش العربية' + seat,
        status: (a.reason === 'not_on_bus' ? 'من غير إذن' : (a.reason || 'غياب')),
        bg: '#FBE9E7', fg: '#A11E14',
        open: () => this.go({ person: a.person_code }),
      };
    });
  }

  lateAdapter(rows) {
    return rows.map(l => {
      const bus = l.bus_name_ar ? 'عربية ' + l.bus_name_ar : '';
      const reasonText = l.reason || (l.via === 'self' ? 'جه لوحده' : '');
      return {
        name: l.person_name_ar,
        role: (l.job_ar || '') + (bus ? ' · ' + bus : '') + (reasonText ? ' · السبب: ' + reasonText : ''),
        time: hm(l.arr_min),
        mins: l.lateness_min,
        rep: 'تأخير النهارده',
        open: () => this.go({ person: l.person_code }),
        minColor: l.lateness_min >= 30 ? '#A11E14' : '#8A4500',
        repColor: '#5F5E58',
      };
    });
  }

  gateAdapter(rows, filter) {
    const want = filter;
    const match = (e) => {
      const f = uiToFilter[e.ui_category] || 'other';
      if (want === 'all') return true;
      return f === want;
    };
    return rows.filter(match).map(e => {
      const chip = chipOf(e);
      const parts = (e.narrative_ar || e.code).split(' · ');
      return {
        time: fmtTime(e.at_server),
        kind: chip.kind, bg: chip.bg, fg: chip.fg,
        gate: '',
        title: parts[0] || e.code,
        detail: parts.slice(1).join(' · '),
      };
    });
  }

  agencyAdapter(rows) {
    const sum = (k) => (rows || []).reduce((t, r) => t + (r[k] || 0), 0);
    if (!rows) return { arrived: '—', required: '', sub: 'بيتحمّل…', late: '' };
    const arrived = sum('arrived_count'), fresh = sum('first_time_count'), late = sum('late_count');
    const roles = rows.filter(r => r.arrived_count || r.required_count).map(r => r.role + ' ' + r.arrived_count + ' من ' + r.required_count);
    return {
      arrived: String(arrived), required: 'من ' + sum('required_count'),
      sub: (roles.concat(fresh ? [fresh + ' أول مرة'] : []).join(' · ')) || 'مفيش حد مطلوب ولا حد جه النهارده',
      late: late ? late + ' متأخرين · ' + dur(sum('late_minutes_total')) + ' · على المكتب' : '',
      color: arrived < sum('required_count') ? '#8A4500' : '#1F6A34',
    };
  }

  daysAdapter(rows) {
    // Only days with data (per D5) — render as-is.
    return rows.map(r => ({
      day: new Date(r.day).getDate(),
      h: Math.round((r.percent / 100) * 130) + 'px',
      bg: r.percent >= 90 ? '#0E6B63' : (r.percent >= 70 ? '#E08A1E' : '#C9372C'),
      pct: r.percent + '%',
    }));
  }

  cardAdapter(c) {
    if (!c) return null;
    const summary = c.today_summary || {};
    const month = c.month_summary || {};
    const weekRaw = c.week_grid || [];

    // Build 6-day grid cells
    const statusMap = {
      present: { k: 'ح', bg: '#E8F3EC', fg: '#1F6A34' },
      late:    { k: 'م', bg: '#FDF0DC', fg: '#8A4500' },
      absent:  { k: 'غ', bg: '#FBE9E7', fg: '#A11E14' },
      leave:   { k: 'ج', bg: '#E6EEF8', fg: '#1D4E89' },
    };
    const nullCell = { k: '—', bg: '#EFEDE7', fg: '#9A9890' };
    const weekCells = weekRaw.map(cell => {
      const dt = new Date(cell.day);
      const s = cell.status ? statusMap[cell.status] : nullCell;
      return { k: s.k, d: dt.getDate(), bg: s.bg, fg: s.fg };
    });
    const arrived = summary.arrived, absent = summary.absent, departed = summary.departed, onBreak = summary.currently_out;

    let st, stc;
    if (absent)        { st = 'غايب النهارده · ' + (absent === true ? 'اتسجل من الأمن' : ''); stc = 'r'; }
    else if (onBreak)  { st = 'برة بإذن من ' + fmtTime(onBreak.at_server) + (onBreak.reason ? ' · ' + onBreak.reason : ''); stc = 'a'; }
    else if (departed) { st = 'انصرف ' + fmtTime(departed.at_server) + (departed.permission ? ' بإذن' : ' من غير إذن'); stc = 'a'; }
    else if (arrived)  {
      const lateness = arrived.lateness_min ? ' · متأخر ' + arrived.lateness_min + ' د' : '';
      const via = arrived.via === 'self' ? ' · جه لوحده' : '';
      st = 'جوه المصنع من ' + fmtTime(arrived.at_server) + via + lateness;
      stc = arrived.lateness_min ? 'a' : 'g';
    } else {
      st = 'لسه ما جاش النهارده';
      stc = 'n';
    }
    const cC = C[stc];

    return {
      name: c.name_ar || '',
      code: c.code || '—',
      job: c.job_ar || '',
      place: '',  // deferred — needs people_places seeded
      bus: c.bus_name_ar ? 'عربية ' + c.bus_name_ar : 'بدون عربية',
      shift: c.shift === 'wafer' ? 'الويفر 7:00' : 'السادة 7:30',
      st, stBg: cC[0], stFg: cC[1],
      // Deferred fields show "coming soon" per decision D3
      brk: SOON, brkColor: '#5F5E58',
      pray: SOON,
      restOn: false, rest: '',
      week: weekCells,
      streakOn: false, streak: 0,
      // December counts — computed from events this month (real data now)
      present: String(month.present_days || 0) + ' يوم',
      late:    (month.late_count || 0) > 0
        ? String(month.late_count) + ' مرة · ' + (month.late_minutes_total || 0) + ' د'
        : 'ولا مرة',
      absent:  (month.absent_count || 0) > 0 ? String(month.absent_count) + ' يوم' : 'ولا يوم',
      perms:   (month.permission_count || 0) > 0 ? String(month.permission_count) + ' إذن' : 'ولا إذن',
      early:   (month.early_count || 0) > 0 ? String(month.early_count) + ' مرة' : 'ولا مرة',
      ot:      (month.ot_count || 0) > 0 ? String(month.ot_count) + ' مرة' : 'مفيش',
      ent: '—', annual: SOON, casual: SOON, sick: SOON, monthLeave: SOON, nextLeave: SOON,
      pens: [], noPens: true,  // show "مفيش جزاءات" placeholder from template
      absYear: SOON, dedDays: SOON,
      hired: c.hire_date || SOON,
      svc: c.hire_date ? (new Date().getFullYear() - new Date(c.hire_date).getFullYear()) + ' سنين خدمة' : SOON,
      sup: c.supervisor_name_ar || '—',
      mgr: SOON,
      notes: c.is_pending_hr ? 'مستني تأكيد الـ HR' : (c.stopped_at ? 'متوقف عن الحضور من ' + c.stopped_at : SOON),
    };
  }

  busDrillAdapter(busCode) {
    const bus = this.state.buses.find(b => b.bus_code === busCode);
    const riders = this.state.busRidersIndex[busCode] || [];
    if (!bus) return { title: 'عربية', sub: 'مش موجودة', rows: [] };

    const absentByCode = {}, lateByCode = {};
    this.state.absent.forEach(a => { if (a.person_code) absentByCode[a.person_code] = a; });
    this.state.late.forEach(l => { if (l.person_code) lateByCode[l.person_code] = l; });

    const rows = riders.map((r, i) => {
      let stLabel, cls = 'g';
      if (absentByCode[r.code])      { stLabel = 'غايب'; cls = 'r'; }
      else if (lateByCode[r.code])   { stLabel = 'متأخر ' + lateByCode[r.code].lateness_min + ' د'; cls = 'a'; }
      else if (bus.status === 'arrived' || bus.status === 'departed') { stLabel = 'حاضر'; cls = 'g'; }
      else                           { stLabel = '—'; cls = 'n'; }
      const col = C[cls];
      return {
        no: i + 1, name: r.name_ar, job: r.job_ar,
        st: stLabel, bg: col[0], fg: col[1],
        open: () => this.go({ person: r.person_id }),
      };
    });
    return { title: 'عربية ' + bus.bus_name_ar, sub: riders.length + ' في كشف العربية · حسب بيانات اليوم', rows };
  }

  renderVals() {
    const s = this.state;
    const day = s.shift === 'day';
    const pv = !!s.person, bv = !!s.bus && !pv;

    const shifts = [['day','نهار'],['night','ليل']].map(([id, label]) => ({
      label, on: s.shift === id,
      bg: s.shift === id ? '#FFFFFF' : 'transparent',
      fg: s.shift === id ? '#0E6B63' : '#5F5E58',
      pick: () => this.go({ shift: id, person: null, bus: null }),
    }));
    const tabs = [['today','النهارده'],['late','التأخير والغياب'],['gate','البوابة'],['month','الشهر']].map(([id, label]) => ({
      label, on: s.tab === id,
      bg: s.tab === id ? '#0E6B63' : 'transparent',
      fg: s.tab === id ? '#FFFFFF' : '#3D3C38',
      pick: () => this.go({ tab: id, person: null, bus: null }),
    }));

    const buses    = this.busesAdapter(s.buses);
    const areas    = this.areasAdapter(s.areas);
    const absent   = this.absentAdapter(s.absent);
    const late     = this.lateAdapter(s.late);
    const gateRows = this.gateAdapter(s.gateEvents, s.gf);
    const filters = [['all','الكل'],['b','عربيات العمال'],['w','الأفراد'],['v','الزوار'],['c','النقل']].map(([id, label]) => ({
      label, on: s.gf === id,
      bg: s.gf === id ? '#0E6B63' : '#FFFFFF',
      fg: s.gf === id ? '#FFFFFF' : '#3D3C38',
      border: s.gf === id ? '#0E6B63' : '#D9D7D0',
      pick: () => this.go({ gf: id }),
    }));
    const days = this.daysAdapter(s.monthly);
    const daysLabel = s.monthly.length
      ? 'نسبة الحضور: ' + s.monthly.map(m => new Date(m.day).getDate() + ' ديسمبر ' + m.percent + '%').join('، ')
      : 'بيانات الشهر بتتبني يوم ورا يوم';
    // Watch list — deferred (needs history). One placeholder row.
    const watch = s.monthly.length >= 7
      ? []  // placeholder — real analysis would go here once we have a week of data
      : [{ name: 'لسه بنجمع بيانات الشهر', role: 'المتابعة بتبدأ بعد أسبوع من التشغيل الفعلي', stat: '' }];

    const busV = bv ? this.busDrillAdapter(s.bus) : null;
    const card = pv ? this.cardAdapter(s.personCard) : null;

    // Manager session renderVals (header lock button + PIN modal)
    const m = s.mgrSession;
    const isManager = !!m;
    let mgrText = 'دخول المدير';
    if (isManager) {
      const msLeft = new Date(m.expiresAt).getTime() - Date.now();
      const minsLeft = Math.max(0, Math.floor(msLeft / 60000));
      const h = Math.floor(minsLeft / 60), mn = minsLeft % 60;
      mgrText = m.nameAr + ' · خروج (' + (h > 0 ? h + 'س ' : '') + mn + 'د)';
    }
    const pinDots = [0,1,2,3,4].map(i => ({ bg: i < s.pinInput.length ? '#1B1B18' : 'transparent' }));
    const pinKeys = ['1','2','3','4','5','6','7','8','9','C','0','←'].map(k => ({
      label: k,
      press: () => {
        if (k === 'C') this.pinClear();
        else if (k === '←') this.pinBack();
        else this.pinDigit(k);
      }
    }));

    return {
      isManager, needsLogin: !isManager,
      mgrIcon: '🔓',
      mgrText, mgrBg: '#E8F3EC', mgrFg: '#1F6A34',
      mgrAction: () => this.logoutManager(),
      pinDots, pinKeys, pinError: s.pinError,
      shifts, isDay: day, isNight: !day, tabs,
      isToday: day && !pv && !bv && s.tab === 'today',
      isLate:  day && !pv && !bv && s.tab === 'late',
      isGate:  day && !pv && !bv && s.tab === 'gate',
      isMonth: day && !pv && !bv && s.tab === 'month',
      isBus: day && bv, busV,
      isCard: day && pv, card,
      goLate: () => this.go({ tab: 'late' }),
      goBack: () => this.back(),
      backLabel: s.hist.length ? 'رجوع' : 'القايمة',
      backFg: s.hist.length ? '#0E6B63' : '#5F5E58',
      buses, areas, absent, late, gateRows, filters, days, daysLabel, watch,
      agency: this.agencyAdapter(s.agency),
      // Today-tab KPI tiles (bound to the 4 big cards at the top of the tab)
      kpiPresent:     s.insideNow ? String(s.insideNow.workers_inside) : '—',
      kpiExpected:    s.insideNow ? String(s.insideNow.workers_expected) : '—',
      kpiPresentPct:  (s.insideNow && s.insideNow.workers_expected)
        ? 'النسبة ' + Math.round(100 * s.insideNow.workers_inside / s.insideNow.workers_expected) + '%'
        : 'النسبة لسه ما حسبتش',
      kpiLate:        String(s.late.length),
      kpiLateSub:     s.late.length
        ? s.late.length + ' تأخير النهارده'
        : 'مفيش تأخير لحد دلوقتي',
      kpiAbsent:      String(s.absent.length),
      kpiAbsentSub:   s.absent.length
        ? s.absent.length + ' غياب النهارده'
        : 'مفيش غياب لحد دلوقتي',
      kpiOutNow:      String((s.onBreak || []).length),
      kpiOutNowSub:   (s.onBreak || []).length
        ? (s.onBreak || []).length + ' برة بإذن دلوقتي'
        : 'مفيش حد برة بإذن',
      // Late tab — late buses (arrived + lateness > grace)
      lateBuses: (s.buses || []).filter(b => b.status === 'arrived' && (b.arrival_lateness_min || 0) > 5).map(b => ({
        name: 'عربية ' + b.bus_name_ar + (b.origin ? ' · ' + b.origin : ''),
        detail: 'وصلت ' + hm(b.arr_min) + ' بدل ' + hm(b.due_min) + ' · ' + (b.present_count || 0) + ' فرد',
        fine: b.arrival_fine_egp ? 'خصم ' + Math.round(b.arrival_fine_egp).toLocaleString('ar-EG') + ' ج' : 'عذر قهري متسجل',
        mins: b.arrival_lateness_min,
      })),
      lateBusesCount: String((s.buses || []).filter(b => b.status === 'arrived' && (b.arrival_lateness_min || 0) > 5).length),
      hasLateBuses:   (s.buses || []).filter(b => b.status === 'arrived' && (b.arrival_lateness_min || 0) > 5).length > 0,
      noLateBuses:    (s.buses || []).filter(b => b.status === 'arrived' && (b.arrival_lateness_min || 0) > 5).length === 0,
      // Gate tab header tiles — uses state.insideNow
      gateHdrInside:    s.insideNow ? String((s.insideNow.workers_inside || 0) + (s.insideNow.agency_inside || 0)) : '—',
      gateHdrInsideSub: s.insideNow ? (s.insideNow.workers_inside || 0) + ' موظف · ' + (s.insideNow.agency_inside || 0) + ' براء' : '',
      gateHdrVis:       s.insideNow ? String(s.insideNow.visitors_inside || 0) : '—',
      gateHdrVisSub:    (s.insideNow && s.insideNow.visitors_inside) ? 'داخل الآن' : 'مفيش زوار',
      gateHdrVeh:       s.insideNow ? String(s.insideNow.vehicles_inside || 0) : '—',
      gateHdrVehSub:    (s.insideNow && s.insideNow.vehicles_inside) ? 'داخل الآن' : 'مفيش عربيات نقل',
      // Month-tab KPIs (real values from v_month_kpis)
      mkAvgPct:       s.monthKpis ? s.monthKpis.avg_attendance_pct + '%' : '—',
      mkActiveDays:   s.monthKpis ? s.monthKpis.active_days + ' يوم شغل في الشهر' : '—',
      mkLateCount:    s.monthKpis ? s.monthKpis.bus_late_count + ' مرات' : '—',
      mkLateFines:    s.monthKpis ? 'خصم ' + Math.round(s.monthKpis.bus_fines_total_egp || 0).toLocaleString('ar-EG') + ' ج' : '—',
      mkAbsenceCount: s.monthKpis ? String(s.monthKpis.absence_count) : '—',
      mkAbsentPeople: s.monthKpis ? s.monthKpis.absent_people + ' شخص' : '—',
      // New template keys (used by index.html additions)
      hasError: !!s.error, errorMessage: s.error || '',
      isLoading: s.loading,
      lastUpdatedText: s.lastUpdated ? ('آخر تحديث ' + s.lastUpdated.toLocaleTimeString('ar-EG', { hour: 'numeric', minute: '2-digit', hour12: false })) : '',
      insideSummary: s.insideNow
        ? (s.insideNow.workers_inside + ' جوه من ' + s.insideNow.workers_expected + ' · ' + (s.insideNow.agency_inside || 0) + ' براء · ' + (s.insideNow.visitors_inside || 0) + ' زوار · ' + (s.insideNow.vehicles_inside || 0) + ' نقل')
        : '—',
      refresh: () => this.refreshAll(),
    };
  }
}

AppRuntime.mount(AttendanceDashboard, {});

})();
