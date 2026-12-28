/* لوحة المدير — admin app (Batch 5A: scaffold).
 * 4 tabs: events / people / buses / bus_riders.
 * This batch only ships the shell — tabs are placeholders. 5B-5E fill them.
 */
(function () {

// Minutes Cairo is ahead of UTC at a given moment. Egypt has had summer time
// (UTC+3, late April to late October) again since 2023, so this is not fixed.
var CAIRO_FMT = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
function cairoOffsetMs(ms) {
  var p = {};
  CAIRO_FMT.formatToParts(new Date(ms)).forEach(function (x) { p[x.type] = +x.value; });
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(ms / 1000) * 1000;
}
// The moment as "YYYY-MM-DDTHH:MM:SS…" on a Cairo clock.
function cairoIso(when) {
  var ms = new Date(when).getTime();
  return new Date(ms + cairoOffsetMs(ms)).toISOString();
}

// ISO → "YYYY-MM-DDTHH:MM" for <input type="datetime-local">, on a Cairo clock
function toLocalInput(iso) {
  if (!iso) return '';
  try { return cairoIso(iso).slice(0, 16); } catch (e) { return ''; }
}

// Pretty Cairo date for day grouping
function cairoDay(iso) { return cairoIso(iso).slice(0, 10); }
function cairoTime(iso) { return cairoIso(iso).slice(11, 16); }

// Cairo day boundaries as UTC ISO strings. On the two clock-change days the day
// is 23 or 25 hours long, so each end is worked out on its own.
function cairoDayBoundsUTC(ymd) {
  var start = function (day) {
    var utc = Date.parse(day + 'T00:00:00Z');
    var ms = utc - cairoOffsetMs(utc - 3 * 3600 * 1000);
    // Midnight itself is skipped on the spring change day; the day then starts at 01:00.
    return cairoDay(ms) < day ? ms + 3600 * 1000 : ms;
  };
  return { startISO: new Date(start(ymd)).toISOString(), endISO: new Date(start(addDays(ymd, 1))).toISOString() };
}

// Today in Cairo as YYYY-MM-DD
function cairoToday() { return cairoDay(Date.now()); }

// Search text: ignores hamza, ta marbuta, alef maqsura, tashkeel and digit script.
function normSearch(t) {
  return String(t || '').toLowerCase()
    .replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/[\u064B-\u0652\u0640]/g, '')
    .replace(/[٠-٩]/g, function (c) { return String(c.charCodeAt(0) - 0x0660); })
    .replace(/[۰-۹]/g, function (c) { return String(c.charCodeAt(0) - 0x06F0); })
    .replace(/\s+/g, ' ').trim();
}

// Add/subtract days from a YYYY-MM-DD string
function addDays(ymd, delta) {
  var parts = ymd.split('-').map(function (x) { return parseInt(x, 10); });
  var d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  d.setUTCDate(d.getUTCDate() + delta);
  return d.toISOString().slice(0, 10);
}

function formatCairoDayHeader(day) {
  // day = 'YYYY-MM-DD'
  var parts = day.split('-');
  var MONTHS_AR = ['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];
  var mi = parseInt(parts[1], 10) - 1;
  return parseInt(parts[2], 10) + ' ' + (MONTHS_AR[mi] || parts[1]) + ' ' + parts[0];
}

// Map EVT-* code → filter-chip kind
function codeKind(code) {
  if (!code) return 'other';
  if (code.indexOf('EVT-ATT-') === 0) return 'attendance';
  if (code.indexOf('EVT-BUS-') === 0) return 'bus';
  if (code.indexOf('EVT-VIS-') === 0) return 'visitor';
  if (code.indexOf('EVT-VEH-') === 0) return 'vehicle';
  if (code.indexOf('EVT-AG-')  === 0) return 'agency';
  if (code.indexOf('EVT-SEC-') === 0) return 'security';
  return 'other';
}

function previewPayload(p) {
  if (!p || typeof p !== 'object') return '';
  var keys = Object.keys(p);
  if (!keys.length) return '';
  // Preferred keys first; fall back to first key
  var preferred = ['person_name_ar','bus_name_ar','name_ar','plate','reason','arr_min','out_min'];
  for (var i = 0; i < preferred.length; i++) {
    if (p[preferred[i]] != null) return String(p[preferred[i]]);
  }
  return keys[0] + ': ' + String(p[keys[0]]).slice(0, 30);
}

// Turns a failed save / delete into something the manager can act on.
function saveErrText(e) {
  var m = (e && e.message) || String(e);
  if ((e && e.noRows) || /manager_required|row-level security|42501/.test(m)) {
    return 'مفيش حاجة اتحفظت. غالباً الجلسة انتهت: اعمل خروج وادخل بالـ PIN تاني. لو اتكررت، يبقى البيان نفسه اتمسح.';
  }
  if (/^delete events .*23503/.test(m)) {
    return 'الحركة دي ملغية ومربوطة بسجل الإلغاء بتاعها، فمينفعش تتمسح. هي أصلاً مش محسوبة.';
  }
  if (isDuplicateCode(e)) {
    return 'الكود ده مستخدم قبل كده، حتى لو صاحبه اتمسح من القايمة. اكتب كود تاني.';
  }
  return m;
}

// Primary-key / unique clash on insert (PostgREST 409 + Postgres 23505).
function isDuplicateCode(e) {
  return /^insert \w+ .*409.*23505/.test((e && e.message) || '');
}

// Settings the gate divides by, so zero would break its math.
const SETTINGS_ABOVE_ZERO = ['agency_hours', 'seat_div', 'shift_length_min'];
// Settings stored as minutes since midnight.
const SETTINGS_DAY_MINUTE = ['shift_plain_start_min', 'shift_wafer_start_min'];

// app_settings.value is a text column and the gate reads it with parseInt /
// parseFloat, so "2,000" would silently become 2. Only plain numbers may pass.
// Arabic digits are converted. Returns { value } or { error }.
function parseSettingValue(key, kind, raw) {
  var v = String(raw == null ? '' : raw).trim();
  if (!v) return { error: 'لازم تكتب القيمة' };
  if (kind !== 'int' && kind !== 'numeric') return { value: v };
  v = v.replace(/[٠-٩]/g, function (c) { return String(c.charCodeAt(0) - 0x0660); })
       .replace(/[۰-۹]/g, function (c) { return String(c.charCodeAt(0) - 0x06F0); })
       .replace(/٫/g, '.');
  if (kind === 'int' && !/^\d{1,9}$/.test(v)) {
    return { error: 'القيمة لازم تكون رقم صحيح من غير فواصل أو حروف (مثلاً 2000)' };
  }
  if (kind === 'numeric' && !/^\d{1,9}(\.\d{1,4})?$/.test(v)) {
    return { error: 'القيمة لازم تكون رقم من غير فواصل أو حروف (مثلاً 2000 أو 12.5)' };
  }
  var n = Number(v);
  if (n === 0 && SETTINGS_ABOVE_ZERO.indexOf(key) >= 0) return { error: 'القيمة دي لازم تكون أكبر من صفر' };
  if (n > 1439 && SETTINGS_DAY_MINUTE.indexOf(key) >= 0) {
    return { error: 'بداية الوردية بالدقايق من نص الليل، فأقصى قيمة 1439 (7:30 الصبح = 450)' };
  }
  return { value: String(n) };
}

// New reference items go to the bottom of their list, not the top.
function nextSortOrder(rows) {
  return (rows || []).reduce(function (max, r) { return Math.max(max, Number(r.sort_order) || 0); }, 0) + 1;
}

const TABS = [
  { id: 'status',   label: 'الوضع',    phase: 1 },
  { id: 'people',   label: 'الناس',    phase: 1 },
  { id: 'buses',    label: 'العربيات', phase: 2 },
  { id: 'events',   label: 'الحركات',  phase: 1 },
  { id: 'settings', label: 'إعدادات',  phase: 2 },
  { id: 'visa',     label: 'إعفاءات',  phase: 2 },
];

var STATUS_LABEL = { in: 'جوه', tout: 'برة بإذن', yard: 'في الساحة', out: 'انصرف', absent: 'غايب', none: 'لسه ما جاش' };
var STATUS_BG    = { in: '#E8F3EC', tout: '#FFF8E1', yard: '#E0F2FE', out: '#EFEDE7', absent: '#FBE9E7', none: '#F4F3EF' };
var STATUS_FG    = { in: '#1F6A34', tout: '#8A6500', yard: '#0369A1', out: '#5F5E58', absent: '#A11E14', none: '#9A9890' };

// Simple lookup tables that share the same shape {code, name_ar} + sort_order.
// Rendered as sections inside the Settings tab.
const SIMPLE_REF = [
  { table: 'gates',          titleAr: 'البوابات' },
  { table: 'agency_roles',   titleAr: 'أدوار البراء' },
  { table: 'visit_orgs',     titleAr: 'أنواع الزوار' },
  { table: 'vehicle_kinds',  titleAr: 'أنواع عربيات النقل' },
  { table: 'material_kinds', titleAr: 'أنواع الخامات' },
];

// Categories of enum_options — rendered as a labeled sub-section each.
const ENUM_CATEGORIES = [
  { category: 'break_kind',  titleAr: 'أنواع البريك' },
  { category: 'rest_reason', titleAr: 'أسباب الراحة الاستثنائية' },
  { category: 'tout_reason', titleAr: 'أسباب الخروج بإذن' },
  { category: 'fm_reason',   titleAr: 'أسباب التأخير القهري' },
  { category: 'self_reason', titleAr: 'أسباب الحضور لوحده' },
];

class AdminApp extends AppRuntime.View {
  constructor(p) {
    super(p);
    this.state = {
      tab: 'status',
      // Session
      mgrSession: null, pinInput: '', pinError: '',
      // Connectivity (mirrors attendance)
      error: null, errorMessage: '',
      clockTick: 0,
      // Events tab state
      events: [], eventsLoading: false, eventsError: null,
      eventsDate: cairoToday(),       // YYYY-MM-DD, day filter
      eventsKind: 'all',              // all | attendance | bus | visitor | vehicle | agency | security | other
      drawer: null,                   // event drawer: { row, narrInput, formError, confirmingDelete, saving }
      // People tab state
      people: [], peopleLoading: false, peopleError: null,
      peopleKind: 'all',              // all | employee | manager | guard | engineer | supervisor | agency | admin | other
      peopleSearch: '',
      rolesList: [], busesList: [],   // dropdowns in person drawer
      personDrawer: null,             // { mode:'edit'|'create', row?, inputs, formError, saving, confirmingDelete, pinInput }
      // Buses tab state
      buses: [], busesLoading: false, busesError: null,
      busesSearch: '',
      busDrawer: null,                // { mode, row, inputs, formError, saving, confirmingDelete }
      // Settings tab state — one object keyed by table/category
      settingsData: {},               // { gates: [...], agency_roles: [...], ..., enum_options: [...], app_settings: [...] }
      settingsLoading: false, settingsError: null,
      settingsDrawer: null,           // { kind: 'simple'|'enum'|'setting', table, row?, inputs, saving, error, confirmingDelete }
      // Visa-exempt tab state
      visaLoading: false, visaError: null,
      visaPeople: [],
      visaExemptCodes: [],
      visaTogglingCode: null, visaAskCode: null,
      visaSearch: '',
      // Status tab state
      statusLoading: false, statusError: null,
      statusRows: [],
      statusVehicles: [],
      statusAgency: [],
      statusFilter: 'all',
      statusPeopleById: {},
      statusDrawer: null,
    };
  }

  // Escape backs out one step: first the delete question, then the open form.
  // Ignored while a save is running.
  handleEscape() {
    var s = this.state;
    if (s.statusDrawer) { this.closeStatusDrawer(); return; }
    var open = s.personDrawer || s.busDrawer || s.settingsDrawer || s.drawer;
    if (!open || open.saving) return;
    if (s.personDrawer)        open.confirmingDelete ? this.cancelPersonDelete()   : this.closePersonDrawer();
    else if (s.busDrawer)      open.confirmingDelete ? this.cancelBusDelete()      : this.closeBusDrawer();
    else if (s.settingsDrawer) open.confirmingDelete ? this.cancelSettingsDelete() : this.closeSettingsDrawer();
    else                       open.confirmingDelete ? this.cancelDelete()         : this.closeDrawer();
  }

  componentDidMount() {
    this.hydrateSession();
    var self = this;
    this.escHandler = function (ev) { if (ev.key === 'Escape') self.handleEscape(); };
    document.addEventListener('keydown', this.escHandler);
    // Session countdown + expiry tick
    this.sessTimer = setInterval(function () { self.tickSession(); }, 60000);
    // Sink status subscription for the offline overlay
    if (typeof Sink !== 'undefined' && Sink.onStatus) {
      this.statusOff = Sink.onStatus(function (st) {
        var offline = (st === 'offline');
        self.setState({
          error: offline ? 'offline' : null,
          errorMessage: offline ? 'النت فصل — لا تقدر تعدّل لحد ما يرجع.' : '',
        });
      });
    }
    if (this.state.mgrSession) {
      this.loadRefData();
      this.loadForTab(this.state.tab);
    }
    // Poll active tabs every 30s so manager sees live gate activity
    this.pollTimer = setInterval(function () {
      if (!self.state.mgrSession) return;
      if (self.state.tab === 'status') self.loadStatus();
      if (self.state.tab === 'events' && !self.state.drawer) self.loadEvents();
    }, 30000);
  }

  componentDidUpdate(_prevProps, prevState) {
    // On first login
    if (!prevState.mgrSession && this.state.mgrSession) {
      this.loadRefData();
      this.loadForTab(this.state.tab);
    }
    // On tab entry
    if (prevState.tab !== this.state.tab && this.state.mgrSession) {
      this.loadForTab(this.state.tab);
    }
  }

  loadForTab(tab) {
    if (tab === 'status')   this.loadStatus();
    if (tab === 'events')   this.loadEventsTab();
    if (tab === 'people')   this.loadPeople();
    if (tab === 'buses')    this.loadBuses();
    if (tab === 'settings') this.loadSettings();
    if (tab === 'visa')     this.loadVisaTab();
  }

  loadRefData() {
    var self = this;
    Sink.get('/rest/v1/roles?select=code,name_ar,level&order=level.asc,code.asc').then(function (rows) {
      self.setState({ rolesList: rows || [] });
    }).catch(function () {});
    Sink.get('/rest/v1/buses?select=id,code,name_ar&deleted_at=is.null&order=name_ar.asc').then(function (rows) {
      self.setState({ busesList: rows || [] });
    }).catch(function () {});
  }

  // ===== PEOPLE TAB =====

  loadPeople() {
    var self = this;
    this.setState({ peopleLoading: true, peopleError: null });
    Sink.get('/rest/v1/people?select=id,code,name_ar,job_ar,kind,role_code,shift,bus_id,phone,stopped_at,is_pending_hr,pin_hash,deleted_at&deleted_at=is.null&order=kind.asc,name_ar.asc').then(function (rows) {
      self.setState({ people: rows || [], peopleLoading: false });
    }).catch(function (e) {
      self.setState({ peopleLoading: false, peopleError: (e && e.message) || 'فشل التحميل' });
    });
  }

  openPersonEdit(row) {
    this.setState({
      personDrawer: {
        mode: 'edit',
        row: row,
        inputs: {
          name_ar:   row.name_ar || '',
          job_ar:    row.job_ar  || '',
          kind:      row.kind    || 'employee',
          role_code: row.role_code || '',
          shift:     row.shift   || '',
          bus_id:    row.bus_id  || '',
          phone:     row.phone   || '',
        },
        pinInput: '',
        showPinField: false,
        formError: '',
        saving: false,
        confirmingDelete: false,
      }
    });
  }

  openPersonCreate() {
    this.setState({
      personDrawer: {
        mode: 'create',
        row: null,
        inputs: {
          code: '',
          name_ar: '',
          job_ar: '',
          kind: 'employee',
          role_code: '',
          shift: '',
          bus_id: '',
          phone: '',
        },
        pinInput: '',
        showPinField: false,
        formError: '',
        saving: false,
        confirmingDelete: false,
      }
    });
  }

  closePersonDrawer() { this.setState({ personDrawer: null }); }

  patchPersonDrawer(patch) {
    if (!this.state.personDrawer) return;
    this.setState({ personDrawer: Object.assign({}, this.state.personDrawer, patch) });
  }
  patchPersonInputs(patch) {
    if (!this.state.personDrawer) return;
    var pd = this.state.personDrawer;
    this.setState({ personDrawer: Object.assign({}, pd, { inputs: Object.assign({}, pd.inputs, patch) }) });
  }

  savePerson() {
    var pd = this.state.personDrawer, self = this;
    if (!pd) return;
    var i = pd.inputs;
    // Validate
    if (!i.name_ar || !i.name_ar.trim()) { this.patchPersonDrawer({ formError: 'لازم تكتب الاسم' }); return; }
    if (pd.mode === 'create') {
      if (!i.code || !i.code.trim()) { this.patchPersonDrawer({ formError: 'لازم تكتب الكود (مثلاً E-0042)' }); return; }
    }
    // A partial PIN used to be dropped silently while the form closed as saved.
    if ((pd.mode === 'create' || pd.showPinField) && pd.pinInput && pd.pinInput.length !== 5) {
      this.patchPersonDrawer({ formError: 'الـ PIN لازم يكون 5 أرقام' }); return;
    }
    // Clean empty strings → null for FK/enum fields
    var clean = {
      name_ar:   i.name_ar.trim(),
      job_ar:    i.job_ar  ? i.job_ar.trim() : null,
      kind:      i.kind    || 'employee',
      role_code: i.role_code || null,
      shift:     i.shift   || null,
      bus_id:    i.bus_id  || null,
      phone:     i.phone   ? i.phone.trim() : null,
    };

    this.patchPersonDrawer({ saving: true, formError: '' });

    var done = function () {
      self.extendSession();
      self.closePersonDrawer();
      self.loadPeople();
    };
    var fail = function (e) {
      self.patchPersonDrawer({ saving: false, formError: 'فشل الحفظ: ' + saveErrText(e) });
    };

    if (pd.mode === 'edit') {
      var oldBus = pd.row.bus_id || null;
      var newBus = clean.bus_id;
      Sink.update('people', 'id=eq.' + pd.row.id, clean).then(function () {
        // PIN change if the manager typed a new PIN
        if (pd.showPinField && pd.pinInput && pd.pinInput.length === 5) {
          return Sink.rpc('manager_set_person_pin', { person_code: pd.row.code, pin_plain: pd.pinInput });
        }
      }).then(function () {
        // Sync bus_riders if the bus_id changed
        if (oldBus === newBus) return null;
        return self.syncBusRider(pd.row.id, newBus);
      }).then(done).catch(fail);
    } else {
      clean.code = i.code.trim();
      var createdId = null;
      Sink.insert('people', clean).then(function (row) {
        createdId = row && row.id;
        if (pd.pinInput && pd.pinInput.length === 5) {
          return Sink.rpc('manager_set_person_pin', { person_code: clean.code, pin_plain: pd.pinInput });
        }
      }).then(function () {
        // On create, seed a bus_riders row if a bus was picked
        if (!clean.bus_id || !createdId) return null;
        return Sink.upsert('bus_riders', {
          bus_id: clean.bus_id,
          person_id: createdId,
          since: cairoToday(),
          until: null,
        }, 'bus_id,person_id,since');
      }).then(done).catch(fail);
    }
  }

  // Close any active bus_riders row for this person (until := now()),
  // then insert a fresh active row pointing at newBus (unless newBus is null).
  // Returns a Promise that resolves when both ops finish.
  syncBusRider(personId, newBusId) {
    // Step 1: close the current active row, whatever its bus.
    var closeOp = Sink.update('bus_riders', 'person_id=eq.' + personId + '&until=is.null', {
      until: cairoToday(),
    }, { allowEmpty: true }); // no active row is fine: the person had no bus
    if (!newBusId) return closeOp;
    // Step 2: insert the new active row.
    return closeOp.then(function () {
      // upsert on the PK so same-day reassignments overwrite the row we just
      // closed (its since=today, until=today) instead of 409'ing.
      return Sink.upsert('bus_riders', {
        bus_id: newBusId,
        person_id: personId,
        since: cairoToday(),
        until: null,
      }, 'bus_id,person_id,since');
    });
  }

  togglePersonStopped() {
    var pd = this.state.personDrawer, self = this;
    if (!pd || pd.mode !== 'edit') return;
    var newVal = pd.row.stopped_at ? null : cairoToday();
    this.patchPersonDrawer({ saving: true, formError: '' });
    Sink.update('people', 'id=eq.' + pd.row.id, { stopped_at: newVal }).then(function () {
      self.extendSession();
      self.closePersonDrawer();
      self.loadPeople();
    }).catch(function (e) {
      self.patchPersonDrawer({ saving: false, formError: 'فشل: ' + saveErrText(e) });
    });
  }

  confirmPersonDelete() { this.patchPersonDrawer({ confirmingDelete: true }); this.showDeleteConfirm(); }
  cancelPersonDelete()  { this.patchPersonDrawer({ confirmingDelete: false }); }

  // The question opens at the bottom of a long form, so bring it into view.
  showDeleteConfirm() {
    setTimeout(function () {
      var el = document.querySelector('[data-delete-confirm]');
      if (el) el.scrollIntoView({ block: 'center' });
    }, 0);
  }

  // ===== BUSES TAB =====

  loadBuses() {
    var self = this;
    this.setState({ busesLoading: true, busesError: null });
    Sink.get('/rest/v1/buses?select=*&deleted_at=is.null&order=name_ar.asc').then(function (rows) {
      self.setState({ buses: rows || [], busesLoading: false });
    }).catch(function (e) {
      self.setState({ busesLoading: false, busesError: (e && e.message) || 'فشل التحميل' });
    });
  }

  openBusEdit(row) {
    this.setState({
      busDrawer: {
        mode: 'edit',
        row: row,
        inputs: {
          name_ar:            row.name_ar || '',
          origin:             row.origin  || '',
          shift:              row.shift   || '',
          driver_name:        row.driver_name || '',
          driver_phone:       row.driver_phone || '',
          daily_fare_egp:     row.daily_fare_egp != null ? String(row.daily_fare_egp) : '',
          roster_status:      row.roster_status || 'pending',
          due_offset_min:     row.due_offset_min != null ? String(row.due_offset_min) : '-15',
          grace_min:          row.grace_min != null ? String(row.grace_min) : '5',
          is_self_transport:  !!row.is_self_transport,
          is_stay_at_factory: !!row.is_stay_at_factory,
          admin_note:         row.admin_note || '',
        },
        formError: '', saving: false, confirmingDelete: false,
      }
    });
  }

  openBusCreate() {
    this.setState({
      busDrawer: {
        mode: 'create',
        row: null,
        inputs: {
          code: '', name_ar: '', origin: '', shift: '',
          driver_name: '', driver_phone: '',
          daily_fare_egp: '', roster_status: 'pending',
          due_offset_min: '-15', grace_min: '5',
          is_self_transport: false, is_stay_at_factory: false,
          admin_note: '',
        },
        formError: '', saving: false, confirmingDelete: false,
      }
    });
  }

  closeBusDrawer() { this.setState({ busDrawer: null }); }

  patchBusDrawer(patch) {
    if (!this.state.busDrawer) return;
    this.setState({ busDrawer: Object.assign({}, this.state.busDrawer, patch) });
  }
  patchBusInputs(patch) {
    if (!this.state.busDrawer) return;
    var bd = this.state.busDrawer;
    this.setState({ busDrawer: Object.assign({}, bd, { inputs: Object.assign({}, bd.inputs, patch) }) });
  }

  saveBus() {
    var bd = this.state.busDrawer, self = this;
    if (!bd) return;
    var i = bd.inputs;
    if (!i.name_ar || !i.name_ar.trim()) { this.patchBusDrawer({ formError: 'لازم تكتب اسم العربية' }); return; }
    if (bd.mode === 'create' && (!i.code || !i.code.trim())) {
      this.patchBusDrawer({ formError: 'لازم تكتب الكود (مثلاً BUS-RUBI)' }); return;
    }
    var numOrNull = function (v) { if (v === '' || v == null) return null; var n = Number(v); return isNaN(n) ? null : n; };
    var clean = {
      name_ar:            i.name_ar.trim(),
      origin:             i.origin ? i.origin.trim() : null,
      shift:              i.shift || null,
      driver_name:        i.driver_name ? i.driver_name.trim() : null,
      driver_phone:       i.driver_phone ? i.driver_phone.trim() : null,
      daily_fare_egp:     numOrNull(i.daily_fare_egp),
      roster_status:      i.roster_status || 'pending',
      due_offset_min:     numOrNull(i.due_offset_min) || 0,
      grace_min:          numOrNull(i.grace_min) || 0,
      is_self_transport:  !!i.is_self_transport,
      is_stay_at_factory: !!i.is_stay_at_factory,
      admin_note:         i.admin_note ? i.admin_note.trim() : null,
    };
    this.patchBusDrawer({ saving: true, formError: '' });
    var done = function () { self.extendSession(); self.closeBusDrawer(); self.loadBuses(); self.loadRefData(); };
    var fail = function (e) { self.patchBusDrawer({ saving: false, formError: 'فشل الحفظ: ' + saveErrText(e) }); };

    if (bd.mode === 'edit') {
      Sink.update('buses', 'id=eq.' + bd.row.id, clean).then(done).catch(fail);
    } else {
      clean.code = i.code.trim();
      Sink.insert('buses', clean).then(done).catch(fail);
    }
  }

  confirmBusDelete() { this.patchBusDrawer({ confirmingDelete: true }); this.showDeleteConfirm(); }
  cancelBusDelete()  { this.patchBusDrawer({ confirmingDelete: false }); }
  softDeleteBus() {
    var bd = this.state.busDrawer, self = this;
    if (!bd || bd.mode !== 'edit') return;
    this.patchBusDrawer({ saving: true, formError: '' });
    Sink.update('buses', 'id=eq.' + bd.row.id, { deleted_at: new Date().toISOString() }).then(function () {
      self.extendSession(); self.closeBusDrawer(); self.loadBuses(); self.loadRefData();
    }).catch(function (e) {
      self.patchBusDrawer({ saving: false, formError: 'فشل المسح: ' + saveErrText(e) });
    });
  }

  // ===== SETTINGS TAB =====

  loadSettings() {
    var self = this;
    this.setState({ settingsLoading: true, settingsError: null });
    var fetches = SIMPLE_REF.map(function (ref) {
      return Sink.get('/rest/v1/' + ref.table + '?select=code,name_ar,sort_order&deleted_at=is.null&order=sort_order.asc');
    });
    fetches.push(Sink.get('/rest/v1/enum_options?select=category,code,name_ar,sort_order&deleted_at=is.null&order=category.asc,sort_order.asc'));
    fetches.push(Sink.get('/rest/v1/app_settings?select=key,value,kind,description_ar&order=key.asc'));
    Promise.all(fetches).then(function (results) {
      var data = {};
      SIMPLE_REF.forEach(function (ref, i) { data[ref.table] = results[i] || []; });
      data.enum_options = results[SIMPLE_REF.length]     || [];
      data.app_settings = results[SIMPLE_REF.length + 1] || [];
      self.setState({ settingsData: data, settingsLoading: false });
    }).catch(function (e) {
      self.setState({ settingsLoading: false, settingsError: (e && e.message) || 'فشل التحميل' });
    });
  }

  openSettingsEdit(kind, table, row) {
    this.setState({
      settingsDrawer: {
        kind: kind, table: table, row: row,
        inputs: kind === 'simple'  ? { code: row.code || '', name_ar: row.name_ar || '' }
              : kind === 'enum'    ? { category: row.category, code: row.code || '', name_ar: row.name_ar || '' }
              : /* setting */        { key: row.key, value: row.value, description_ar: row.description_ar || '', kind: row.kind },
        saving: false, error: '', confirmingDelete: false,
      }
    });
  }

  openSettingsCreate(kind, table, extras) {
    this.setState({
      settingsDrawer: {
        kind: kind, table: table, row: null,
        inputs: kind === 'simple' ? { code: '', name_ar: '' }
              : kind === 'enum'   ? { category: (extras && extras.category) || '', code: '', name_ar: '' }
              : { key: '', value: '', description_ar: '', kind: 'text' },
        saving: false, error: '', confirmingDelete: false,
      }
    });
  }

  closeSettingsDrawer() { this.setState({ settingsDrawer: null }); }

  patchSettingsDrawer(patch) {
    if (!this.state.settingsDrawer) return;
    this.setState({ settingsDrawer: Object.assign({}, this.state.settingsDrawer, patch) });
  }
  patchSettingsInputs(patch) {
    if (!this.state.settingsDrawer) return;
    var sd = this.state.settingsDrawer;
    this.setState({ settingsDrawer: Object.assign({}, sd, { inputs: Object.assign({}, sd.inputs, patch) }) });
  }

  saveSettings() {
    var sd = this.state.settingsDrawer, self = this;
    if (!sd) return;
    var i = sd.inputs;
    // Validate per kind
    if (sd.kind === 'simple' || sd.kind === 'enum') {
      if (!i.code || !i.code.trim()) { this.patchSettingsDrawer({ error: 'لازم تكتب الكود' }); return; }
      if (!i.name_ar || !i.name_ar.trim()) { this.patchSettingsDrawer({ error: 'لازم تكتب الاسم' }); return; }
    } else { // setting
      var parsed = parseSettingValue(sd.row.key, sd.row.kind, i.value);
      if (parsed.error) { this.patchSettingsDrawer({ error: parsed.error }); return; }
    }
    this.patchSettingsDrawer({ saving: true, error: '' });

    var done = function () { self.extendSession(); self.closeSettingsDrawer(); self.loadSettings(); };
    var fail = function (e) { self.patchSettingsDrawer({ saving: false, error: 'فشل الحفظ: ' + saveErrText(e) }); };

    if (sd.kind === 'simple') {
      var clean = { code: i.code.trim(), name_ar: i.name_ar.trim() };
      if (sd.row) Sink.update(sd.table, 'code=eq.' + encodeURIComponent(sd.row.code), { name_ar: clean.name_ar }).then(done).catch(fail);
      else {
        clean.sort_order = nextSortOrder(this.state.settingsData[sd.table]);
        this.insertOrRestore(sd.table, 'code=eq.' + encodeURIComponent(clean.code), clean).then(done).catch(fail);
      }
    } else if (sd.kind === 'enum') {
      var cleanE = { category: i.category, code: i.code.trim(), name_ar: i.name_ar.trim() };
      if (sd.row) Sink.update('enum_options', 'category=eq.' + encodeURIComponent(sd.row.category) + '&code=eq.' + encodeURIComponent(sd.row.code), { name_ar: cleanE.name_ar }).then(done).catch(fail);
      else {
        cleanE.sort_order = nextSortOrder((this.state.settingsData.enum_options || []).filter(function (r) { return r.category === cleanE.category; }));
        this.insertOrRestore('enum_options', 'category=eq.' + encodeURIComponent(cleanE.category) + '&code=eq.' + encodeURIComponent(cleanE.code), cleanE).then(done).catch(fail);
      }
    } else { // setting — edit only, no create
      Sink.update('app_settings', 'key=eq.' + encodeURIComponent(sd.row.key), { value: parsed.value, description_ar: i.description_ar || null }).then(done).catch(fail);
    }
  }

  // Deleting a reference item is soft, so its code stays taken. Adding the same
  // code again brings the deleted item back with the new name. A live item is
  // never touched: the restore only matches rows with deleted_at set.
  insertOrRestore(table, filter, row) {
    return Sink.insert(table, row).catch(function (e) {
      if (!isDuplicateCode(e)) throw e;
      return Sink.update(table, filter + '&deleted_at=not.is.null', {
        name_ar: row.name_ar, sort_order: row.sort_order, deleted_at: null,
      }).catch(function (e2) { throw (e2 && e2.noRows) ? e : e2; });
    });
  }

  confirmSettingsDelete() { this.patchSettingsDrawer({ confirmingDelete: true }); this.showDeleteConfirm(); }
  cancelSettingsDelete()  { this.patchSettingsDrawer({ confirmingDelete: false }); }

  softDeleteSettings() {
    var sd = this.state.settingsDrawer, self = this;
    if (!sd || !sd.row) return;
    this.patchSettingsDrawer({ saving: true, error: '' });
    var done = function () { self.extendSession(); self.closeSettingsDrawer(); self.loadSettings(); };
    var fail = function (e) { self.patchSettingsDrawer({ saving: false, error: 'فشل المسح: ' + saveErrText(e) }); };
    var patch = { deleted_at: new Date().toISOString() };
    if (sd.kind === 'simple') {
      Sink.update(sd.table, 'code=eq.' + encodeURIComponent(sd.row.code), patch).then(done).catch(fail);
    } else if (sd.kind === 'enum') {
      Sink.update('enum_options', 'category=eq.' + encodeURIComponent(sd.row.category) + '&code=eq.' + encodeURIComponent(sd.row.code), patch).then(done).catch(fail);
    }
    // app_settings has no deleted_at — don't expose delete for settings.
  }

  // ===== STATUS TAB =====

  openStatusDrawer(statusRow) {
    this.setState({ statusDrawer: statusRow });
  }
  closeStatusDrawer() { this.setState({ statusDrawer: null }); }

  loadStatus() {
    var self = this;
    this.setState({ statusLoading: true, statusError: null });
    Promise.all([
      Sink.get('/rest/v1/current_worker_status?select=id,code,name_ar,job_ar,kind,bus_name_ar,bus_code,status,since&order=name_ar.asc'),
      Sink.get('/rest/v1/people?select=id,code,name_ar,job_ar,kind,role_code,shift,bus_id,phone,stopped_at,is_pending_hr,pin_hash,deleted_at&deleted_at=is.null&order=name_ar.asc'),
      Sink.get('/rest/v1/v_vehicles_inside?order=at_server.asc'),
      Sink.get('/rest/v1/v_agency_now?order=name_ar.asc'),
    ]).then(function (results) {
      var byId = {};
      (results[1] || []).forEach(function (p) { byId[p.id] = p; });
      self.setState({ statusRows: results[0] || [], statusPeopleById: byId, statusVehicles: results[2] || [], statusAgency: results[3] || [], statusLoading: false });
    }).catch(function (e) {
      self.setState({ statusLoading: false, statusError: (e && e.message) || 'فشل التحميل' });
    });
  }

  // ===== VISA-EXEMPT TAB =====

  loadVisaTab() {
    var self = this;
    this.setState({ visaLoading: true, visaError: null });
    Promise.all([
      Sink.get('/rest/v1/people?select=code,name_ar,job_ar,kind&deleted_at=is.null&kind=not.in.(guard,agency)&order=kind.asc,name_ar.asc'),
      Sink.get('/rest/v1/visa_exemptions?select=person_code'),
    ]).then(function (results) {
      var people = results[0] || [];
      var exemptCodes = (results[1] || []).map(function (r) { return r.person_code; });
      self.setState({ visaLoading: false, visaPeople: people, visaExemptCodes: exemptCodes });
    }).catch(function (e) {
      self.setState({ visaLoading: false, visaError: (e && e.message) || 'فشل التحميل' });
    });
  }

  toggleVisaExempt(code) {
    var self = this;
    var current = this.state.visaExemptCodes.slice();
    var idx = current.indexOf(code);
    var isExempt = idx >= 0;
    // Optimistic update
    if (isExempt) current.splice(idx, 1); else current.push(code);
    this.setState({ visaExemptCodes: current, visaTogglingCode: code, visaAskCode: null, visaError: null });
    var op = isExempt
      ? Sink.remove('visa_exemptions', 'person_code=eq.' + encodeURIComponent(code))
      : Sink.insert('visa_exemptions', { person_code: code });
    op.then(function () {
      self.extendSession();
      self.setState({ visaTogglingCode: null });
    }).catch(function (e) {
      // Revert optimistic update
      var reverted = self.state.visaExemptCodes.slice();
      var ri = reverted.indexOf(code);
      if (isExempt && ri < 0) reverted.push(code);
      else if (!isExempt && ri >= 0) reverted.splice(ri, 1);
      self.setState({ visaExemptCodes: reverted, visaTogglingCode: null, visaError: 'فشل: ' + ((e && e.message) || '') });
    });
  }

  softDeletePerson() {
    var pd = this.state.personDrawer, self = this;
    if (!pd || pd.mode !== 'edit') return;
    this.patchPersonDrawer({ saving: true, formError: '' });
    Sink.update('people', 'id=eq.' + pd.row.id, { deleted_at: new Date().toISOString() }).then(function () {
      // Close the bus assignment too, or the bus keeps expecting this rider.
      return self.syncBusRider(pd.row.id, null);
    }).then(function () {
      self.extendSession();
      self.closePersonDrawer();
      self.loadPeople();
    }).catch(function (e) {
      self.patchPersonDrawer({ saving: false, formError: 'فشل المسح: ' + saveErrText(e) });
    });
  }

  loadEventsTab() {
    this.loadEvents();
  }

  loadEvents() {
    var self = this;
    var day = this.state.eventsDate, b = cairoDayBoundsUTC(day);
    // A slow answer for a day the manager has already left must not replace the list.
    var stale = function () { return self.state.eventsDate !== day; };
    this.setState({ eventsLoading: true, eventsError: null });
    var url = '/rest/v1/events?select=id,code,at_server,at_device,by_person_id,payload,narrative_ar,cancels_event_id'
            + '&at_server=gte.' + encodeURIComponent(b.startISO)
            + '&at_server=lt.'  + encodeURIComponent(b.endISO)
            + '&order=at_server.desc';
    Sink.get(url).then(function (rows) {
      rows = rows || [];
      if (!rows.length) return rows;
      // An event can be cancelled on a later day, so look the cancellations up by
      // the id range of this day's events rather than by date.
      var ids = rows.map(function (r) { return r.id; });
      return Sink.get('/rest/v1/events?select=cancels_event_id'
        + '&cancels_event_id=gte.' + Math.min.apply(null, ids)
        + '&cancels_event_id=lte.' + Math.max.apply(null, ids)).then(function (cancels) {
        var gone = {};
        (cancels || []).forEach(function (c) { gone[c.cancels_event_id] = true; });
        return rows.map(function (r) { return Object.assign({}, r, { is_cancelled: !!gone[r.id] }); });
      });
    }).then(function (rows) {
      if (stale()) return;
      self.setState({ events: rows, eventsLoading: false });
    }).catch(function (e) {
      if (stale()) return;
      self.setState({ eventsLoading: false, eventsError: (e && e.message) || 'فشل التحميل' });
    });
  }

  setEventsDate(ymd) {
    if (!ymd || ymd === this.state.eventsDate) return;
    this.setState({ eventsDate: ymd, events: [], eventsLoading: true }, this.loadEvents);
  }

  extendSession() {
    try { Sink.rpc && Sink.rpc('app_extend', {}); } catch (e) {}
  }

  openDrawer(row) {
    this.setState({
      drawer: {
        row: row,
        narrInput: row.narrative_ar || '',
        formError: '',
        confirmingDelete: false,
        saving: false,
      }
    });
  }

  closeDrawer() { this.setState({ drawer: null }); }

  patchDrawer(patch) {
    if (!this.state.drawer) return;
    this.setState({ drawer: Object.assign({}, this.state.drawer, patch) });
  }

  saveDrawer() {
    var d = this.state.drawer, self = this;
    if (!d) return;
    this.patchDrawer({ saving: true, formError: '' });
    Sink.update('events', 'id=eq.' + d.row.id, {
      narrative_ar: d.narrInput || null,
    }).then(function () {
      self.extendSession();
      self.closeDrawer();
      self.loadEvents();
    }).catch(function (e) {
      self.patchDrawer({ saving: false, formError: 'الحفظ فشل: ' + saveErrText(e) });
    });
  }

  confirmDelete() { this.patchDrawer({ confirmingDelete: true }); }
  cancelDelete()  { this.patchDrawer({ confirmingDelete: false }); }

  hardDelete() {
    var d = this.state.drawer, self = this;
    if (!d || !d.row) return;
    this.patchDrawer({ saving: true, formError: '' });
    Sink.remove('events', 'id=eq.' + d.row.id).then(function () {
      self.extendSession();
      self.closeDrawer();
      self.loadEvents();
    }).catch(function (e) {
      self.patchDrawer({ saving: false, formError: 'المسح فشل: ' + saveErrText(e) });
    });
  }

  componentWillUnmount() {
    if (this.escHandler) document.removeEventListener('keydown', this.escHandler);
    if (this.sessTimer) clearInterval(this.sessTimer);
    if (this.pollTimer) clearInterval(this.pollTimer);
    if (this.statusOff) this.statusOff();
  }

  hydrateSession() {
    if (typeof Sink === 'undefined' || !Sink.currentSession) return;
    var s = Sink.currentSession();
    if (!s || s.appRole !== 'manager') return;
    if (s.expiresAt && new Date(s.expiresAt).getTime() <= Date.now()) {
      Sink.clearSession && Sink.clearSession();
      return;
    }
    this.setState({ mgrSession: { token: s.token, personId: s.personId, nameAr: s.nameAr, expiresAt: s.expiresAt } });
  }

  tickSession() {
    var m = this.state.mgrSession;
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
    var next = this.state.pinInput + d;
    this.setState({ pinInput: next, pinError: '' });
    if (next.length === 5) this.submitPin(next);
  }
  pinBack()  { this.setState({ pinInput: this.state.pinInput.slice(0, -1), pinError: '' }); }
  pinClear() { this.setState({ pinInput: '', pinError: '' }); }

  submitPin(pin) {
    var self = this;
    if (typeof Sink === 'undefined' || !Sink.validatePin) {
      this.setState({ pinError: 'الـ Sink مش محمّل' });
      return;
    }
    Sink.validatePin(pin).then(function (r) {
      if (!r || !r.ok) {
        self.setState({ pinInput: '', pinError: 'الرقم غلط · حاول تاني' });
        return;
      }
      if (r.appRole !== 'manager') {
        // Guard PIN typed into admin — delete orphan server session, reject.
        Sink.setSession && Sink.setSession(r);
        try { Sink.rpc && Sink.rpc('app_logout', {}); } catch (e) {}
        Sink.clearSession && Sink.clearSession();
        self.setState({ pinInput: '', pinError: 'الـ PIN ده مش للمدير' });
        return;
      }
      Sink.setSession && Sink.setSession(r);
      self.setState({
        pinInput: '', pinError: '',
        mgrSession: { token: r.token, personId: r.personId, nameAr: r.nameAr, expiresAt: r.expiresAt },
      });
    }).catch(function () {
      self.setState({ pinInput: '', pinError: 'مفيش اتصال · حاول تاني' });
    });
  }

  logoutManager() {
    if (typeof Sink !== 'undefined') {
      try { Sink.rpc && Sink.rpc('app_logout', {}); } catch (e) {}
      Sink.clearSession && Sink.clearSession();
    }
    this.setState({ mgrSession: null });
  }

  renderVals() {
    var s = this.state, self = this;
    var m = s.mgrSession;
    var isManager = !!m;
    var mgrText = 'دخول المدير';
    if (isManager) {
      var msLeft = new Date(m.expiresAt).getTime() - Date.now();
      var minsLeft = Math.max(0, Math.floor(msLeft / 60000));
      var h = Math.floor(minsLeft / 60), mn = minsLeft % 60;
      mgrText = m.nameAr + ' · خروج (' + (h > 0 ? h + 'س ' : '') + mn + 'د)';
    }
    var pinDots = [0,1,2,3,4].map(function (i) { return { bg: i < s.pinInput.length ? '#1B1B18' : 'transparent' }; });
    var pinKeys = ['1','2','3','4','5','6','7','8','9','C','0','←'].map(function (k) {
      return {
        label: k,
        press: function () {
          if (k === 'C') self.pinClear();
          else if (k === '←') self.pinBack();
          else self.pinDigit(k);
        }
      };
    });

    var tabs = TABS.map(function (t) {
      return {
        label: t.label,
        on: s.tab === t.id,
        bg: s.tab === t.id ? '#0E6B63' : '#FFFFFF',
        fg: s.tab === t.id ? '#FFFFFF' : '#3D3C38',
        pick: function () { self.setState({ tab: t.id, visaAskCode: null }); },
      };
    });

    var placeholderTitle = 'التبويب لسه مش جاهز';
    var placeholderBody = (function () {
      switch (s.tab) {
        case 'riders': return 'نقل الركاب بين العربيات. Batch 5E.';
        default: return '';
      }
    })();

    // ===== PEOPLE TAB =====
    var KIND_LABEL = {
      employee: 'عامل', manager: 'مدير', guard: 'أمن', engineer: 'مهندس',
      supervisor: 'مشرف', agency: 'براء', admin: 'موظف مكتب', cleaner: 'نظافة', other: 'باقي',
    };
    var busByCode = {}, busById = {};
    (s.busesList || []).forEach(function (b) { busByCode[b.code] = b; busById[b.id] = b; });
    var peopleFiltered = (s.people || []).filter(function (p) {
      if (s.peopleKind !== 'all' && p.kind !== s.peopleKind) return false;
      if (s.peopleSearch) {
        var q = normSearch(s.peopleSearch);
        if (!q) return true;
        var name = normSearch(p.name_ar), code = normSearch(p.code), job = normSearch(p.job_ar);
        if (name.indexOf(q) < 0 && code.indexOf(q) < 0 && job.indexOf(q) < 0) return false;
      }
      return true;
    });
    var roleName = {};
    (s.rolesList || []).forEach(function (x) { roleName[x.code] = x.name_ar; });
    var peopleRows = peopleFiltered.map(function (p) {
      var busName = p.bus_id && busById[p.bus_id] ? busById[p.bus_id].name_ar : '—';
      var status = [];
      if (p.stopped_at)    status.push('متوقف');
      if (p.is_pending_hr) status.push('مش معتمد من HR');
      return {
        id: p.id,
        name: p.name_ar,
        code: p.code,
        kindLabel: KIND_LABEL[p.kind] || p.kind,
        kindBg: p.kind === 'manager' ? '#F0E9F7' : p.kind === 'guard' ? '#E6EEF8' : '#EFEDE7',
        kindFg: p.kind === 'manager' ? '#5B2D86' : p.kind === 'guard' ? '#1D4E89' : '#3D3C38',
        role: p.job_ar || roleName[p.role_code] || p.role_code || '—',
        bus: busName,
        status: status.join(' · '),
        hasStatus: status.length > 0,
        hasPin: !!p.pin_hash,
        open: function () { self.openPersonEdit(p); },
      };
    });
    var peopleEmpty = !s.peopleLoading && peopleFiltered.length === 0;
    var peopleKindChips = [
      ['all',        'الكل'],
      ['employee',   'عمال'],
      ['cleaner',    'نظافة'],
      ['manager',    'مديرين'],
      ['guard',      'أمن'],
      ['engineer',   'مهندسين'],
      ['supervisor', 'مشرفين'],
      ['agency',     'البراء'],
      ['admin',      'مكتب'],
    ].map(function (p) {
      var id = p[0], label = p[1], on = s.peopleKind === id;
      return {
        label, on,
        bg: on ? '#0E6B63' : '#FFFFFF',
        fg: on ? '#FFFFFF' : '#3D3C38',
        border: on ? '#0E6B63' : '#D9D7D0',
        pick: function () { self.setState({ peopleKind: id }); },
      };
    });

    // Dropdown options for person drawer
    var kindOpts = Object.keys(KIND_LABEL).map(function (k) { return { value: k, label: KIND_LABEL[k] + ' (' + k + ')' }; });
    var roleOpts = [{ value: '', label: '— من غير دور —' }].concat(
      (s.rolesList || []).map(function (r) { return { value: r.code, label: r.code + ' · ' + r.name_ar }; })
    );
    var busOpts = [{ value: '', label: '— من غير عربية —' }].concat(
      (s.busesList || []).map(function (b) { return { value: b.id, label: b.name_ar + ' (' + b.code + ')' }; })
    );
    var shiftOpts = [
      { value: '',      label: '— من غير وردية —' },
      { value: 'plain', label: 'سادة' },
      { value: 'wafer', label: 'ويفر' },
    ];

    var pd = s.personDrawer;
    var personDrawerOpen = !!pd;
    var personIsEdit   = pd && pd.mode === 'edit';
    var personIsCreate = pd && pd.mode === 'create';
    var personTitle    = personIsCreate ? 'ضيف شخص جديد' : (pd ? 'تعديل ' + (pd.row && pd.row.name_ar || '') : '');
    var personStopLabel = pd && pd.row && pd.row.stopped_at ? 'رجّع للعمل' : 'وقّف الحضور';
    var personNotConfirmingDelete = !(pd && pd.confirmingDelete);
    // Toggle "show PIN field" affordance for edit mode (create always shows it inline)
    var showPinOnEdit = pd && pd.showPinField;

    // Events tab bindings — flat list (one day at a time via date picker)
    var filtered = s.eventsKind === 'all'
      ? s.events
      : s.events.filter(function (e) { return codeKind(e.code) === s.eventsKind; });
    var eventRows = filtered.map(function (e) {
      return {
        id: e.id,
        time: cairoTime(e.at_server),
        code: e.code,
        narrative: e.narrative_ar || '—',
        payloadPreview: previewPayload(e.payload),
        cancelled: !!e.is_cancelled,
        deco: e.is_cancelled ? 'line-through' : 'none',
        fade: e.is_cancelled ? '0.6' : '1',
        open: function () { self.openDrawer(e); },
      };
    });
    var eventsEmpty = !s.eventsLoading && filtered.length === 0;
    var isToday = s.eventsDate === cairoToday();
    var kindChips = [
      ['all',        'الكل'],
      ['attendance', 'حضور'],
      ['bus',        'عربيات'],
      ['visitor',    'زوار'],
      ['vehicle',    'نقل'],
      ['agency',     'البراء'],
      ['security',   'أمن'],
    ].map(function (p) {
      var id = p[0], label = p[1];
      var on = s.eventsKind === id;
      return {
        label, on,
        bg: on ? '#0E6B63' : '#FFFFFF',
        fg: on ? '#FFFFFF' : '#3D3C38',
        border: on ? '#0E6B63' : '#D9D7D0',
        pick: function () { self.setState({ eventsKind: id }); },
      };
    });

    var d = s.drawer;
    var drawerOpen = !!d;
    var drawerSaveLabel = d && d.saving ? 'بيحفظ…' : 'حفظ الملاحظة';
    var drawerDeleteLabel = d && d.saving ? 'بيمسح…' : 'امسح الحركة';

    return {
      needsLogin: !isManager, isManager,
      mgrIcon: '🔓',
      mgrText, mgrBg: '#E8F3EC', mgrFg: '#1F6A34',
      mgrAction: function () { self.logoutManager(); },
      pinDots, pinKeys, pinError: s.pinError,
      hasError: !!s.error, errorMessage: s.errorMessage,
      refresh: function () { try { window.location.reload(); } catch (e) {} },
      tabs,
      isStatus:   s.tab === 'status',
      isEvents:   s.tab === 'events',
      isPeople:   s.tab === 'people',
      isBuses:    s.tab === 'buses',
      isSettings: s.tab === 'settings',
      isVisa:     s.tab === 'visa',
      placeholderTitle, placeholderBody,
      // Events tab
      eventRows,
      eventsLoading: s.eventsLoading,
      eventsEmpty,
      eventsHasRows: filtered.length > 0,
      eventsError: s.eventsError || '',
      refreshEvents: function () { self.loadEvents(); },
      eventsDate: s.eventsDate,
      eventsDateLabel: formatCairoDayHeader(s.eventsDate),
      eventsDateChange: function (ev) { self.setEventsDate(ev.target.value); },
      eventsPrevDay: function () { self.setEventsDate(addDays(s.eventsDate, -1)); },
      eventsNextDay: function () { self.setEventsDate(addDays(s.eventsDate, +1)); },
      eventsToday: function () { self.setEventsDate(cairoToday()); },
      eventsIsToday: isToday,
      eventsNotToday: !isToday,
      kindChips,
      // Drawer — read-only header + narrative edit + delete
      drawerOpen,
      drawerClose: function () { self.closeDrawer(); },
      drawerCode: d ? d.row.code : '',
      drawerTime: d ? (cairoDay(d.row.at_server) + ' · ' + cairoTime(d.row.at_server)) : '',
      drawerPayloadView: d ? JSON.stringify(d.row.payload || {}, null, 2) : '',
      drawerNarr: d ? d.narrInput : '',
      drawerNarrChange: function (ev) { self.patchDrawer({ narrInput: ev.target.value }); },
      drawerError: d ? (d.formError || '') : '',
      drawerConfirmingDelete: d ? d.confirmingDelete : false,
      drawerNotConfirmingDelete: !(d && d.confirmingDelete),
      drawerSave: function () { self.saveDrawer(); },
      drawerAskDelete: function () { self.confirmDelete(); },
      drawerCancelDelete: function () { self.cancelDelete(); },
      drawerDoDelete: function () { self.hardDelete(); },
      drawerSaveLabel, drawerDeleteLabel,
      drawerCancelled: !!(d && d.row.is_cancelled),
      drawerCanDelete: !!(d && !d.row.is_cancelled),

      // ===== People tab bindings =====
      peopleRows,
      peopleLoading: s.peopleLoading,
      peopleEmpty,
      peopleHasRows: peopleRows.length > 0,
      peopleError: s.peopleError || '',
      peopleKindChips,
      peopleSearch: s.peopleSearch,
      peopleSearchChange: function (ev) { self.setState({ peopleSearch: ev.target.value }); },
      openPersonCreate: function () { self.openPersonCreate(); },

      personDrawerOpen, personIsEdit, personIsCreate, personTitle, personStopLabel,
      personNotConfirmingDelete, personConfirmingDelete: !personNotConfirmingDelete, showPinOnEdit,
      personClose: function () { self.closePersonDrawer(); },
      personCode: pd ? (pd.row ? pd.row.code : pd.inputs.code) : '',
      personCodeChange: function (ev) { self.patchPersonInputs({ code: ev.target.value }); },
      personName: pd ? pd.inputs.name_ar : '',
      personNameChange: function (ev) { self.patchPersonInputs({ name_ar: ev.target.value }); },
      personJob:  pd ? pd.inputs.job_ar : '',
      personJobChange: function (ev) { self.patchPersonInputs({ job_ar: ev.target.value }); },
      personKind: pd ? pd.inputs.kind : '',
      personKindChange: function (ev) { self.patchPersonInputs({ kind: ev.target.value }); },
      personRole: pd ? pd.inputs.role_code : '',
      personRoleChange: function (ev) { self.patchPersonInputs({ role_code: ev.target.value }); },
      personShift: pd ? pd.inputs.shift : '',
      personShiftChange: function (ev) { self.patchPersonInputs({ shift: ev.target.value }); },
      personBus:  pd ? pd.inputs.bus_id : '',
      personBusChange: function (ev) { self.patchPersonInputs({ bus_id: ev.target.value }); },
      personPhone: pd ? pd.inputs.phone : '',
      personPhoneChange: function (ev) { self.patchPersonInputs({ phone: ev.target.value }); },
      personPin: pd ? pd.pinInput : '',
      personPinChange: function (ev) { self.patchPersonDrawer({ pinInput: (ev.target.value || '').replace(/\D/g,'').slice(0,5) }); },
      personPinToggle: function () { self.patchPersonDrawer({ showPinField: !(pd && pd.showPinField), pinInput: '' }); },
      personError: pd ? (pd.formError || '') : '',
      personSaving: pd ? pd.saving : false,
      personSave:        function () { self.savePerson(); },
      personToggleStop:  function () { self.togglePersonStopped(); },
      personAskDelete:   function () { self.confirmPersonDelete(); },
      personCancelDelete:function () { self.cancelPersonDelete(); },
      personDoDelete:    function () { self.softDeletePerson(); },
      kindOpts, roleOpts, busOpts, shiftOpts,

      // ===== Buses tab bindings =====
      busesRows: (function () {
        var q = normSearch(s.busesSearch);
        return (s.buses || []).filter(function (b) {
          if (!q) return true;
          return normSearch(b.name_ar).indexOf(q) >= 0
              || normSearch(b.code).indexOf(q) >= 0
              || normSearch(b.origin).indexOf(q) >= 0
              || normSearch(b.driver_name).indexOf(q) >= 0;
        }).map(function (b) {
          var tags = [];
          if (b.is_stay_at_factory) tags.push('بيات في المصنع');
          else if (b.is_self_transport) tags.push('بييجي لوحده');
          if (b.roster_status === 'pending') tags.push('كشف ناقص');
          return {
            id: b.id,
            name: b.name_ar,
            code: b.code,
            origin: b.origin || '—',
            shift: b.shift === 'plain' ? 'سادة' : b.shift === 'wafer' ? 'ويفر' : '—',
            driver: b.driver_name || '—',
            tag: tags.join(' · '),
            hasTag: tags.length > 0,
            open: function () { self.openBusEdit(b); },
          };
        });
      })(),
      busesLoading: s.busesLoading,
      busesEmpty: !s.busesLoading && (s.buses || []).length === 0,
      busesError: s.busesError || '',
      busesSearch: s.busesSearch,
      busesSearchChange: function (ev) { self.setState({ busesSearch: ev.target.value }); },
      openBusCreate: function () { self.openBusCreate(); },

      // Bus drawer
      busDrawerOpen: !!s.busDrawer,
      busIsEdit:   s.busDrawer && s.busDrawer.mode === 'edit',
      busIsCreate: s.busDrawer && s.busDrawer.mode === 'create',
      busTitle:    s.busDrawer ? (s.busDrawer.mode === 'create' ? 'ضيف عربية جديدة' : 'تعديل ' + (s.busDrawer.row && s.busDrawer.row.name_ar || '')) : '',
      busClose:    function () { self.closeBusDrawer(); },
      busCode:     s.busDrawer ? (s.busDrawer.row ? s.busDrawer.row.code : s.busDrawer.inputs.code) : '',
      busCodeChange: function (ev) { self.patchBusInputs({ code: ev.target.value }); },
      busName:     s.busDrawer ? s.busDrawer.inputs.name_ar : '',
      busNameChange: function (ev) { self.patchBusInputs({ name_ar: ev.target.value }); },
      busOrigin:   s.busDrawer ? s.busDrawer.inputs.origin : '',
      busOriginChange: function (ev) { self.patchBusInputs({ origin: ev.target.value }); },
      busShift:    s.busDrawer ? s.busDrawer.inputs.shift : '',
      busShiftChange: function (ev) { self.patchBusInputs({ shift: ev.target.value }); },
      busDriver:   s.busDrawer ? s.busDrawer.inputs.driver_name : '',
      busDriverChange: function (ev) { self.patchBusInputs({ driver_name: ev.target.value }); },
      busDriverPhone: s.busDrawer ? s.busDrawer.inputs.driver_phone : '',
      busDriverPhoneChange: function (ev) { self.patchBusInputs({ driver_phone: ev.target.value }); },
      busFare:     s.busDrawer ? s.busDrawer.inputs.daily_fare_egp : '',
      busFareChange: function (ev) { self.patchBusInputs({ daily_fare_egp: ev.target.value }); },
      busRoster:   s.busDrawer ? s.busDrawer.inputs.roster_status : '',
      busRosterChange: function (ev) { self.patchBusInputs({ roster_status: ev.target.value }); },
      busDueOffset: s.busDrawer ? s.busDrawer.inputs.due_offset_min : '',
      busDueOffsetChange: function (ev) { self.patchBusInputs({ due_offset_min: ev.target.value }); },
      busGrace:    s.busDrawer ? s.busDrawer.inputs.grace_min : '',
      busGraceChange: function (ev) { self.patchBusInputs({ grace_min: ev.target.value }); },
      busSelf:     s.busDrawer ? !!s.busDrawer.inputs.is_self_transport : false,
      busSelfChange: function (ev) { self.patchBusInputs({ is_self_transport: !!ev.target.checked }); },
      busStay:     s.busDrawer ? !!s.busDrawer.inputs.is_stay_at_factory : false,
      busStayChange: function (ev) { self.patchBusInputs({ is_stay_at_factory: !!ev.target.checked }); },
      busNote:     s.busDrawer ? s.busDrawer.inputs.admin_note : '',
      busNoteChange: function (ev) { self.patchBusInputs({ admin_note: ev.target.value }); },
      busError:    s.busDrawer ? (s.busDrawer.formError || '') : '',
      busSaving:   s.busDrawer ? s.busDrawer.saving : false,
      busSave:     function () { self.saveBus(); },
      busAskDelete: function () { self.confirmBusDelete(); },
      busCancelDelete: function () { self.cancelBusDelete(); },
      busDoDelete:  function () { self.softDeleteBus(); },
      busConfirmingDelete: s.busDrawer ? !!s.busDrawer.confirmingDelete : false,
      busNotConfirmingDelete: !(s.busDrawer && s.busDrawer.confirmingDelete),
      rosterOpts: [
        { value: 'pending',  label: 'ناقص (pending)' },
        { value: 'complete', label: 'مكتمل (complete)' },
      ],

      // ===== Settings tab bindings =====
      settingsLoading: s.settingsLoading,
      settingsError:   s.settingsError || '',
      settingsSections: SIMPLE_REF.map(function (ref) {
        var rows = (s.settingsData[ref.table] || []).map(function (r) {
          return { code: r.code, name_ar: r.name_ar, open: function () { self.openSettingsEdit('simple', ref.table, r); } };
        });
        return {
          title: ref.titleAr,
          count: String(rows.length),
          rows: rows,
          add:   function () { self.openSettingsCreate('simple', ref.table, null); },
        };
      }),
      enumSections: ENUM_CATEGORIES.map(function (cat) {
        var rows = (s.settingsData.enum_options || [])
          .filter(function (r) { return r.category === cat.category; })
          .map(function (r) {
            return { code: r.code, name_ar: r.name_ar, open: function () { self.openSettingsEdit('enum', 'enum_options', r); } };
          });
        return {
          title: cat.titleAr,
          count: String(rows.length),
          rows: rows,
          add: function () { self.openSettingsCreate('enum', 'enum_options', { category: cat.category }); },
        };
      }),
      settingsRows: (s.settingsData.app_settings || []).filter(function (r) { return r.key !== 'visa_exempt_people'; }).map(function (r) {
        return {
          key: r.key,
          value: r.value,
          kind: r.kind,
          description: r.description_ar || '',
          open: function () { self.openSettingsEdit('setting', 'app_settings', r); },
        };
      }),

      // Shared settings drawer bindings
      settingsDrawerOpen: !!s.settingsDrawer,
      settingsIsSimple:   !!(s.settingsDrawer && s.settingsDrawer.kind === 'simple'),
      settingsIsEnum:     !!(s.settingsDrawer && s.settingsDrawer.kind === 'enum'),
      settingsIsSetting:  !!(s.settingsDrawer && s.settingsDrawer.kind === 'setting'),
      settingsIsEdit:     !!(s.settingsDrawer && s.settingsDrawer.row),
      settingsIsCreate:   !!(s.settingsDrawer && !s.settingsDrawer.row),
      settingsCanDelete:  !!(s.settingsDrawer && s.settingsDrawer.row && s.settingsDrawer.kind !== 'setting'),
      settingsTitle: s.settingsDrawer
        ? (s.settingsDrawer.row ? 'تعديل' : 'إضافة جديدة') + ' · ' + (
            s.settingsDrawer.kind === 'setting'
              ? (s.settingsDrawer.row && s.settingsDrawer.row.key) || ''
              : (SIMPLE_REF.find(function (x) { return x.table === s.settingsDrawer.table; }) || ENUM_CATEGORIES.find(function (x) { return x.category === (s.settingsDrawer.inputs && s.settingsDrawer.inputs.category); }) || {}).titleAr || ''
          )
        : '',
      settingsClose: function () { self.closeSettingsDrawer(); },
      settingsCode: s.settingsDrawer ? (s.settingsDrawer.inputs.code || '') : '',
      settingsCodeChange: function (ev) { self.patchSettingsInputs({ code: ev.target.value }); },
      settingsName: s.settingsDrawer ? (s.settingsDrawer.inputs.name_ar || '') : '',
      settingsNameChange: function (ev) { self.patchSettingsInputs({ name_ar: ev.target.value }); },
      settingsCategory: s.settingsDrawer ? (s.settingsDrawer.inputs.category || '') : '',
      settingsKey: s.settingsDrawer ? (s.settingsDrawer.inputs.key || '') : '',
      settingsValue: s.settingsDrawer ? (s.settingsDrawer.inputs.value || '') : '',
      settingsValueChange: function (ev) { self.patchSettingsInputs({ value: ev.target.value }); },
      settingsDesc: s.settingsDrawer ? (s.settingsDrawer.inputs.description_ar || '') : '',
      settingsDescChange: function (ev) { self.patchSettingsInputs({ description_ar: ev.target.value }); },
      settingsKind: s.settingsDrawer ? (s.settingsDrawer.inputs.kind || '') : '',
      settingsError_: s.settingsDrawer ? (s.settingsDrawer.error || '') : '',
      settingsSaving: s.settingsDrawer ? !!s.settingsDrawer.saving : false,
      settingsSave: function () { self.saveSettings(); },
      settingsAskDelete:   function () { self.confirmSettingsDelete(); },
      settingsCancelDelete:function () { self.cancelSettingsDelete(); },
      settingsDoDelete:    function () { self.softDeleteSettings(); },
      settingsConfirmingDelete:    s.settingsDrawer ? !!s.settingsDrawer.confirmingDelete : false,
      settingsNotConfirmingDelete: !(s.settingsDrawer && s.settingsDrawer.confirmingDelete),

      // ===== Status tab bindings =====
      statusLoading: s.statusLoading,
      agInCount: (s.statusAgency || []).filter(function (a) { return a.status === 'in'; }).length,
      agNone: !s.statusLoading && !(s.statusAgency || []).length,
      agRows: (s.statusAgency || []).map(function (a) {
        return {
          name: a.name_ar, role: a.role + (a.status === 'tout' && a.reason ? ' · ' + a.reason : ''),
          status: STATUS_LABEL[a.status] || a.status, statusBg: STATUS_BG[a.status] || '#EFEDE7', statusFg: STATUS_FG[a.status] || '#5F5E58',
          since: cairoTime(a.since),
        };
      }),
      vehCount: (s.statusVehicles || []).length,
      vehNone: !s.statusLoading && !(s.statusVehicles || []).length,
      vehRows: (s.statusVehicles || []).map(function (v) {
        return {
          plate: v.plate,
          kind: v.kind + (v.material ? ' · ' + v.material : ''),
          sub: [v.company, v.gate_name_ar, v.driver ? 'السواق ' + v.driver : ''].filter(Boolean).join(' · '),
          since: cairoTime(v.at_server) + (cairoDay(v.at_server) === cairoToday() ? '' : ' يوم ' + formatCairoDayHeader(cairoDay(v.at_server))),
        };
      }),
      statusError: s.statusError || '',
      refreshStatus: function () { self.loadStatus(); },
      statusChips: (function () {
        var counts = { all: 0, in: 0, tout: 0, yard: 0, out: 0, absent: 0, none: 0 };
        (s.statusRows || []).forEach(function (r) {
          counts.all++;
          if (counts[r.status] != null) counts[r.status]++;
        });
        return [
          ['all',    'الكل'],
          ['in',     'جوه'],
          ['tout',   'برة بإذن'],
          ['yard',   'في الساحة'],
          ['out',    'انصرف'],
          ['absent', 'غايب'],
          ['none',   'لسه ما جاش'],
        ].map(function (p) {
          var id = p[0], label = p[1], on = s.statusFilter === id;
          return {
            label: label + ' · ' + counts[id],
            on: on,
            bg: on ? (STATUS_BG[id] || '#0E6B63') : '#FFFFFF',
            fg: on ? (STATUS_FG[id] || '#FFFFFF') : '#3D3C38',
            border: on ? (STATUS_FG[id] || '#0E6B63') : '#D9D7D0',
            pick: (function (_id) { return function () { self.setState({ statusFilter: _id }); }; })(id),
          };
        });
      })(),
      statusFilteredRows: (function () {
        return (s.statusRows || [])
          .filter(function (r) { return s.statusFilter === 'all' || r.status === s.statusFilter; })
          .map(function (r) {
            return {
              code: r.code,
              name: r.name_ar,
              job: r.job_ar || '',
              bus: r.bus_name_ar || '—',
              status: STATUS_LABEL[r.status] || r.status,
              statusBg: STATUS_BG[r.status]  || '#EFEDE7',
              statusFg: STATUS_FG[r.status]  || '#5F5E58',
              since: r.since ? cairoTime(r.since) : '',
              hasSince: !!r.since,
              open: (function (_r) { return function () { self.openStatusDrawer(_r); }; })(r),
            };
          });
      })(),
      statusEmpty: !s.statusLoading && (s.statusRows || []).filter(function (r) {
        return s.statusFilter === 'all' || r.status === s.statusFilter;
      }).length === 0,
      statusDrawerOpen: !!s.statusDrawer,
      statusDrawerClose: function () { self.closeStatusDrawer(); },
      statusDrawerName:   s.statusDrawer ? s.statusDrawer.name_ar : '',
      statusDrawerJob:    s.statusDrawer ? (s.statusDrawer.job_ar || '—') : '',
      statusDrawerBus:    s.statusDrawer ? (s.statusDrawer.bus_name_ar || '—') : '',
      statusDrawerCode:   s.statusDrawer ? s.statusDrawer.code : '',
      statusDrawerStatus: s.statusDrawer ? (STATUS_LABEL[s.statusDrawer.status] || s.statusDrawer.status) : '',
      statusDrawerStatusBg: s.statusDrawer ? (STATUS_BG[s.statusDrawer.status] || '#EFEDE7') : '#EFEDE7',
      statusDrawerStatusFg: s.statusDrawer ? (STATUS_FG[s.statusDrawer.status] || '#5F5E58') : '#5F5E58',
      statusDrawerSince: s.statusDrawer && s.statusDrawer.since ? ('من الساعة ' + cairoTime(s.statusDrawer.since)) : '',
      statusDrawerHasSince: !!(s.statusDrawer && s.statusDrawer.since),

      // ===== Visa-exempt tab bindings =====
      visaLoading: s.visaLoading,
      visaError_: s.visaError || '',
      visaSearch: s.visaSearch || '',
      visaSearchChange: function (ev) { self.setState({ visaSearch: ev.target.value }); },
      visaExemptCount: String((s.visaExemptCodes || []).length),
      visaRows: (function () {
        var exemptObj = {};
        (s.visaExemptCodes || []).forEach(function (c) { exemptObj[c] = true; });
        var search = normSearch(s.visaSearch);
        return (s.visaPeople || [])
          .filter(function (p) {
            if (!search) return true;
            return normSearch(p.name_ar).indexOf(search) >= 0 || normSearch(p.job_ar).indexOf(search) >= 0;
          })
          .map(function (p) {
            var exempt = !!exemptObj[p.code];
            var toggling = s.visaTogglingCode === p.code, asking = s.visaAskCode === p.code;
            return {
              code: p.code,
              name: p.name_ar,
              job: p.job_ar || '',
              kindLabel: KIND_LABEL[p.kind] || p.kind || '',
              exempt: exempt,
              bg: asking ? '#FFF8E1' : exempt ? '#E8F3EC' : '#FFFFFF',
              fgBadge: asking ? '#8A4500' : exempt ? '#1F6A34' : '#5F5E58',
              icon: toggling ? '…' : asking ? (exempt ? 'دوس تاني لإلغاء الإعفاء' : 'دوس تاني للإعفاء') : (exempt ? '✓ معفي' : 'محتاج تأشيرة'),
              // First tap asks, second tap changes it.
              toggle: function () { if (s.visaTogglingCode) return; if (asking) self.toggleVisaExempt(p.code); else self.setState({ visaAskCode: p.code }); },
            };
          });
      })(),
    };
  }
}

AppRuntime.mount(AdminApp, {});

})();
