/* apps/shared/sink.js — event sink (Level A: online-only)
 *
 * Thin fetch-based client for Supabase REST. No offline queue; when the network
 * fails, requests are retried a few times then surfaced as 'offline' so the UI
 * can grey out and tell the guard to use paper. See docs/gate-explained-* and
 * supabase/design-notes.md §5 for the trust model and deferred hardening.
 *
 * Usage (expects SUPABASE_URL + SUPABASE_ANON_KEY on window; set by the host HTML):
 *
 *   await Sink.validatePin('45678', Sink.deviceFingerprint());
 *   Sink.setSession(result);  // after a successful login
 *   await Sink.log('EVT-BUS-ARR', { bus_id, lateness_min }, 'عربية الروبي وصلت');
 *
 * Status:
 *   const off = Sink.onStatus((s) => { ... });  // s is 'online' | 'trying' | 'offline'
 *   Sink.isOnline();
 */
(function () {
  var G = (typeof window !== 'undefined' ? window : {});

  // ---------------------------------------------------------------------------
  // Config
  // ---------------------------------------------------------------------------
  var CFG = {
    url: G.SUPABASE_URL || '',
    anonKey: G.SUPABASE_ANON_KEY || '',
    timeoutMs: 15000,
    retries: 3,
    retryMs: 5000
  };

  function configure(opts) {
    if (!opts) return;
    if (opts.url)        CFG.url        = opts.url;
    if (opts.anonKey)    CFG.anonKey    = opts.anonKey;
    if (opts.timeoutMs)  CFG.timeoutMs  = opts.timeoutMs;
    if (opts.retries)    CFG.retries    = opts.retries;
    if (opts.retryMs)    CFG.retryMs    = opts.retryMs;
  }

  // ---------------------------------------------------------------------------
  // Session (set after validatePin succeeds)
  // ---------------------------------------------------------------------------
  var SESSION = null;    // { sessionId, token, personId, nameAr, isSubstitute, appRole, expiresAt }
  var SESSION_KEY = 'iea_sink_session_v2';   // bumped — v1 lacked `token`

  try {
    var raw = G.localStorage && G.localStorage.getItem(SESSION_KEY);
    if (raw) SESSION = JSON.parse(raw);
  } catch (e) { /* localStorage disabled or corrupt */ }

  function setSession(s) {
    SESSION = s || null;
    try {
      if (SESSION) G.localStorage.setItem(SESSION_KEY, JSON.stringify(SESSION));
      else G.localStorage.removeItem(SESSION_KEY);
    } catch (e) {}
  }
  function clearSession() { setSession(null); }
  function currentSession() { return SESSION; }

  // ---------------------------------------------------------------------------
  // Device fingerprint (stable per-browser id for validate_pin)
  // ---------------------------------------------------------------------------
  var DEVICE_KEY = 'iea_sink_device_v1';
  function deviceFingerprint() {
    try {
      var fp = G.localStorage.getItem(DEVICE_KEY);
      if (fp) return fp;
      fp = 'dev-' + Math.random().toString(36).slice(2) + Date.now().toString(36);
      G.localStorage.setItem(DEVICE_KEY, fp);
      return fp;
    } catch (e) {
      return 'dev-ephemeral-' + Math.random().toString(36).slice(2);
    }
  }

  // ---------------------------------------------------------------------------
  // Status (online | trying | offline) — simple pub/sub
  // ---------------------------------------------------------------------------
  var STATUS = (G.navigator && G.navigator.onLine === false) ? 'offline' : 'online';
  var listeners = [];

  function emit(s) {
    if (s === STATUS) return;
    STATUS = s;
    for (var i = 0; i < listeners.length; i++) {
      try { listeners[i](s); } catch (e) {}
    }
  }
  function onStatus(fn) {
    listeners.push(fn);
    try { fn(STATUS); } catch (e) {}
    return function () {
      var i = listeners.indexOf(fn);
      if (i >= 0) listeners.splice(i, 1);
    };
  }
  function isOnline()   { return STATUS === 'online'; }
  function isOffline()  { return STATUS === 'offline'; }

  if (G.addEventListener) {
    G.addEventListener('online',  function () { emit('online'); });
    G.addEventListener('offline', function () { emit('offline'); });
  }

  // ---------------------------------------------------------------------------
  // HTTP core
  // ---------------------------------------------------------------------------
  function headers(extra) {
    var h = {
      'Content-Type': 'application/json',
      'apikey': CFG.anonKey,
      'Authorization': 'Bearer ' + CFG.anonKey,
      'Prefer': 'return=representation'
    };
    // RLS gate: policies read this header via app_request_token() → app_current_role().
    // Sent on every request once a session exists; anon requests omit it.
    if (SESSION && SESSION.token) h['x-app-session-token'] = SESSION.token;
    if (extra) for (var k in extra) h[k] = extra[k];
    return h;
  }

  function tryOnce(path, body, method, token) {
    method = method || 'POST';
    if (!CFG.url || !CFG.anonKey) {
      return Promise.reject(new Error('Sink not configured (missing SUPABASE_URL or SUPABASE_ANON_KEY)'));
    }

    var controller = (typeof AbortController !== 'undefined') ? new AbortController() : null;
    var timer = setTimeout(function () { if (controller) controller.abort(); }, CFG.timeoutMs);

    return fetch(CFG.url + path, {
      method: method,
      headers: headers(token ? { 'x-app-session-token': token } : null),
      body: body != null ? JSON.stringify(body) : null,
      signal: controller ? controller.signal : undefined
    }).then(function (resp) {
      clearTimeout(timer);
      if (!resp.ok) {
        return resp.text().catch(function () { return ''; }).then(function (t) {
          var err = new Error('HTTP ' + resp.status + (t ? ': ' + t.slice(0, 200) : ''));
          err.status = resp.status;
          throw err;
        });
      }
      if (resp.status === 204) return null;
      return resp.json().catch(function () { return null; });
    }, function (err) {
      clearTimeout(timer);
      throw err;
    });
  }

  var pendingWrites = [];   // unsettled withRetry promises; signOut waits for them

  function withRetry(path, body, method) {
    emit('trying');
    var attempt = 0;
    // Retries keep the token of whoever made the entry, even if they sign out
    // (or someone else signs in) before it gets through.
    var token = SESSION && SESSION.token;
    var p = (function go() {
      return tryOnce(path, body, method, token).then(function (r) {
        emit('online');
        return r;
      }, function (err) {
        attempt++;
        // Don't retry on 4xx (except 408, 429) — client's fault, won't change
        if (err.status && err.status >= 400 && err.status < 500 && err.status !== 408 && err.status !== 429) {
          emit('online');   // the network is fine; this was a validation error
          throw err;
        }
        if (attempt >= CFG.retries) {
          emit('offline');
          throw err;
        }
        return new Promise(function (res) { setTimeout(res, CFG.retryMs); }).then(go);
      });
    })();
    pendingWrites.push(p);
    var done = function () { pendingWrites.splice(pendingWrites.indexOf(p), 1); };
    p.then(done, done);
    return p;
  }

  // ---------------------------------------------------------------------------
  // Public: end a session on this device and on the server.
  // No argument: signs out the current session. The device forgets it at once;
  // the server row goes only after entries still being sent have settled.
  // With a session: ends that one and leaves the current session alone (used to
  // drop a login that belongs to the wrong app).
  // ---------------------------------------------------------------------------
  function signOut(session) {
    var token = (session || SESSION || {}).token;
    if (!session || (SESSION && SESSION.token === token)) clearSession();
    if (!token) return Promise.resolve();
    var quiet = pendingWrites.map(function (p) { return p.catch(function () {}); });
    return Promise.all(quiet).then(function () {
      return tryOnce('/rest/v1/rpc/app_logout', {}, 'POST', token);
    }).catch(function () { /* the row expires on its own */ });
  }

  // ---------------------------------------------------------------------------
  // Public: does the server still accept this device's session? It can end early (signed
  // out elsewhere, or the test-data reset), and every save is refused from then on.
  // Resolves true / false. Rejects when the server could not be asked.
  // ---------------------------------------------------------------------------
  function sessionAlive() {
    var token = SESSION && SESSION.token;
    if (!token) return Promise.resolve(false);
    return tryOnce('/rest/v1/rpc/app_current_role', {}, 'POST', token).then(function (role) { return !!role; });
  }

  // Resolves once every write already on its way has been saved or refused.
  function idle() {
    if (!pendingWrites.length) return Promise.resolve();
    return Promise.all(pendingWrites.map(function (p) { return p.catch(function () {}); })).then(idle);
  }

  // ---------------------------------------------------------------------------
  // Public: validate_pin RPC
  // Returns the sink-shaped session: { ok, sessionId, personId, nameAr, isSubstitute }
  // On success, caller should call setSession(result) to persist it.
  // ---------------------------------------------------------------------------
  function validatePin(pin, _fingerprint_unused) {
    // Calls the new app_login RPC (replaces the legacy validate_pin flow).
    // _fingerprint_unused kept for call-site compat; app_login doesn't need it.
    return withRetry('/rest/v1/rpc/app_login', {
      pin: String(pin || '')
    }).then(function (data) {
      var r = data;
      if (!r || r.ok !== true) {
        return { ok: false, error: (r && r.error) || 'unknown' };
      }
      // Preserve the historical return shape (sessionId, personId, nameAr,
      // isSubstitute) so gate app.js needs zero changes. Substitute-guard
      // detection is dropped from the new flow — restored in task #11.
      return {
        ok: true,
        sessionId:    r.token,           // compat alias
        token:        r.token,
        personId:     r.person_id,
        nameAr:       r.name_ar,
        appRole:      r.app_role,
        expiresAt:    r.expires_at,
        isSubstitute: false
      };
    });
  }

  // ---------------------------------------------------------------------------
  // Public: GET from a Supabase REST path. For views, use /rest/v1/<view_name>
  // with optional ?select=...&order=... query. Returns parsed JSON (array for
  // table/view queries, single value for ?limit=1 etc.). Emits status
  // transitions (trying → online / offline) like writes do.
  // ---------------------------------------------------------------------------
  function get(path) {
    if (!CFG.url || !CFG.anonKey) return Promise.reject(new Error('Sink not configured'));
    var ctrl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, CFG.timeoutMs);
    emit('trying');
    return fetch(CFG.url + path, {
      method: 'GET',
      headers: headers(),
      signal: ctrl ? ctrl.signal : undefined
    }).then(function (resp) {
      clearTimeout(timer);
      if (!resp.ok) {
        return resp.text().then(function (t) {
          emit('offline');
          throw new Error('GET ' + path + ' → ' + resp.status + ': ' + t.slice(0, 200));
        });
      }
      emit('online');
      return resp.json();
    }, function (e) { clearTimeout(timer); emit('offline'); throw e; });
  }

  // A 4xx means the server answered and refused, so the network is fine. Only
  // 5xx / 408 / 429 count as 'offline'. Otherwise the offline overlay would hide
  // the real error (same rule as withRetry).
  function emitForStatus(status) {
    emit(status >= 500 || status === 408 || status === 429 ? 'offline' : 'online');
  }

  // RLS filters rows out silently: once the session has expired, PATCH / DELETE
  // answer 200 with zero rows. Treat that as a failure, not as a save.
  function noRowsError(action, table) {
    var err = new Error(action + ' ' + table + ': no rows matched');
    err.noRows = true;
    return err;
  }

  // ---------------------------------------------------------------------------
  // Public: invoke a Postgres function via Supabase RPC. For person_card etc.
  // Returns whatever the function returns (jsonb → js object, scalar → scalar).
  // ---------------------------------------------------------------------------
  function rpc(name, args) {
    if (!CFG.url || !CFG.anonKey) return Promise.reject(new Error('Sink not configured'));
    var ctrl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, CFG.timeoutMs);
    emit('trying');
    return fetch(CFG.url + '/rest/v1/rpc/' + name, {
      method: 'POST',
      headers: headers(),
      body: JSON.stringify(args || {}),
      signal: ctrl ? ctrl.signal : undefined
    }).then(function (resp) {
      clearTimeout(timer);
      if (!resp.ok) {
        return resp.text().then(function (t) {
          emitForStatus(resp.status);
          throw new Error('RPC ' + name + ' → ' + resp.status + ': ' + t.slice(0, 200));
        });
      }
      emit('online');
      return resp.json();
    }, function (e) { clearTimeout(timer); emit('offline'); throw e; });
  }

  // ---------------------------------------------------------------------------
  // Public: upsert into a reference table (visitor_book, vehicle_book, agency_workers).
  // Fire-and-forget; errors logged to console but not thrown.
  // onConflict: comma-separated column names matching a unique constraint on the table.
  // ---------------------------------------------------------------------------
  function upsert(table, row, onConflict) {
    var path = '/rest/v1/' + table + (onConflict ? '?on_conflict=' + encodeURIComponent(onConflict) : '');
    if (!CFG.url || !CFG.anonKey) return Promise.reject(new Error('Sink not configured'));
    var ctrl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, CFG.timeoutMs);
    return fetch(CFG.url + path, {
      method: 'POST',
      headers: Object.assign(headers(), { 'Prefer': 'return=representation,resolution=merge-duplicates' }),
      body: JSON.stringify(row),
      signal: ctrl ? ctrl.signal : undefined
    }).then(function (resp) {
      clearTimeout(timer);
      if (!resp.ok) {
        return resp.text().then(function (t) { throw new Error('upsert ' + table + ' → ' + resp.status + ': ' + t.slice(0, 200)); });
      }
      return resp.json().catch(function () { return null; });
    }, function (e) { clearTimeout(timer); throw e; });
  }

  // ---------------------------------------------------------------------------
  // Public: log an event
  // code: EVT-* code (must exist in event_codes seed)
  // payload: JSON-serializable object (person_id, bus_id, reason, ...)
  // narrativeAr: Arabic sentence shown in the log UI
  // Returns the inserted row.
  // ---------------------------------------------------------------------------
  function log(code, payload, narrativeAr) {
    if (!SESSION || !SESSION.personId) {
      return Promise.reject(new Error('No session — call validatePin and setSession first'));
    }
    var row = {
      code: code,
      by_person_id: SESSION.personId,
      at_device: new Date().toISOString(),
      payload: payload || {},
      narrative_ar: narrativeAr || '',
      device_fingerprint: deviceFingerprint()
    };
    return withRetry('/rest/v1/events', row).then(function (rows) {
      // PostgREST returns an array of inserted rows when Prefer: return=representation
      return Array.isArray(rows) ? rows[0] : rows;
    });
  }

  // ---------------------------------------------------------------------------
  // Public: cancel a previously logged event (3-min undo)
  // The 3-min check is enforced client-side. Server accepts any cancel; task
  // #11 restores a server-side window check.
  // Returns the new EVT-CANCEL row.
  // ---------------------------------------------------------------------------
  function cancel(eventId, origCode, origPayload, origNarrativeAr) {
    if (!SESSION || !SESSION.personId) {
      return Promise.reject(new Error('No session — call validatePin and setSession first'));
    }
    var row = {
      code: 'EVT-CANCEL',
      by_person_id: SESSION.personId,
      at_device: new Date().toISOString(),
      cancels_event_id: eventId,
      payload: { original_code: origCode, original_payload: origPayload || {} },
      narrative_ar: 'اتلغت: ' + (origNarrativeAr || origCode || 'عملية'),
      device_fingerprint: deviceFingerprint()
    };
    return withRetry('/rest/v1/events', row).then(function (rows) {
      return Array.isArray(rows) ? rows[0] : rows;
    });
  }

  // ---------------------------------------------------------------------------
  // Public: generic INSERT into any table. Admin app uses this to build full
  // rows (events backfill with custom at_server etc.). Unlike Sink.log, it
  // doesn't inject by_person_id / at_device — caller provides every column.
  // ---------------------------------------------------------------------------
  function insert(table, row) {
    if (!CFG.url || !CFG.anonKey) return Promise.reject(new Error('Sink not configured'));
    var ctrl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, CFG.timeoutMs);
    emit('trying');
    return fetch(CFG.url + '/rest/v1/' + table, {
      method: 'POST',
      headers: headers(),
      body: JSON.stringify(row),
      signal: ctrl ? ctrl.signal : undefined
    }).then(function (resp) {
      clearTimeout(timer);
      if (!resp.ok) {
        return resp.text().then(function (t) { emitForStatus(resp.status); throw new Error('insert ' + table + ' → ' + resp.status + ': ' + t.slice(0, 200)); });
      }
      emit('online');
      return resp.json().then(function (rows) { return Array.isArray(rows) ? rows[0] : rows; });
    }, function (e) { clearTimeout(timer); emit('offline'); throw e; });
  }

  // ---------------------------------------------------------------------------
  // Public: PATCH a row. filter is a PostgREST query string like 'id=eq.<uuid>'.
  // Rejects with err.noRows when nothing matched, unless opts.allowEmpty is set.
  // ---------------------------------------------------------------------------
  function update(table, filter, patch, opts) {
    if (!CFG.url || !CFG.anonKey) return Promise.reject(new Error('Sink not configured'));
    var ctrl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, CFG.timeoutMs);
    emit('trying');
    return fetch(CFG.url + '/rest/v1/' + table + '?' + filter, {
      method: 'PATCH',
      headers: headers(),
      body: JSON.stringify(patch),
      signal: ctrl ? ctrl.signal : undefined
    }).then(function (resp) {
      clearTimeout(timer);
      if (!resp.ok) {
        return resp.text().then(function (t) { emitForStatus(resp.status); throw new Error('update ' + table + ' → ' + resp.status + ': ' + t.slice(0, 200)); });
      }
      emit('online');
      return resp.json().then(function (rows) {
        if (Array.isArray(rows) && !rows.length && !(opts && opts.allowEmpty)) throw noRowsError('update', table);
        return Array.isArray(rows) ? rows[0] : rows;
      });
    }, function (e) { clearTimeout(timer); emit('offline'); throw e; });
  }

  // ---------------------------------------------------------------------------
  // Public: DELETE rows matching the filter. filter like 'id=eq.<uuid>'.
  // Rejects with err.noRows when nothing was deleted.
  // ---------------------------------------------------------------------------
  function remove(table, filter) {
    if (!CFG.url || !CFG.anonKey) return Promise.reject(new Error('Sink not configured'));
    var ctrl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, CFG.timeoutMs);
    emit('trying');
    return fetch(CFG.url + '/rest/v1/' + table + '?' + filter, {
      method: 'DELETE',
      headers: headers(),
      signal: ctrl ? ctrl.signal : undefined
    }).then(function (resp) {
      clearTimeout(timer);
      if (!resp.ok) {
        return resp.text().then(function (t) { emitForStatus(resp.status); throw new Error('delete ' + table + ' → ' + resp.status + ': ' + t.slice(0, 200)); });
      }
      emit('online');
      return resp.json().then(function (rows) {
        if (Array.isArray(rows) && !rows.length) throw noRowsError('delete', table);
        return true;
      });
    }, function (e) { clearTimeout(timer); emit('offline'); throw e; });
  }

  // ---------------------------------------------------------------------------
  // Expose
  // ---------------------------------------------------------------------------
  G.Sink = {
    configure: configure,
    deviceFingerprint: deviceFingerprint,
    validatePin: validatePin,
    setSession: setSession,
    clearSession: clearSession,
    signOut: signOut,
    currentSession: currentSession,
    sessionAlive: sessionAlive,
    idle: idle,
    log: log,
    upsert: upsert,
    insert: insert,
    update: update,
    remove: remove,
    cancel: cancel,
    get: get,
    rpc: rpc,
    onStatus: onStatus,
    isOnline: isOnline,
    isOffline: isOffline
  };
})();
