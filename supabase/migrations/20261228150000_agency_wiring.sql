-- Agency labour (مكتب البراء): one source for the gate, attendance and admin screens.

-- The guard on duty may set today's target from the + and - buttons (design-notes §3.8).
-- Managers keep their own policy. Nobody but a manager can touch another day.
drop policy if exists agency_requirements_guard_insert on agency_requirements;
create policy agency_requirements_guard_insert on agency_requirements for insert to anon, authenticated
  with check (app_current_role() = 'guard' and date = (now() at time zone 'Africa/Cairo')::date);
drop policy if exists agency_requirements_guard_update on agency_requirements;
create policy agency_requirements_guard_update on agency_requirements for update to anon, authenticated
  using (app_current_role() = 'guard' and date = (now() at time zone 'Africa/Cairo')::date)
  with check (app_current_role() = 'guard' and date = (now() at time zone 'Africa/Cairo')::date);

-- One row per agency worker who came today. status: in | tout (out with permission) | out.
-- Lateness and "first time" come from the first arrival; a second one means he came back.
-- EVT-AG-OUT-ALL is only a summary line: each worker has his own EVT-AG-OUT.
create or replace view v_agency_now as
with ev as (
  select e.id, e.code, e.at_server, e.payload, e.payload->>'name_ar' as name_ar
  from v_events_today e
  where e.code in ('EVT-AG-ARR', 'EVT-AG-OUT', 'EVT-AG-BRK', 'EVT-AG-BRK-END')
),
first_in as (
  select distinct on (name_ar) * from ev where code = 'EVT-AG-ARR' order by name_ar, at_server, id
),
last_ev as (
  select distinct on (name_ar) * from ev order by name_ar, at_server desc, id desc
)
select
  f.name_ar,
  f.payload->>'role'                                      as role,
  case l.code when 'EVT-AG-OUT' then 'out' when 'EVT-AG-BRK' then 'tout' else 'in' end as status,
  l.at_server                                             as since,
  l.payload->>'reason'                                    as reason,
  f.at_server                                             as arrived_at,
  coalesce((f.payload->>'late_min')::int, 0)              as late_min,
  coalesce((f.payload->>'first_time')::boolean, false)    as first_time
from first_in f
join last_ev l on l.name_ar = f.name_ar;

comment on view v_agency_now is 'Agency workers who came today, one row each, with their status now.';
grant select on v_agency_now to anon, authenticated;

-- Requested against arrived, per role. Same first columns as before, plus lateness and
-- first-timers. Without a row for today the last saved target carries forward, and a role
-- that was never requested still shows when someone arrives for it.
create or replace view v_agency_today as
with today as (select (now() at time zone 'Africa/Cairo')::date as d),
arrived as (
  select role, count(*) as n, count(*) filter (where first_time) as fresh,
         count(*) filter (where late_min > 0) as late, sum(late_min) as late_minutes
  from v_agency_now group by role
),
target as (
  select distinct on (r.role) r.role, r.required_count
  from agency_requirements r, today where r.date <= today.d
  order by r.role, r.date desc
),
roles as (
  select name_ar as role from agency_roles where deleted_at is null
  union select role from arrived where role is not null
)
select
  today.d                                               as date,
  roles.role,
  coalesce(target.required_count, 0)                    as required_count,
  coalesce(arrived.n, 0)                                as arrived_count,
  coalesce(target.required_count, 0) - coalesce(arrived.n, 0) as missing_count,
  coalesce(arrived.fresh, 0)                            as first_time_count,
  coalesce(arrived.late, 0)                             as late_count,
  coalesce(arrived.late_minutes, 0)                     as late_minutes_total
from roles
cross join today
left join target on target.role = roles.role
left join arrived on arrived.role = roles.role
order by roles.role;

-- "Out with permission now": adds agency workers, and drops staff who have since gone home.
create or replace view v_on_break_now as
select * from (
  select
    (e.payload->>'person_code') as person_code,
    (e.payload->>'person_name_ar') as person_name_ar,
    (e.payload->>'job_ar') as job_ar,
    (e.payload->>'bus_name_ar') as bus_name_ar,
    (e.payload->>'kind') as break_kind,
    (e.payload->>'reason') as reason,
    e.at_server as out_at
  from v_events_today e
  where e.code = 'EVT-ATT-BRK'
    and not exists (
      select 1 from v_events_today e2
      where e2.code in ('EVT-ATT-BRK-END', 'EVT-ATT-OUT', 'EVT-ATT-OUT-VISA', 'EVT-ATT-OUT-NOVISA')
        and e2.payload->>'person_code' = e.payload->>'person_code'
        and e2.at_server > e.at_server
    )
  union all
  select null, a.name_ar, 'مكتب البراء · ' || a.role, null, null, a.reason, a.since
  from v_agency_now a where a.status = 'tout'
) t
order by out_at desc;

-- agency_inside now leaves out workers who are out with permission, as the gate does.
create or replace view v_inside_now as
  select
    (
      select count(distinct (e.payload->>'person_code'))
      from v_events_today e
      where e.code = 'EVT-ATT-ARR'
        and not exists (
          select 1 from v_events_today eo
          where eo.code in ('EVT-ATT-OUT', 'EVT-ATT-OUT-VISA', 'EVT-ATT-OUT-NOVISA')
            and eo.payload->>'person_code' = e.payload->>'person_code'
            and eo.at_server > e.at_server
        )
    ) as workers_inside,
    (
      select count(*)
      from bus_riders br
        join people p on p.id = br.person_id
      where br.until is null
        and p.deleted_at is null
        and p.stopped_at is null
    ) as workers_expected,
    (select count(*) from v_agency_now where status = 'in') as agency_inside,
    (
      select count(*)
      from v_events_today e
      where e.code = 'EVT-VIS-IN'
        and not exists (
          select 1 from v_events_today eo
          where eo.code = 'EVT-VIS-OUT'
            and eo.payload->>'name_ar' = e.payload->>'name_ar'
            and eo.at_server > e.at_server
        )
    ) as visitors_inside,
    (select count(*) from v_vehicles_inside) as vehicles_inside;
