#!/usr/bin/env node
/**
 * Generates apps/shared/env.js from environment variables.
 *
 * Usage:
 *   node scripts/make-env-js.mjs            (reads from process.env)
 *   node --env-file=.env scripts/make-env-js.mjs
 *
 * Required env vars:
 *   SUPABASE_URL       https://<project>.supabase.co
 *   SUPABASE_ANON_KEY  Publishable key (safe for the browser)
 *
 * On Netlify this runs as the build command. The generated file is written
 * into apps/shared/env.js and served as a static asset alongside the apps.
 */

import { writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const url = process.env.SUPABASE_URL ?? '';
const key = process.env.SUPABASE_ANON_KEY ?? '';

if (!url || url.includes('REPLACE_ME')) {
  console.error('ERROR: SUPABASE_URL is not set or still contains REPLACE_ME');
  process.exit(1);
}
if (!key || key.includes('REPLACE_ME')) {
  console.error('ERROR: SUPABASE_ANON_KEY is not set or still contains REPLACE_ME');
  process.exit(1);
}

const out = `/* Generated at build time — do not edit. See scripts/make-env-js.mjs */
(function () {
  var g = (typeof window !== 'undefined') ? window : globalThis;
  g.SUPABASE_URL = ${JSON.stringify(url)};
  g.SUPABASE_ANON_KEY = ${JSON.stringify(key)};
})();
`;

const dest = fileURLToPath(new URL('../apps/shared/env.js', import.meta.url));
await writeFile(dest, out, 'utf8');
console.log(`env.js written to ${join('apps', 'shared', 'env.js')}`);
