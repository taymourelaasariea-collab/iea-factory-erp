-- =============================================================================
-- current_worker_status view
--
-- Live inside/outside state for every non-guard, non-agency person.
-- Derived from their last state-changing event today (Cairo time).
--
-- Status values:
--   'in'      جوه              — arrived, no subsequent exit event
--   'tout'    برة بإذن         — left temporarily with permission
--   'yard'    في الساحة        — moved to outer yard (counts as inside)
--   'out'     انصرف            — left for the day (normal, visa, or no-visa)
--   'absent'  غايب             — marked absent
--   'none'    لسه ما جاش       — no state event today
-- =============================================================================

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
  order by e.at_server desc
  limit 1
) last_ev on true
where p.kind not in ('guard', 'agency')
  and p.deleted_at is null;

-- Readable by admin sessions (authenticated) and the gate anon key.
grant select on current_worker_status to anon, authenticated;
