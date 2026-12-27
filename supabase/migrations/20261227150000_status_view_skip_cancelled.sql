-- current_worker_status: ignore events the guard has undone.
-- Without this the admin status tab still shows a worker as arrived, out or absent
-- after the gate cancels that entry. Same rule as v_events_today.
create or replace view current_worker_status as
select
  p.id,
  p.code,
  p.name_ar,
  p.job_ar,
  p.kind,
  b.name_ar   as bus_name_ar,
  b.code      as bus_code,
  case last_ev.code
    when 'EVT-ATT-ARR'        then 'in'
    when 'EVT-ATT-BRK-END'    then 'in'
    when 'EVT-ATT-YARD-IN'    then 'in'
    when 'EVT-ATT-BRK'        then 'tout'
    when 'EVT-ATT-YARD-OUT'   then 'yard'
    when 'EVT-ATT-OUT'        then 'out'
    when 'EVT-ATT-OUT-VISA'   then 'out'
    when 'EVT-ATT-OUT-NOVISA' then 'out'
    when 'EVT-ATT-ABS'        then 'absent'
    else                           'none'
  end         as status,
  last_ev.code      as last_event_code,
  last_ev.at_server as since,
  last_ev.payload->>'reason' as reason
from people p
left join buses b on b.id = p.bus_id
left join lateral (
  select e.code, e.at_server, e.payload
  from events e
  where (e.payload->>'person_id') = p.id::text
    and (e.at_server at time zone 'Africa/Cairo')::date
        = (now()     at time zone 'Africa/Cairo')::date
    and e.code in (
      'EVT-ATT-ARR',
      'EVT-ATT-OUT', 'EVT-ATT-OUT-VISA', 'EVT-ATT-OUT-NOVISA',
      'EVT-ATT-BRK', 'EVT-ATT-BRK-END',
      'EVT-ATT-YARD-OUT', 'EVT-ATT-YARD-IN',
      'EVT-ATT-ABS'
    )
    and not exists (select 1 from events c where c.cancels_event_id = e.id)
  order by e.at_server desc
  limit 1
) last_ev on true
where p.kind not in ('guard', 'agency')
  and p.deleted_at is null;

-- Readable by admin sessions (authenticated) and the gate anon key.
grant select on current_worker_status to anon, authenticated;
