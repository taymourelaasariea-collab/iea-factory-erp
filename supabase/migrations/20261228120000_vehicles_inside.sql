-- Trucks inside the factory, whatever day they came in, one row per plate.
-- The gate, the attendance dashboard and the admin status tab all read this view, so
-- they always agree. A truck is inside when its latest entry-or-exit is an entry.
-- Plates are compared without spaces. Entries the guard has undone are ignored.
create or replace view v_vehicles_inside as
select
  t.id                          as event_id,
  t.at_server,
  t.payload->>'plate'           as plate,
  t.payload->>'company'         as company,
  t.payload->>'kind'            as kind,
  t.payload->>'kind_code'       as kind_code,
  t.payload->>'material'        as material,
  t.payload->>'gate_code'       as gate_code,
  t.payload->>'gate_name_ar'    as gate_name_ar,
  t.payload->>'driver'          as driver
from (
  select distinct on (regexp_replace(e.payload->>'plate', '\s+', '', 'g')) e.id, e.code, e.at_server, e.payload
  from events e
  where e.code in ('EVT-VEH-IN', 'EVT-VEH-OUT')
    and not exists (select 1 from events c where c.cancels_event_id = e.id)
  order by regexp_replace(e.payload->>'plate', '\s+', '', 'g'), e.at_server desc, e.id desc
) t
where t.code = 'EVT-VEH-IN';

comment on view v_vehicles_inside is 'Trucks inside now, any entry day. One row per plate. Read by gate, attendance and admin.';
grant select on v_vehicles_inside to anon, authenticated;

-- v_inside_now: same columns as before, with two changes:
--   vehicles_inside counts v_vehicles_inside, so overnight trucks are included
--   workers_inside also treats the two early-exit codes (visa / no visa) as an exit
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
    (
      select count(distinct (e.payload->>'name_ar'))
      from v_events_today e
      where e.code = 'EVT-AG-ARR'
        and not exists (
          select 1 from v_events_today eo
          where eo.code = 'EVT-AG-OUT'
            and eo.payload->>'name_ar' = e.payload->>'name_ar'
            and eo.at_server > e.at_server
        )
    ) as agency_inside,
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
