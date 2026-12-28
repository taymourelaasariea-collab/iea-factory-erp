-- =============================================================================
-- RESET: clear test activity before real recording starts.
--
-- HOW TO RUN: paste the whole file into Supabase > SQL Editor > Run.
-- Run it when nobody is using the gate, then refresh the gate on every device.
--
-- PERMANENT. It deletes ALL events: attendance, buses, visitors, trucks and leave
-- requests (leave balances go back to full), and signs everyone out.
-- It keeps people, buses, bus riders, agency workers, roles, settings and lists.
--
-- All of it runs or none of it does. Events are first copied to a table in the
-- private "backup" schema, which the apps cannot read.
--
-- Kept out of supabase/migrations on purpose, so it never runs by itself.
-- =============================================================================

begin;

-- Stop new events from being saved while this runs.
lock table events in access exclusive mode;

-- 1. Back up events (a new table on every run)
create schema if not exists backup;
do $$
begin
  execute format('create table backup.events_%s as table public.events',
                 to_char(clock_timestamp() at time zone 'Africa/Cairo', 'YYYYMMDD_HH24MISS'));
end $$;

-- 2. Activity
delete from events;

-- 3. Logins
delete from app_sessions;
delete from guard_sessions;

-- 4. Test entries in the saved lists
delete from visitor_book where name_ar = 'TEST زائر تجربة' and company = 'TEST تجربة';
delete from vehicle_book where plate = 'sds' and company = 'SOKAR';

commit;

-- 5. Check: the first five must be 0, the rest must not be.
select 'events'              as item, count(*) as rows from events
union all select 'app_sessions',        count(*) from app_sessions
union all select 'guard_sessions',      count(*) from guard_sessions
union all select 'test visitor',        count(*) from visitor_book where name_ar = 'TEST زائر تجربة'
union all select 'test truck',          count(*) from vehicle_book where plate = 'sds'
union all select 'people (kept)',       count(*) from people where deleted_at is null
union all select 'buses (kept)',        count(*) from buses where deleted_at is null
union all select 'bus riders (kept)',   count(*) from bus_riders where until is null;
