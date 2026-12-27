-- =============================================================================
-- Add 'cleaner' person_kind + CLN department + CLN-6-WRK role
--
-- Cleaning workers (عمال النظافة) are regular factory employees on payroll,
-- distinct from agency نظافة workers. They travel on a bus like other workers
-- and are hourly, stoppable, and breakable — same as 'employee' — but are
-- tracked separately in headcount views and the gate inside-count panel.
--
-- Idempotent: ALTER TYPE ... ADD VALUE IF NOT EXISTS is safe to re-run.
-- =============================================================================

-- 1. Extend the enum
alter type person_kind add value if not exists 'cleaner';

-- 2. CLN department
insert into departments (code, name_ar)
values ('CLN', 'النظافة')
on conflict (code) do update set name_ar = excluded.name_ar;

-- 3. CLN-6-WRK role
insert into roles (code, name_ar, level, can_see_money)
values ('CLN-6-WRK', 'عامل نظافة', 6, false)
on conflict (code) do update set
  name_ar       = excluded.name_ar,
  level         = excluded.level,
  can_see_money = excluded.can_see_money;
