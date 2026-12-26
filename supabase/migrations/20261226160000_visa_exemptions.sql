-- =============================================================================
-- visa_exemptions table
--
-- One row per person who is exempt from the exit-visa flow.
-- Replaces the app_settings.visa_exempt_people string hack.
-- Managed from admin → إعفاءات tab (instant toggle, no save button).
-- =============================================================================

create table if not exists visa_exemptions (
  person_code  text primary key references people(code) on delete cascade,
  granted_at   timestamptz not null default now()
);

alter table visa_exemptions enable row level security;

drop policy if exists visa_exemptions_read  on visa_exemptions;
drop policy if exists visa_exemptions_write on visa_exemptions;

-- Gate (anon) + dashboard can read; only manager sessions can write.
create policy visa_exemptions_read on visa_exemptions
  for select to anon, authenticated
  using (true);

create policy visa_exemptions_write on visa_exemptions
  for all to anon, authenticated
  using    (app_current_role() = 'manager')
  with check (app_current_role() = 'manager');

-- Migrate any codes already saved in app_settings.visa_exempt_people
do $$
declare
  v   text;
  c   text;
begin
  select value into v from app_settings where key = 'visa_exempt_people';
  if v is not null and v <> '' then
    foreach c in array string_to_array(v, ',') loop
      c := trim(c);
      if c <> '' and exists (select 1 from people where people.code = c) then
        insert into visa_exemptions (person_code) values (c) on conflict do nothing;
      end if;
    end loop;
  end if;
end $$;

-- Remove the old setting row — no longer needed
delete from app_settings where key = 'visa_exempt_people';

-- Pre-seed the three permanently exempt people
-- MGR-001 = م. أحمد قطب · MGR-003 = م. محمد عطية · MGR-004 = هدير خالد
insert into visa_exemptions (person_code) values
  ('MGR-001'),
  ('MGR-003'),
  ('MGR-004')
on conflict do nothing;
