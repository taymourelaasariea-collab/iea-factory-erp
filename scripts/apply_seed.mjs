#!/usr/bin/env node
/**
 * scripts/apply_seed.mjs
 *
 * Seed the pilot Supabase project. Reads supabase/seed-data/*.json and
 * uploads to the matching tables via PostgREST, resolving business-key
 * FKs (code → UUID) between steps. Idempotent — safe to re-run.
 *
 * Usage:
 *   SUPABASE_URL=https://xxxxxx.supabase.co \
 *   SUPABASE_SERVICE_ROLE=eyJ... \
 *     node scripts/apply_seed.mjs
 *
 * Order:
 *   1. departments
 *   2. roles
 *   3. event_codes
 *   4. places             (resolves department_code → department_id)
 *   5. buses
 *   6. people             (resolves bus_code → bus_id; strips pin_plain)
 *   7. (per guard)        set_person_pin RPC  — hashes PIN server-side
 *   8. bus_riders         (resolves person_code + bus_code; stamps since=today)
 *   9. agency_workers / visitor_book / vehicle_book
 *  10. reference tables   (agency_roles, visit_orgs, vehicle_kinds,
 *                           material_kinds, gates, enum_options, app_settings)
 *                          — added by migration 20261226130000
 *  11. agency_requirements (today's 3 rows — computed at runtime)
 *
 * Prereq: schema migration (supabase/migrations/*.sql) applied once via
 * the Supabase SQL Editor. See supabase/SETUP.md.
 */

import fs from 'node:fs';
import { env, exit, stderr, stdout } from 'node:process';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(__dirname, '..');
const SEED_DIR = resolve(REPO, 'supabase/seed-data');

const SB_URL = env.SUPABASE_URL;
const KEY = env.SUPABASE_SERVICE_ROLE;

if (!SB_URL || !KEY) {
  stderr.write('✗ Missing env vars.\n');
  stderr.write('  Required: SUPABASE_URL, SUPABASE_SERVICE_ROLE\n');
  stderr.write('  Get them from Supabase Dashboard → Settings → API.\n');
  stderr.write('  SERVICE_ROLE is the secret key (not anon). NEVER commit it.\n');
  exit(1);
}

// ---------------------------------------------------------------------------
// HTTP helpers
// ---------------------------------------------------------------------------

function headers(prefer) {
  return {
    apikey: KEY,
    Authorization: `Bearer ${KEY}`,
    'Content-Type': 'application/json',
    ...(prefer ? { Prefer: prefer } : {}),
  };
}

async function upsert(table, rows, onConflict) {
  if (!rows.length) return [];
  const url = new URL(`${SB_URL}/rest/v1/${table}`);
  if (onConflict) url.searchParams.set('on_conflict', onConflict);
  const resp = await fetch(url, {
    method: 'POST',
    headers: headers('return=representation,resolution=merge-duplicates'),
    body: JSON.stringify(rows),
  });
  if (!resp.ok) {
    const text = await resp.text().catch(() => '');
    throw new Error(`upsert ${table} → HTTP ${resp.status}: ${text.slice(0, 400)}`);
  }
  return resp.json();
}

async function select(table, columns = '*', filter = null) {
  const url = new URL(`${SB_URL}/rest/v1/${table}`);
  url.searchParams.set('select', columns);
  if (filter) {
    for (const [k, v] of Object.entries(filter)) url.searchParams.set(k, v);
  }
  const resp = await fetch(url, { headers: headers() });
  if (!resp.ok) {
    const text = await resp.text().catch(() => '');
    throw new Error(`select ${table} → HTTP ${resp.status}: ${text.slice(0, 400)}`);
  }
  return resp.json();
}

async function rpc(fn, args) {
  const resp = await fetch(`${SB_URL}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: headers(),
    body: JSON.stringify(args),
  });
  if (!resp.ok) {
    const text = await resp.text().catch(() => '');
    throw new Error(`rpc ${fn} → HTTP ${resp.status}: ${text.slice(0, 400)}`);
  }
  return resp.json();
}

function readJson(name) {
  const p = resolve(SEED_DIR, name);
  if (!fs.existsSync(p)) throw new Error(`missing seed file: ${p}`);
  return JSON.parse(fs.readFileSync(p, 'utf8'));
}

function today() {
  return new Date().toISOString().slice(0, 10);
}

function log(msg) {
  stdout.write(`${msg}\n`);
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

async function main() {
  log(`→ departments`);
  const departments = readJson('departments.json');
  await upsert('departments', departments, 'code');
  const deptRows = await select('departments', 'id,code');
  const deptMap = Object.fromEntries(deptRows.map((r) => [r.code, r.id]));
  log(`  ${departments.length} rows upserted`);

  log(`→ roles`);
  const roles = readJson('roles.json');
  await upsert('roles', roles, 'code');
  log(`  ${roles.length} rows upserted`);

  log(`→ event_codes`);
  const eventCodes = readJson('event_codes.json');
  await upsert('event_codes', eventCodes, 'code');
  log(`  ${eventCodes.length} rows upserted`);

  log(`→ places`);
  const placesRaw = readJson('places.json');
  const places = placesRaw.map(({ department_code, ...rest }) => ({
    ...rest,
    department_id: department_code ? deptMap[department_code] ?? null : null,
  }));
  await upsert('places', places, 'code');
  log(`  ${places.length} rows upserted`);

  log(`→ buses`);
  const buses = readJson('buses.json');
  await upsert('buses', buses, 'code');
  const busRows = await select('buses', 'id,code');
  const busMap = Object.fromEntries(busRows.map((r) => [r.code, r.id]));
  log(`  ${buses.length} rows upserted`);

  log(`→ people`);
  const peopleRaw = readJson('people.json');
  const pinOps = [];
  const people = peopleRaw.map((p) => {
    const { bus_code, pin_plain, ...rest } = p;
    if (pin_plain) pinOps.push({ code: p.code, pin_plain });
    return {
      ...rest,
      bus_id: bus_code ? busMap[bus_code] ?? null : null,
    };
  });
  await upsert('people', people, 'code');
  log(`  ${people.length} rows upserted`);

  if (pinOps.length) {
    log(`→ guard PINs (${pinOps.length})`);
    for (const op of pinOps) {
      await rpc('set_person_pin', { person_code: op.code, pin_plain: op.pin_plain });
      log(`  ✓ ${op.code}`);
    }
  }

  log(`→ bus_riders`);
  const ridersRaw = readJson('bus_riders.json');
  const personRows = await select('people', 'id,code');
  const personMap = Object.fromEntries(personRows.map((r) => [r.code, r.id]));
  const since = today();

  // Fetch existing active assignments to avoid creating duplicates.
  // The DB now enforces one active row per (bus_id, person_id) via a unique
  // partial index (until IS NULL), so inserting a duplicate would fail.
  const existingActive = await select('bus_riders', 'bus_id,person_id', { until: 'is.null' });
  const activeSet = new Set(existingActive.map((r) => `${r.bus_id}|${r.person_id}`));

  const riders = [];
  const skipped = [];
  const alreadyActive = [];
  for (const r of ridersRaw) {
    const bus_id = busMap[r.bus_code];
    const person_id = personMap[r.person_code];
    if (!bus_id || !person_id) {
      skipped.push(`${r.person_code}@${r.bus_code}`);
      continue;
    }
    if (activeSet.has(`${bus_id}|${person_id}`)) {
      alreadyActive.push(`${r.person_code}@${r.bus_code}`);
      continue;
    }
    riders.push({ bus_id, person_id, since, admin_note: r.admin_note ?? null });
  }
  if (riders.length) await upsert('bus_riders', riders, 'bus_id,person_id,since');
  log(`  ${riders.length} inserted, ${alreadyActive.length} already active (skipped)` +
      (skipped.length ? `, ${skipped.length} unresolved: ${skipped.slice(0, 3).join(', ')}...` : ''));

  log(`→ agency_workers`);
  const agencyWorkers = readJson('agency_workers.json');
  await upsert('agency_workers', agencyWorkers, 'name_ar');
  log(`  ${agencyWorkers.length} rows upserted`);

  log(`→ visitor_book`);
  const visitorBook = readJson('visitor_book.json');
  await upsert('visitor_book', visitorBook, 'name_ar,company');
  log(`  ${visitorBook.length} rows upserted`);

  log(`→ vehicle_book`);
  const vehicleBook = readJson('vehicle_book.json');
  await upsert('vehicle_book', vehicleBook, 'plate');
  log(`  ${vehicleBook.length} rows upserted`);

  // ------------------------------------------------------------------
  // Reference tables added by migration 20261226130000_dynamic_data.sql.
  // These replace the previously-JS-hardcoded enums in apps/gate/app.js.
  // Idempotent via on-conflict against each table's natural key.
  // ------------------------------------------------------------------
  const refTables = [
    ['agency_roles',    'code'],
    ['visit_orgs',      'code'],
    ['vehicle_kinds',   'code'],
    ['material_kinds',  'code'],
    ['gates',           'code'],
    ['enum_options',    'category,code'],
    ['app_settings',    'key'],
    ['visa_exemptions', 'person_code'],
  ];
  for (const [table, pk] of refTables) {
    const rows = readJson(`${table}.json`);
    log(`→ ${table}`);
    await upsert(table, rows, pk);
    log(`  ${rows.length} rows upserted`);
  }

  log(`→ agency_requirements (today = ${today()})`);
  const agencyToday = [
    { date: today(), role: 'إنتاج', required_count: 8, source: 'manual' },
    { date: today(), role: 'نظافة', required_count: 3, source: 'manual' },
    { date: today(), role: 'مخازن', required_count: 0, source: 'manual' },
  ];
  await upsert('agency_requirements', agencyToday, 'date,role');
  log(`  ${agencyToday.length} rows upserted`);

  log(`\n✓ Seed complete.`);
  log(`  Guards: ${pinOps.length}  People: ${people.length}  Buses: ${buses.length}  Riders: ${riders.length}`);
  log(`  Next: wire the gate app to Sink.validatePin() (task #7).`);
}

try {
  await main();
} catch (e) {
  stderr.write(`\n✗ ${e.message}\n`);
  if (e.stack) stderr.write(e.stack + '\n');
  exit(1);
}
