-- =============================================================================
-- Seed enum_options rows.
--
-- Without these rows, loadRoster() returns empty arrays for TOUT_REASONS,
-- BRK_KINDS, REST_REASONS, FM_REASONS, and SELF_REASONS, which breaks:
--   - خروج مؤقت بإذن sub-screen (empty reason grid, guard stuck)
--   - عذر قهري FM flow (empty reason list)
--   - جاي لوحده self-arrival reason list
--
-- Idempotent — ON CONFLICT DO UPDATE is safe to run multiple times.
-- =============================================================================

insert into enum_options (category, code, name_ar, sort_order)
values
  -- break_kind (used in break/prayer/exceptional-rest sub-screen)
  ('break_kind', 'BREAK',        'بريك',               1),
  ('break_kind', 'PRAY',         'صلاة',               2),
  ('break_kind', 'REST',         'راحة استثنائية',     3),

  -- rest_reason (reason for exceptional rest)
  ('rest_reason', 'TIRED',       'تعب',                1),
  ('rest_reason', 'HEAT',        'حر شديد',            2),
  ('rest_reason', 'INJURY',      'إصابة بسيطة',        3),
  ('rest_reason', 'BOSS',        'بأمر المشرف',        4),
  ('rest_reason', 'OTHER',       'سبب تاني',           5),

  -- tout_reason (خروج مؤقت بإذن reasons)
  ('tout_reason', 'ERRAND',      'مشوار شغل',          1),
  ('tout_reason', 'FOOD',        'شراء أكل',           2),
  ('tout_reason', 'MED',         'علاج',               3),
  ('tout_reason', 'PRIV',        'ظرف شخصي',           4),
  ('tout_reason', 'SICK',        'تعبان',              5),
  ('tout_reason', 'OTHER',       'أخرى',               6),

  -- fm_reason (force-majeure on a bus)
  ('fm_reason', 'ACCIDENT',      'حادثة في الطريق',    1),
  ('fm_reason', 'FOG',           'شبورة',              2),
  ('fm_reason', 'BREAKDOWN',     'عطل في الطريق',      3),
  ('fm_reason', 'OTHER',         'ظرف تاني',           4),

  -- self_reason (جاي لوحده self-arrival reason)
  ('self_reason', 'MISSED',      'فاتته العربية وجه مواصلات', 1),
  ('self_reason', 'SHIFT_CHANGE','تغيير وردية',        2),
  ('self_reason', 'OTHER',       'سبب تاني',           3)

on conflict (category, code) do update set
  name_ar    = excluded.name_ar,
  sort_order = excluded.sort_order;
