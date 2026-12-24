/* apps/shared/env.example.js
 *
 * Template — copy to apps/shared/env.js (gitignored) and fill in real values.
 *   cp apps/shared/env.example.js apps/shared/env.js
 *
 * These globals are consumed by apps/shared/sink.js at load time. Every app
 * (gate, attendance, etc.) loads env.js BEFORE sink.js so the Sink picks
 * them up on initialization.
 *
 * In production (Netlify), this file is generated at build time from
 * Netlify environment variables. Locally, you edit env.js directly.
 */
(function () {
  var g = (typeof window !== 'undefined') ? window : globalThis;

  // Publishable key — safe to expose in the browser.
  // Supabase Dashboard → Settings → API → "Publishable key"
  g.SUPABASE_URL = 'https://REPLACE_ME.supabase.co';
  g.SUPABASE_ANON_KEY = 'REPLACE_ME';
})();
