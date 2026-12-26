-- =============================================================================
-- Gate Batch A — new event codes + visa_exempt_people setting
--
-- Run once in Supabase SQL Editor. Idempotent (ON CONFLICT DO NOTHING / UPDATE).
-- apply_seed.mjs will also upsert these on the next full seed run.
-- =============================================================================

-- 4 new event codes for outer-yard and exit-visa flows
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

-- visa_exempt_people setting — empty by default, managed from admin → إعفاءات tab
insert into app_settings (key, value, kind, description_ar)
values (
  'visa_exempt_people',
  '',
  'text',
  'كودات الموظفين المعفيين من التأشيرة (مفصولة بفاصلة) · بيتعدّل من تبويب الإعفاءات في لوحة المدير'
)
on conflict (key) do nothing;
