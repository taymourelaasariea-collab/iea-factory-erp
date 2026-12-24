-- =============================================================================
-- Factory ERP — seed data (safe to re-run)
--
-- Scope: lookup tables + event codes. People / buses / visitor book / vehicle
-- book come from a separate extract script in a later task (reads
-- apps/gate/app.js hard-coded arrays + data/master-data.json).
--
-- All inserts use ON CONFLICT so this file is idempotent.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Departments
-- -----------------------------------------------------------------------------
insert into departments (code, name_ar) values
  ('GM',  'الإدارة العامة'),
  ('PRD', 'الإنتاج'),
  ('QA',  'الجودة'),
  ('MNT', 'الصيانة'),
  ('WHS', 'المخازن'),
  ('PLN', 'التخطيط'),
  ('PUR', 'المشتريات'),
  ('SLS', 'المبيعات'),
  ('ACC', 'الحسابات'),
  ('HR',  'الموارد البشرية'),
  ('SEC', 'الأمن')
on conflict (code) do update set name_ar = excluded.name_ar;

-- -----------------------------------------------------------------------------
-- Roles — department-level-job
-- level: 1=GM / 2=mgr / 3=eng / 4=sup / 5=operator / 6=worker
-- can_see_money = GM, HR, sales mgr, accounts only
-- -----------------------------------------------------------------------------
insert into roles (code, name_ar, level, can_see_money) values
  ('GM-1-GM',    'المدير العام',                     1, true),
  ('HR-2-MGR',   'مدير الموارد البشرية',             2, true),
  ('SLS-2-MGR',  'مدير المبيعات',                    2, true),
  ('ACC-2-MGR',  'مدير الحسابات',                    2, true),
  ('ACC-3-ACC',  'محاسب',                            3, true),
  ('PRD-2-MGR',  'مدير الإنتاج',                     2, false),
  ('PRD-3-ENG',  'مهندس خط',                         3, false),
  ('PRD-4-SUP',  'مشرف إنتاج',                       4, false),
  ('PRD-5-MIX',  'معجن',                             5, false),
  ('PRD-5-OPR',  'مشغل ماكينة',                      5, false),
  ('PRD-6-WRK',  'عامل إنتاج',                       6, false),
  ('PRD-6-PK',   'عامل تعبئة',                       6, false),
  ('QA-2-MGR',   'مدير الجودة',                      2, false),
  ('QA-4-SUP',   'مشرف جودة',                        4, false),
  ('QA-5-INS',   'مفتش جودة',                        5, false),
  ('MNT-2-MGR',  'مدير الصيانة',                     2, false),
  ('MNT-5-MEC',  'فني ميكانيكا',                     5, false),
  ('MNT-5-ELC',  'فني كهرباء',                       5, false),
  ('WHS-2-MGR',  'مدير المخازن',                     2, false),
  ('WHS-5-KEP',  'أمين مخزن',                        5, false),
  ('WHS-5-AKP',  'مساعد أمين مخزن',                  5, false),
  ('PLN-2-MGR',  'مدير التخطيط',                     2, false),
  ('PUR-2-MGR',  'مدير المشتريات',                   2, false),
  ('SEC-5-GRD',  'فرد الأمن',                        5, false),
  ('SEC-5-GRD-SUB', 'بديل فرد الأمن',                5, false)
on conflict (code) do update set
  name_ar = excluded.name_ar,
  level = excluded.level,
  can_see_money = excluded.can_see_money;

-- -----------------------------------------------------------------------------
-- Event codes — catalog of everything the apps can emit.
-- Routing (routes_to) is intentionally conservative; expand as alert flows firm up.
-- -----------------------------------------------------------------------------

-- Security / session -----------------------------------------------------------
insert into event_codes (code, category, description_ar, description_en, routes_to) values
  ('EVT-SEC-SUB',  'security',   'بديل فرد الأمن دخل على جهاز الأمن',       'Substitute guard logged in',                   array['GM-1-GM','HR-2-MGR','SEC-5-GRD']),
  ('EVT-SEC-REG',  'security',   'جهاز الأمن اتسجل باسم فرد الأمن أول مرة', 'Gate device claimed by a guard',               array['GM-1-GM','HR-2-MGR'])
on conflict (code) do nothing;

-- Bus movements ----------------------------------------------------------------
insert into event_codes (code, category, description_ar, description_en, routes_to) values
  ('EVT-BUS-ARR',  'bus',        'عربية الموظفين وصلت',                      'Staff bus arrived at gate',                    array['HR-2-MGR']),
  ('EVT-BUS-FM',   'bus',        'عذر قهري متسجل على عربية',                 'Force-majeure recorded on a bus',              array['GM-1-GM','HR-2-MGR']),
  ('EVT-BUS-DEP',  'bus',        'عربية الموظفين انصرفت',                    'Staff bus departed at shift end',              array['HR-2-MGR']),
  ('EVT-BUS-NOCHK','bus',        'عربية ما سجلتش انصرافها',                  'Bus never checked out (auto 30-min penalty)',  array['HR-2-MGR'])
on conflict (code) do nothing;

-- Attendance (individual worker) -----------------------------------------------
insert into event_codes (code, category, description_ar, description_en, routes_to) values
  ('EVT-ATT-ARR',  'attendance', 'موظف حضر',                                 'Worker arrived (bus or self)',                 array['HR-2-MGR']),
  ('EVT-ATT-ABS',  'attendance', 'موظف غايب',                                'Worker absent today',                          array['HR-2-MGR']),
  ('EVT-ATT-OUT',  'attendance', 'موظف انصرف',                               'Worker departed (normal / early / no-permission)', array['HR-2-MGR']),
  ('EVT-ATT-OT',   'attendance', 'موظف فضل أوفرتايم بعد الوردية',            'Worker staying overtime past shift end',       array['HR-2-MGR']),
  ('EVT-ATT-STOP', 'attendance', 'موظف اتعلّم متوقف عن الحضور',              'Worker marked as stopped-attending',           array['HR-2-MGR']),
  ('EVT-ATT-RES',  'attendance', 'موظف رجع للشغل بعد توقف',                  'Worker resumed after stop',                    array['HR-2-MGR']),
  ('EVT-ATT-CHG',  'attendance', 'موظف غيّر ورديته النهارده',                'Worker changed shift today',                   array['HR-2-MGR']),
  ('EVT-ATT-BRK',  'attendance', 'موظف طلع في بريك أو بإذن',                 'Worker took a temporary break/permission exit',array['HR-2-MGR']),
  ('EVT-ATT-BRK-END','attendance','موظف رجع من البريك أو الإذن',             'Worker returned from break/permission',        array['HR-2-MGR'])
on conflict (code) do nothing;

-- Agency labour ----------------------------------------------------------------
insert into event_codes (code, category, description_ar, description_en, routes_to) values
  ('EVT-AG-ARR',     'agency', 'عامل مكتب البراء حضر',                      'Agency worker arrived',                        array['HR-2-MGR']),
  ('EVT-AG-OUT',     'agency', 'عامل مكتب البراء انصرف',                    'Agency worker departed',                       array['HR-2-MGR']),
  ('EVT-AG-BRK',     'agency', 'عامل مكتب البراء طلع بإذن',                 'Agency worker on break/permission',            array['HR-2-MGR']),
  ('EVT-AG-BRK-END', 'agency', 'عامل مكتب البراء رجع من الإذن',             'Agency worker returned from break',            array['HR-2-MGR']),
  ('EVT-AG-OUT-ALL', 'agency', 'انصراف كل عمال مكتب البراء دفعة واحدة',     'All agency workers departed (bulk)',           array['HR-2-MGR'])
on conflict (code) do nothing;

-- Visitors ---------------------------------------------------------------------
insert into event_codes (code, category, description_ar, description_en, routes_to) values
  ('EVT-VIS-IN',  'visitor', 'زائر دخل',  'Visitor entered the factory',  array['HR-2-MGR']),
  ('EVT-VIS-OUT', 'visitor', 'زائر خرج',  'Visitor left',                 array['HR-2-MGR'])
on conflict (code) do nothing;

-- Vehicles / trucks ------------------------------------------------------------
insert into event_codes (code, category, description_ar, description_en, routes_to) values
  ('EVT-VEH-IN',  'vehicle', 'عربية نقل دخلت',   'Truck / vehicle entered',           array['WHS-2-MGR']),
  ('EVT-VEH-OUT', 'vehicle', 'عربية نقل خرجت',   'Truck / vehicle left (with permit check if finished goods)', array['WHS-2-MGR'])
on conflict (code) do nothing;

-- HR / hiring ------------------------------------------------------------------
insert into event_codes (code, category, description_ar, description_en, routes_to) values
  ('EVT-HR-HIRE', 'hr', 'موظف جديد اتضاف من الأمن (مستني تأكيد الـ HR)', 'Provisional new worker added at gate', array['GM-1-GM','HR-2-MGR'])
on conflict (code) do nothing;

-- Meta -------------------------------------------------------------------------
insert into event_codes (code, category, description_ar, description_en, routes_to) values
  ('EVT-CANCEL', 'meta', 'عملية اتلغت في مدة الـ 3 دقايق', 'Undo of a prior event within the 3-min window', array[]::text[])
on conflict (code) do nothing;

-- =============================================================================
-- Agency default roles + requirements for today (gate app defaults)
-- =============================================================================
-- These are seeded as the shipping default; HR can override per day from the app.
insert into agency_requirements (date, role, required_count) values
  (current_date, 'إنتاج', 8),
  (current_date, 'نظافة', 3),
  (current_date, 'مخازن', 0)
on conflict (date, role) do update set required_count = excluded.required_count;

-- =============================================================================
-- END
-- =============================================================================
