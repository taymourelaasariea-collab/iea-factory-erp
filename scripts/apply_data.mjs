#!/usr/bin/env node
/**
 * scripts/apply_data.mjs
 *
 * Uploads a JSON data file to a Supabase table via PostgREST, using the
 * service_role key to bypass RLS. Idempotent upsert — safe to re-run.
 *
 * Why REST instead of SQL: Supabase REST (PostgREST) does NOT execute DDL.
 * Use this script only for data (INSERT / UPSERT). For schema migrations
 * (CREATE TABLE etc.) paste the SQL into the Supabase SQL Editor — see
 * supabase/SETUP.md §4.
 *
 * Usage:
 *   SUPABASE_URL=https://xxxxxx.supabase.co \
 *   SUPABASE_SERVICE_ROLE=eyJ... \
 *     node scripts/apply_data.mjs <table_name> <json_file> [--on-conflict=col1,col2]
 *
 * JSON file format: an array of row objects.
 *
 *   [
 *     { "code": "PRD", "name_ar": "الإنتاج" },
 *     { "code": "HR",  "name_ar": "الموارد البشرية" }
 *   ]
 *
 * Omitted columns default per schema. Unknown columns fail with 400.
 *
 * --on-conflict: comma-separated columns PostgREST should match on for upsert.
 *   Default: unique column of the row's PK is assumed. If the table's PK is
 *   compound (e.g. (date, role)), pass them explicitly:
 *     node scripts/apply_data.mjs agency_requirements today.json --on-conflict=date,role
 *
 * Exit codes:
 *   0 — success
 *   1 — bad usage or HTTP failure
 */

import fs from 'node:fs';
import { argv, env, exit, stderr, stdout } from 'node:process';

const [,, tableArg, fileArg, ...rest] = argv;

if (!tableArg || !fileArg) {
  stderr.write('Usage: node scripts/apply_data.mjs <table_name> <json_file> [--on-conflict=col1,col2]\n');
  exit(1);
}

const SB_URL = env.SUPABASE_URL;
const KEY = env.SUPABASE_SERVICE_ROLE;

if (!SB_URL || !KEY) {
  stderr.write('✗ Missing env vars.\n');
  stderr.write('  Required: SUPABASE_URL, SUPABASE_SERVICE_ROLE\n');
  stderr.write('  Get them from Supabase Dashboard → Settings → API.\n');
  stderr.write('  SERVICE_ROLE is the secret key (not anon). NEVER commit it.\n');
  exit(1);
}

const conflictArg = rest.find((a) => a.startsWith('--on-conflict='));
const onConflict = conflictArg ? conflictArg.slice('--on-conflict='.length) : null;

// Read and validate JSON
let rows;
try {
  const raw = fs.readFileSync(fileArg, 'utf8');
  rows = JSON.parse(raw);
} catch (e) {
  stderr.write(`✗ Could not read ${fileArg}: ${e.message}\n`);
  exit(1);
}

if (!Array.isArray(rows)) {
  stderr.write(`✗ ${fileArg} must contain a JSON array of row objects.\n`);
  exit(1);
}

if (rows.length === 0) {
  stdout.write(`(nothing to do — ${fileArg} is empty)\n`);
  exit(0);
}

// Build endpoint
const url = new URL(`${SB_URL}/rest/v1/${tableArg}`);
if (onConflict) url.searchParams.set('on_conflict', onConflict);

const prefer = onConflict
  ? 'return=representation,resolution=merge-duplicates'
  : 'return=representation,resolution=merge-duplicates';

// Upload in chunks of 500 to stay well under PostgREST row-limit defaults
const CHUNK = 500;
let total = 0;

for (let i = 0; i < rows.length; i += CHUNK) {
  const batch = rows.slice(i, i + CHUNK);
  const resp = await fetch(url, {
    method: 'POST',
    headers: {
      apikey: KEY,
      Authorization: `Bearer ${KEY}`,
      'Content-Type': 'application/json',
      Prefer: prefer,
    },
    body: JSON.stringify(batch),
  });

  if (!resp.ok) {
    const text = await resp.text().catch(() => '');
    stderr.write(`✗ ${tableArg}: HTTP ${resp.status} at rows ${i + 1}..${i + batch.length}\n`);
    stderr.write(text + '\n');
    exit(1);
  }

  const data = await resp.json().catch(() => []);
  total += Array.isArray(data) ? data.length : batch.length;
  stdout.write(`  ${tableArg}: upserted ${i + batch.length} / ${rows.length}\n`);
}

stdout.write(`✓ ${tableArg}: ${total} rows upserted\n`);
