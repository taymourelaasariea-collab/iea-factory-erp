-- =============================================================================
-- Seed all event_codes rows.
--
-- Previously these only existed if apply_seed.mjs was run separately.
-- This migration makes migrations self-sufficient: running `supabase db push`
-- (or applying migrations in order) is enough to get a working DB.
--
-- Idempotent — ON CONFLICT DO UPDATE is safe to run multiple times.
-- The batch-a-data migration (20261226150000) already inserted the 4 yard/visa
-- codes; this upserts the full set so there are no gaps.
-- =============================================================================

insert into event_codes (code, category, description_ar, description_en, routes_to)
values
  ('EVT-SEC-SUB',      'security',   'بديل فرد الأمن دخل على جهاز الأمن',          'Substitute guard logged in',                              '{GM-1-GM,HR-2-MGR,SEC-5-GRD}'),
  ('EVT-SEC-REG',      'security',   'جهاز الأمن اتسجل باسم فرد الأمن أول مرة',    'Gate device claimed by a guard',                          '{GM-1-GM,HR-2-MGR}'),

  ('EVT-BUS-ARR',      'bus',        'عربية الموظفين وصلت',                         'Staff bus arrived at gate',                               '{HR-2-MGR}'),
  ('EVT-BUS-FM',       'bus',        'عذر قهري متسجل على عربية',                   'Force-majeure recorded on a bus',                         '{GM-1-GM,HR-2-MGR}'),
  ('EVT-BUS-DEP',      'bus',        'عربية الموظفين انصرفت',                       'Staff bus departed at shift end',                         '{HR-2-MGR}'),
  ('EVT-BUS-NOCHK',    'bus',        'عربية ما سجلتش انصرافها',                    'Bus never checked out (auto 30-min penalty)',             '{HR-2-MGR}'),

  ('EVT-ATT-ARR',      'attendance', 'موظف حضر',                                   'Worker arrived (bus or self)',                             '{HR-2-MGR}'),
  ('EVT-ATT-ABS',      'attendance', 'موظف غايب',                                  'Worker absent today',                                     '{HR-2-MGR}'),
  ('EVT-ATT-OUT',      'attendance', 'موظف انصرف',                                 'Worker departed (normal / early / no-permission)',        '{HR-2-MGR}'),
  ('EVT-ATT-OT',       'attendance', 'موظف فضل أوفرتايم بعد الوردية',              'Worker staying overtime past shift end',                  '{HR-2-MGR}'),
  ('EVT-ATT-STOP',     'attendance', 'موظف اتعلّم متوقف عن الحضور',               'Worker marked as stopped-attending',                      '{HR-2-MGR}'),
  ('EVT-ATT-RES',      'attendance', 'موظف رجع للشغل بعد توقف',                   'Worker resumed after stop',                               '{HR-2-MGR}'),
  ('EVT-ATT-CHG',      'attendance', 'موظف غيّر ورديته النهارده',                  'Worker changed shift today',                              '{HR-2-MGR}'),
  ('EVT-ATT-BRK',      'attendance', 'موظف طلع في بريك أو بإذن',                  'Worker took a temporary break/permission exit',           '{HR-2-MGR}'),
  ('EVT-ATT-BRK-END',  'attendance', 'موظف رجع من البريك أو الإذن',               'Worker returned from break/permission',                   '{HR-2-MGR}'),

  ('EVT-ATT-YARD-OUT', 'attendance', 'موظف اتنقل للساحة الخارجية',                'Worker moved to outer yard',                              '{HR-2-MGR}'),
  ('EVT-ATT-YARD-IN',  'attendance', 'موظف رجع من الساحة الخارجية للداخل',        'Worker returned inside from outer yard',                  '{HR-2-MGR}'),
  ('EVT-ATT-OUT-VISA', 'attendance', 'موظف انصرف بدري معاه تأشيرة',               'Worker left early with approved visa',                    '{HR-2-MGR}'),
  ('EVT-ATT-OUT-NOVISA','attendance','موظف انصرف بدري من غير تأشيرة',             'Worker left early without visa — alerts supervisor+HR',  '{HR-2-MGR}'),

  ('EVT-AG-ARR',       'agency',     'عامل مكتب البراء حضر',                      'Agency worker arrived',                                   '{HR-2-MGR}'),
  ('EVT-AG-OUT',       'agency',     'عامل مكتب البراء انصرف',                    'Agency worker departed',                                  '{HR-2-MGR}'),
  ('EVT-AG-BRK',       'agency',     'عامل مكتب البراء طلع بإذن',                 'Agency worker on break/permission',                       '{HR-2-MGR}'),
  ('EVT-AG-BRK-END',   'agency',     'عامل مكتب البراء رجع من الإذن',             'Agency worker returned from break',                       '{HR-2-MGR}'),
  ('EVT-AG-OUT-ALL',   'agency',     'انصراف كل عمال مكتب البراء دفعة واحدة',      'All agency workers departed (bulk)',                      '{HR-2-MGR}'),

  ('EVT-VIS-IN',       'visitor',    'زائر دخل',                                   'Visitor entered the factory',                             '{HR-2-MGR}'),
  ('EVT-VIS-OUT',      'visitor',    'زائر خرج',                                   'Visitor left',                                            '{HR-2-MGR}'),

  ('EVT-VEH-IN',       'vehicle',    'عربية نقل دخلت',                             'Truck / vehicle entered',                                 '{WHS-2-MGR}'),
  ('EVT-VEH-OUT',      'vehicle',    'عربية نقل خرجت',                             'Truck / vehicle left',                                    '{WHS-2-MGR}'),

  ('EVT-HR-HIRE',      'hr',         'موظف جديد اتضاف من الأمن (مستني تأكيد الـ HR)', 'Provisional new worker added at gate',               '{GM-1-GM,HR-2-MGR}'),

  ('EVT-CANCEL',       'meta',       'عملية اتلغت في مدة الـ 3 دقايق',             'Undo of a prior event within the 3-min window',          '{}'),

  ('EVT-LV-REQ',       'leave',      'طلب إجازة اتبعت للموافقة',                    'Leave request submitted for approval',                    '{HR-2-MGR,GM-1-GM}'),
  ('EVT-LV-DEC',       'leave',      'قرار على طلب إجازة (موافقة أو رفض)',           'Leave request decision (approved or rejected)',            '{HR-2-MGR}')

on conflict (code) do update set
  description_ar = excluded.description_ar,
  description_en = excluded.description_en,
  routes_to      = excluded.routes_to;
