-- =============================================================================
-- Attendance dashboards — views + person_card function
-- Target: Supabase (Postgres 15+)
-- Task #8 sub-task 8B.
--
-- All views + the function respect RLS of underlying tables (default
-- SECURITY INVOKER). Underlying tables (events, people, buses, bus_riders,
-- people_departments, places, departments) are readable by anon + authenticated
-- per the 20261224 base migration.
--
-- Day boundary: Cairo calendar day (midnight → midnight Africa/Cairo).
--   The existing index `events_day_cairo_idx` supports this filter.
--
-- Cancellation handling: v_events_today (and every view built on it) excludes
--   both EVT-CANCEL rows AND events that have been cancelled by a later row.
--   person_card() repeats the same filter for direct event scans.
--
-- Contents (11 items):
--   Core (dashboards' main data source):
--     v_events_today, v_buses_today, v_absent_today, v_late_today,
--     v_gate_timeline, v_monthly_attendance, person_card(uuid)
--   Extras (header KPIs + supervisor views):
--     v_areas_today, v_inside_now, v_agency_today, v_on_break_now
-- =============================================================================

-- -----------------------------------------------------------------------------
-- v_events_today
--   Helper: today's events (Cairo day), excluding cancelled ones, pre-joined
--   with the by_person's name for display. Everything else stays in payload.
-- -----------------------------------------------------------------------------
create or replace view v_events_today as
  select
    e.id,
    e.code,
    e.at_server,
    e.at_device,
    e.by_person_id,
    bp.name_ar as by_person_name,
    e.payload,
    e.narrative_ar,
    e.cancels_event_id
  from events e
    left join people bp on bp.id = e.by_person_id
  where (e.at_server at time zone 'Africa/Cairo')::date
      = (now() at time zone 'Africa/Cairo')::date
    and e.code <> 'EVT-CANCEL'
    and not exists (
      select 1 from events c where c.cancels_event_id = e.id
    );

comment on view v_events_today is 'Today''s events (Cairo day), cancellation-aware. Base view for all other attendance views.';

-- -----------------------------------------------------------------------------
-- v_buses_today
--   One row per real bus with today's arrival/departure status + headcount.
--   Includes buses that haven't arrived yet (arrived_at is null) — UI filters.
--   Excludes virtual buses (self_transport, stay_at_factory) which bypass the
--   arrival flow.
-- -----------------------------------------------------------------------------
create or replace view v_buses_today as
  select
    b.id as bus_id,
    b.code as bus_code,
    b.name_ar as bus_name_ar,
    b.origin,
    b.shift::text as shift,
    b.due_offset_min,
    b.grace_min,
    b.fine_egp_per_hour,
    b.roster_status::text as roster_status,
    arr.at_server as arrived_at,
    (arr.payload->>'arr_min')::int as arr_min,
    (arr.payload->>'due_min')::int as due_min,
    coalesce((arr.payload->>'lateness_min')::int, 0) as arrival_lateness_min,
    coalesce((arr.payload->>'fine_egp')::numeric, 0) as arrival_fine_egp,
    dep.at_server as departed_at,
    (arr.payload->'fm') as force_majeure,
    (
      select count(distinct (e.payload->>'person_code'))
      from v_events_today e
      where e.code = 'EVT-ATT-ARR'
        and e.payload->>'bus_code' = b.code
    ) as present_count,
    (
      select count(*)
      from bus_riders br
      where br.bus_id = b.id
        and br.until is null
    ) as expected_count,
    case
      when dep.id is not null then 'departed'
      when arr.id is not null then 'arrived'
      else 'not_yet'
    end as status
  from buses b
    left join lateral (
      select e.id, e.at_server, e.payload
      from v_events_today e
      where e.code = 'EVT-BUS-ARR'
        and e.payload->>'bus_code' = b.code
      order by e.at_server desc
      limit 1
    ) arr on true
    left join lateral (
      select e.id, e.at_server
      from v_events_today e
      where e.code = 'EVT-BUS-DEP'
        and e.payload->>'bus_code' = b.code
      order by e.at_server desc
      limit 1
    ) dep on true
  where b.deleted_at is null
    and not b.is_self_transport
    and not b.is_stay_at_factory;

comment on view v_buses_today is 'One row per real bus with today''s arrival/departure state + present/expected counts.';

-- -----------------------------------------------------------------------------
-- v_absent_today
--   One row per worker who was marked absent today.
-- -----------------------------------------------------------------------------
create or replace view v_absent_today as
  select
    (e.payload->>'person_code') as person_code,
    (e.payload->>'person_name_ar') as person_name_ar,
    (e.payload->>'job_ar') as job_ar,
    (e.payload->>'bus_code') as bus_code,
    (e.payload->>'bus_name_ar') as bus_name_ar,
    (e.payload->>'reason') as reason,
    coalesce((e.payload->>'seat_fare_applies')::boolean, false) as seat_fare_applies,
    e.at_server as marked_at,
    e.by_person_name as marked_by
  from v_events_today e
  where e.code = 'EVT-ATT-ABS';

comment on view v_absent_today is 'People marked absent today (EVT-ATT-ABS). Excludes cancelled.';

-- -----------------------------------------------------------------------------
-- v_late_today
--   One row per worker who arrived today with lateness_min > 0.
-- -----------------------------------------------------------------------------
create or replace view v_late_today as
  select
    (e.payload->>'person_code') as person_code,
    (e.payload->>'person_name_ar') as person_name_ar,
    (e.payload->>'job_ar') as job_ar,
    (e.payload->>'bus_code') as bus_code,
    (e.payload->>'bus_name_ar') as bus_name_ar,
    (e.payload->>'via') as via,
    coalesce((e.payload->>'lateness_min')::int, 0) as lateness_min,
    (e.payload->>'arr_min')::int as arr_min,
    (e.payload->>'reason') as reason,
    e.at_server
  from v_events_today e
  where e.code = 'EVT-ATT-ARR'
    and coalesce((e.payload->>'lateness_min')::int, 0) > 0;

comment on view v_late_today is 'Workers who arrived late today (EVT-ATT-ARR with lateness_min > 0).';

-- -----------------------------------------------------------------------------
-- v_gate_timeline
--   Styled event stream for the Gate tab. Includes a ui_category column the
--   dashboard uses to color-code / filter (buses / workers / visitors / vehicles).
-- -----------------------------------------------------------------------------
create or replace view v_gate_timeline as
  select
    e.id,
    e.code,
    e.at_server,
    e.at_device,
    e.by_person_name,
    e.narrative_ar,
    e.payload,
    case
      when e.code like 'EVT-BUS-%' then 'bus'
      when e.code like 'EVT-ATT-%' then 'worker'
      when e.code like 'EVT-AG-%'  then 'worker'
      when e.code like 'EVT-VIS-%' then 'visitor'
      when e.code like 'EVT-VEH-%' then 'vehicle'
      when e.code like 'EVT-SEC-%' then 'security'
      when e.code like 'EVT-HR-%'  then 'hr'
      else 'other'
    end as ui_category
  from v_events_today e;

comment on view v_gate_timeline is 'Today''s events styled for the dashboard Gate tab. UI chips filter by ui_category.';

-- -----------------------------------------------------------------------------
-- v_monthly_attendance
--   Per-day attendance % for the last 31 Cairo-days, only for days with any
--   EVT-ATT-ARR activity. Expected = count of current bus_riders.
-- -----------------------------------------------------------------------------
create or replace view v_monthly_attendance as
  select
    t.day,
    t.arrived_count,
    t.expected_count,
    case
      when t.expected_count > 0
        then round(100.0 * t.arrived_count / t.expected_count)
      else 0
    end::int as percent
  from (
    select
      (e.at_server at time zone 'Africa/Cairo')::date as day,
      count(distinct (e.payload->>'person_code')) as arrived_count,
      (select count(*) from bus_riders where until is null) as expected_count
    from events e
    where e.code = 'EVT-ATT-ARR'
      and e.at_server >= (now() - interval '31 days')
      and not exists (
        select 1 from events c where c.cancels_event_id = e.id
      )
    group by (e.at_server at time zone 'Africa/Cairo')::date
  ) t
  order by t.day desc;

comment on view v_monthly_attendance is 'Per-day attendance % for last 31 Cairo-days. Only days with EVT-ATT-ARR activity appear.';

-- =============================================================================
-- person_card(person_id uuid) returns jsonb
--
-- Everything the dashboard's person-card drill-in needs for one worker,
-- bundled into one JSONB blob to keep the client call simple.
--
-- Deliberately omits (per design decision D3):
--   leave_balances, penalty_history, week_grid, monthly_percent, break_mins_today.
-- Those all need systems not yet built (HR app, supervisor app, or week+ of history).
-- =============================================================================
create or replace function person_card(p_id uuid)
returns jsonb
language sql stable as $$
  select jsonb_build_object(
    'person_id', p.id,
    'code', p.code,
    'name_ar', p.name_ar,
    'job_ar', p.job_ar,
    'kind', p.kind::text,
    'shift', p.shift::text,
    'bus_code', b.code,
    'bus_name_ar', b.name_ar,
    'supervisor_name_ar', (select sp.name_ar from people sp where sp.id = p.supervisor_id),
    'hire_date', p.hire_date,
    'stopped_at', p.stopped_at,
    'is_pending_hr', p.is_pending_hr,
    'today_events', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'code', e.code,
          'at_server', e.at_server,
          'narrative_ar', e.narrative_ar,
          'payload', e.payload
        )
        order by e.at_server asc
      )
      from events e
      where ((e.by_person_id = p.id) or (e.payload->>'person_code' = p.code))
        and e.code <> 'EVT-CANCEL'
        and (e.at_server at time zone 'Africa/Cairo')::date = (now() at time zone 'Africa/Cairo')::date
        and not exists (select 1 from events c where c.cancels_event_id = e.id)
    ), '[]'::jsonb),
    -- Last 6 Cairo-days ending today. Each cell has { day, status } where
    -- status ∈ { 'present', 'late', 'absent', null } — null = no data yet.
    'week_grid', (
      select jsonb_agg(
        jsonb_build_object(
          'day', dseq::date,
          'status', case
            when exists (
              select 1 from events e
              where e.code = 'EVT-ATT-ARR'
                and e.payload->>'person_code' = p.code
                and (e.at_server at time zone 'Africa/Cairo')::date = dseq::date
                and coalesce((e.payload->>'lateness_min')::int, 0) > 0
                and not exists (select 1 from events c where c.cancels_event_id = e.id)
            ) then 'late'
            when exists (
              select 1 from events e
              where e.code = 'EVT-ATT-ARR'
                and e.payload->>'person_code' = p.code
                and (e.at_server at time zone 'Africa/Cairo')::date = dseq::date
                and not exists (select 1 from events c where c.cancels_event_id = e.id)
            ) then 'present'
            when exists (
              select 1 from events e
              where e.code = 'EVT-ATT-ABS'
                and e.payload->>'person_code' = p.code
                and (e.at_server at time zone 'Africa/Cairo')::date = dseq::date
                and not exists (select 1 from events c where c.cancels_event_id = e.id)
            ) then 'absent'
            else null
          end
        )
        order by dseq
      )
      from generate_series(
        (now() at time zone 'Africa/Cairo')::date - interval '5 days',
        (now() at time zone 'Africa/Cairo')::date,
        interval '1 day'
      ) dseq
    ),
    'month_summary', jsonb_build_object(
      'present_days', (
        select count(distinct (e.at_server at time zone 'Africa/Cairo')::date)
        from events e
        where e.code = 'EVT-ATT-ARR'
          and e.payload->>'person_code' = p.code
          and e.at_server >= date_trunc('month', now() at time zone 'Africa/Cairo')
          and not exists (select 1 from events c where c.cancels_event_id = e.id)
      ),
      'late_count', (
        select count(*)
        from events e
        where e.code = 'EVT-ATT-ARR'
          and e.payload->>'person_code' = p.code
          and coalesce((e.payload->>'lateness_min')::int, 0) > 0
          and e.at_server >= date_trunc('month', now() at time zone 'Africa/Cairo')
          and not exists (select 1 from events c where c.cancels_event_id = e.id)
      ),
      'late_minutes_total', (
        select coalesce(sum((e.payload->>'lateness_min')::int), 0)
        from events e
        where e.code = 'EVT-ATT-ARR'
          and e.payload->>'person_code' = p.code
          and coalesce((e.payload->>'lateness_min')::int, 0) > 0
          and e.at_server >= date_trunc('month', now() at time zone 'Africa/Cairo')
          and not exists (select 1 from events c where c.cancels_event_id = e.id)
      ),
      'absent_count', (
        select count(*)
        from events e
        where e.code = 'EVT-ATT-ABS'
          and e.payload->>'person_code' = p.code
          and e.at_server >= date_trunc('month', now() at time zone 'Africa/Cairo')
          and not exists (select 1 from events c where c.cancels_event_id = e.id)
      ),
      'permission_count', (
        select count(*)
        from events e
        where e.code = 'EVT-ATT-BRK'
          and e.payload->>'kind' = 'permission'
          and e.payload->>'person_code' = p.code
          and e.at_server >= date_trunc('month', now() at time zone 'Africa/Cairo')
          and not exists (select 1 from events c where c.cancels_event_id = e.id)
      ),
      'early_count', (
        select count(*)
        from events e
        where e.code = 'EVT-ATT-OUT'
          and coalesce((e.payload->>'early_by_min')::int, 0) > 0
          and e.payload->>'person_code' = p.code
          and e.at_server >= date_trunc('month', now() at time zone 'Africa/Cairo')
          and not exists (select 1 from events c where c.cancels_event_id = e.id)
      ),
      'ot_count', (
        select count(*)
        from events e
        where e.code = 'EVT-ATT-OT'
          and e.payload->>'person_code' = p.code
          and e.at_server >= date_trunc('month', now() at time zone 'Africa/Cairo')
          and not exists (select 1 from events c where c.cancels_event_id = e.id)
      )
    ),
    'today_summary', jsonb_build_object(
      'arrived', (
        select jsonb_build_object(
          'at_server', e.at_server,
          'via', e.payload->>'via',
          'lateness_min', coalesce((e.payload->>'lateness_min')::int, 0),
          'reason', e.payload->>'reason'
        )
        from events e
        where e.code = 'EVT-ATT-ARR'
          and e.payload->>'person_code' = p.code
          and (e.at_server at time zone 'Africa/Cairo')::date = (now() at time zone 'Africa/Cairo')::date
          and not exists (select 1 from events c where c.cancels_event_id = e.id)
        order by e.at_server desc
        limit 1
      ),
      'absent', (
        select true
        from events e
        where e.code = 'EVT-ATT-ABS'
          and e.payload->>'person_code' = p.code
          and (e.at_server at time zone 'Africa/Cairo')::date = (now() at time zone 'Africa/Cairo')::date
          and not exists (select 1 from events c where c.cancels_event_id = e.id)
        limit 1
      ),
      'departed', (
        select jsonb_build_object(
          'at_server', e.at_server,
          'permission', coalesce((e.payload->>'permission')::boolean, false),
          'early_by_min', coalesce((e.payload->>'early_by_min')::int, 0)
        )
        from events e
        where e.code = 'EVT-ATT-OUT'
          and e.payload->>'person_code' = p.code
          and (e.at_server at time zone 'Africa/Cairo')::date = (now() at time zone 'Africa/Cairo')::date
          and not exists (select 1 from events c where c.cancels_event_id = e.id)
        order by e.at_server desc
        limit 1
      ),
      'currently_out', (
        select jsonb_build_object(
          'at_server', e.at_server,
          'kind', e.payload->>'kind',
          'reason', e.payload->>'reason'
        )
        from events e
        where e.code = 'EVT-ATT-BRK'
          and e.payload->>'person_code' = p.code
          and (e.at_server at time zone 'Africa/Cairo')::date = (now() at time zone 'Africa/Cairo')::date
          and not exists (select 1 from events c where c.cancels_event_id = e.id)
          and not exists (
            select 1 from events e2
            where e2.code = 'EVT-ATT-BRK-END'
              and e2.payload->>'person_code' = p.code
              and e2.at_server > e.at_server
              and (e2.at_server at time zone 'Africa/Cairo')::date = (now() at time zone 'Africa/Cairo')::date
              and not exists (select 1 from events c2 where c2.cancels_event_id = e2.id)
          )
        order by e.at_server desc
        limit 1
      )
    )
  )
  from people p
    left join buses b on b.id = p.bus_id
  where p.id = p_id
    and p.deleted_at is null;
$$;

comment on function person_card(uuid) is 'Returns a JSON blob with everything the dashboard person-card drill-in needs for one worker. Today-only data. See task-8 tracker §Deferred for sections not yet included.';

-- =============================================================================
-- Extra views (header KPIs + supervisor overview)
--
-- Added after a pre-8C KPI gap review. Everything below is pilot-sized —
-- cheap SQL, no history-dependent logic. v_watch_list, trend comparisons,
-- and per-place breakdowns were considered and deferred (see task-8 tracker).
-- =============================================================================

-- -----------------------------------------------------------------------------
-- v_areas_today
--   One row per department with today's present/expected headcounts.
--
--   Department derived from role_code first segment (role_code = 'DEPT-level-job').
--   Place-level breakdown deferred until people_places is seeded — would
--   require the HR app to maintain per-person place assignments, or a seed
--   migration mapping job_ar text patterns to place codes.
--
--   "Expected" = active people (not deleted, not stopped) in that dept.
--                Agency workers are excluded (not on payroll). Guards and
--                managers ARE included — they're real headcount for SEC / GM.
--   "Present"  = BOTH of the following are OR'd:
--                (a) Normal workers: uncancelled EVT-ATT-ARR today without a
--                    later EVT-ATT-OUT. On-break people are still "present."
--                (b) Guards / managers / anyone who tapped the UI today:
--                    any event today where by_person_id = their id. Guards
--                    don't ride buses so they never get EVT-ATT-ARR; this
--                    "they did something" signal is the pilot proxy for
--                    "they're inside." Task #11 refines via guard_sessions.
-- -----------------------------------------------------------------------------
create or replace view v_areas_today as
  select
    d.code as department_code,
    d.name_ar as department_name_ar,
    count(p.id) as expected_count,
    count(p.id) filter (
      where exists (
        select 1 from events e
        where e.code = 'EVT-ATT-ARR'
          and e.payload->>'person_code' = p.code
          and (e.at_server at time zone 'Africa/Cairo')::date
              = (now() at time zone 'Africa/Cairo')::date
          and not exists (
            select 1 from events c where c.cancels_event_id = e.id
          )
          and not exists (
            select 1 from events eo
            where eo.code = 'EVT-ATT-OUT'
              and eo.payload->>'person_code' = p.code
              and eo.at_server > e.at_server
              and (eo.at_server at time zone 'Africa/Cairo')::date
                  = (now() at time zone 'Africa/Cairo')::date
              and not exists (
                select 1 from events co where co.cancels_event_id = eo.id
              )
          )
      )
      or exists (
        -- Guards/managers "touched the system today" → presence proxy
        select 1 from events e
        where e.by_person_id = p.id
          and (e.at_server at time zone 'Africa/Cairo')::date
              = (now() at time zone 'Africa/Cairo')::date
      )
    ) as present_count
  from departments d
    left join people p on p.role_code is not null
                       and split_part(p.role_code, '-', 1) = d.code
                       and p.deleted_at is null
                       and p.stopped_at is null
                       and p.kind not in ('agency', 'other')
  where d.deleted_at is null
  group by d.code, d.name_ar
  order by d.code;

comment on view v_areas_today is 'Headcount per department. Dept derived from role_code prefix. Place-level breakdown deferred — needs people_places seeded (task #11).';

-- -----------------------------------------------------------------------------
-- v_inside_now
--   Header KPI — single row with 4 counts. Dashboard renders "127 inside now".
--
--   workers_inside   = people with uncancelled EVT-ATT-ARR today without a later EVT-ATT-OUT
--   workers_expected = count of current bus_riders (people assigned to a bus, active)
--   agency_inside    = agency workers with EVT-AG-ARR today without later EVT-AG-OUT
--   visitors_inside  = visitors with EVT-VIS-IN today without later EVT-VIS-OUT
--   vehicles_inside  = vehicles with EVT-VEH-IN today without later EVT-VEH-OUT
-- -----------------------------------------------------------------------------
create or replace view v_inside_now as
  select
    (
      select count(distinct (e.payload->>'person_code'))
      from v_events_today e
      where e.code = 'EVT-ATT-ARR'
        and not exists (
          select 1 from v_events_today eo
          where eo.code = 'EVT-ATT-OUT'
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
    (
      select count(*)
      from v_events_today e
      where e.code = 'EVT-VEH-IN'
        and not exists (
          select 1 from v_events_today eo
          where eo.code = 'EVT-VEH-OUT'
            and eo.payload->>'plate' = e.payload->>'plate'
            and eo.at_server > e.at_server
        )
    ) as vehicles_inside;

comment on view v_inside_now is 'Header KPI. One row with 4 counts for the factory dashboard''s "inside now" summary.';

-- -----------------------------------------------------------------------------
-- v_agency_today
--   Agency requirements vs actuals for today, per role.
--   Shows "requested X, arrived Y, missing X - Y" per role. HR uses this to
--   call the agency when under-delivered.
-- -----------------------------------------------------------------------------
create or replace view v_agency_today as
  select
    ar.date,
    ar.role,
    ar.required_count,
    coalesce(arrivals.count, 0) as arrived_count,
    ar.required_count - coalesce(arrivals.count, 0) as missing_count
  from agency_requirements ar
    left join lateral (
      select count(*) as count
      from v_events_today e
      where e.code = 'EVT-AG-ARR'
        and e.payload->>'role' = ar.role
    ) arrivals on true
  where ar.date = (now() at time zone 'Africa/Cairo')::date
  order by ar.role;

comment on view v_agency_today is 'Agency requirements vs arrivals per role today. missing_count can be negative if agency over-delivered.';

-- -----------------------------------------------------------------------------
-- v_on_break_now
--   People currently on break — EVT-ATT-BRK today with no matching EVT-ATT-BRK-END after.
--   Count-via-dashboard: SELECT count(*) FROM v_on_break_now.
--   Supervisors use this to spot people who've been out too long.
-- -----------------------------------------------------------------------------
create or replace view v_on_break_now as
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
      where e2.code = 'EVT-ATT-BRK-END'
        and e2.payload->>'person_code' = e.payload->>'person_code'
        and e2.at_server > e.at_server
    )
  order by e.at_server desc;

comment on view v_on_break_now is 'Workers currently on break — EVT-ATT-BRK today with no matching EVT-ATT-BRK-END.';

-- -----------------------------------------------------------------------------
-- v_month_kpis
--   Single-row header for the Month tab. 4 KPIs pulled from this-month events:
--     avg_attendance_pct   — average of daily attendance % across days with data
--     active_days          — how many Cairo days this month had any arrivals
--     bus_late_count       — EVT-BUS-ARR this month with lateness_min > 0
--     bus_fines_total_egp  — sum of arrival fines this month (EGP)
--     absence_count        — EVT-ATT-ABS events this month
--     absent_people        — distinct persons marked absent this month
-- -----------------------------------------------------------------------------
create or replace view v_month_kpis as
with ms as (
  select date_trunc('month', now() at time zone 'Africa/Cairo') as month_start
),
roster as (
  select count(*) as expected from bus_riders where until is null
),
daily as (
  select
    (e.at_server at time zone 'Africa/Cairo')::date as day,
    count(distinct (e.payload->>'person_code')) as arrived
  from events e, ms
  where e.code = 'EVT-ATT-ARR'
    and e.at_server >= ms.month_start
    and not exists (select 1 from events c where c.cancels_event_id = e.id)
  group by 1
),
daily_pct as (
  select day,
    case when (select expected from roster) > 0
         then round(100.0 * arrived / (select expected from roster))::int
         else 0 end as pct
  from daily
),
lates as (
  select
    count(*) as late_count,
    coalesce(sum((e.payload->>'fine_egp')::numeric), 0) as fines_total
  from events e, ms
  where e.code = 'EVT-BUS-ARR'
    and coalesce((e.payload->>'lateness_min')::int, 0) > 0
    and e.at_server >= ms.month_start
    and not exists (select 1 from events c where c.cancels_event_id = e.id)
),
absences as (
  select
    count(*) as absence_count,
    count(distinct (e.payload->>'person_code')) as absent_people
  from events e, ms
  where e.code = 'EVT-ATT-ABS'
    and e.at_server >= ms.month_start
    and not exists (select 1 from events c where c.cancels_event_id = e.id)
)
select
  coalesce((select round(avg(pct))::int from daily_pct), 0) as avg_attendance_pct,
  coalesce((select count(*) from daily_pct), 0) as active_days,
  (select late_count from lates) as bus_late_count,
  (select fines_total from lates) as bus_fines_total_egp,
  (select absence_count from absences) as absence_count,
  (select absent_people from absences) as absent_people;

comment on view v_month_kpis is 'Single-row Month tab header KPIs.';

-- =============================================================================
-- Grants — same posture as the base migration (anon + authenticated read)
-- =============================================================================
grant select  on v_events_today        to anon, authenticated;
grant select  on v_buses_today         to anon, authenticated;
grant select  on v_absent_today        to anon, authenticated;
grant select  on v_late_today          to anon, authenticated;
grant select  on v_gate_timeline       to anon, authenticated;
grant select  on v_monthly_attendance  to anon, authenticated;
grant select  on v_areas_today         to anon, authenticated;
grant select  on v_inside_now          to anon, authenticated;
grant select  on v_agency_today        to anon, authenticated;
grant select  on v_on_break_now        to anon, authenticated;
grant select  on v_month_kpis          to anon, authenticated;
grant execute on function person_card(uuid) to anon, authenticated;
