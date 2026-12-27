-- =============================================================================
-- Gate Batch A — 4 new event codes for outer-yard and exit-visa flows
--
-- Run once in Supabase SQL Editor. Idempotent (ON CONFLICT DO UPDATE).
-- apply_seed.mjs will also upsert these on the next full seed run.
-- Note: visa exemptions are managed via the visa_exemptions table
-- (migration 20261226160000), not app_settings.
-- =============================================================================

insert into event_codes (code, category, description_ar, description_en, routes_to)
values
  ('EVT-ATT-YARD-OUT',  'attendance', 'موظف اتنقل للساحة الخارجية',           'Worker moved to outer yard',                            '{HR-2-MGR}'),
  ('EVT-ATT-YARD-IN',   'attendance', 'موظف رجع من الساحة الخارجية للداخل',   'Worker returned inside from outer yard',                '{HR-2-MGR}'),
  ('EVT-ATT-OUT-VISA',  'attendance', 'موظف انصرف بدري معاه تأشيرة',          'Worker left early with approved visa',                   '{HR-2-MGR}'),
  ('EVT-ATT-OUT-NOVISA','attendance', 'موظف انصرف بدري من غير تأشيرة',        'Worker left early without visa — alerts supervisor+HR',  '{HR-2-MGR}')
on conflict (code) do update set
  description_ar = excluded.description_ar,
  description_en = excluded.description_en,
  routes_to      = excluded.routes_to;
