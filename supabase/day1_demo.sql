-- Run in the development project's SQL Editor after creating both demo profiles.
begin;

do $$
declare
  manager_id uuid;
  engineer_id uuid;
  customer_id_value bigint;
  site_id_value bigint;
  assigned_job_id bigint;
begin
  select id into strict manager_id from public.profiles
    where email = 'manager@example.test' and role = 'admin' and active;
  select id into strict engineer_id from public.profiles
    where email = 'engineer@example.test' and role = 'junior_engineer' and active;

  insert into public.customers (name) values ('Day 1 Demo Customer')
    on conflict (name) do nothing;
  select id into strict customer_id_value from public.customers where name = 'Day 1 Demo Customer';

  insert into public.sites (customer_id, name, state, country)
    values (customer_id_value, 'Day 1 Demo Site', 'Karnataka', 'India')
    on conflict (customer_id, name, state, country) do nothing;
  select id into strict site_id_value from public.sites
    where customer_id = customer_id_value and name = 'Day 1 Demo Site'
      and state = 'Karnataka' and country = 'India';

  if not exists (select 1 from public.jobs where site_id = site_id_value and remarks = 'Day 1 demo: assigned') then
    insert into public.jobs (site_id, product_service, start_date, lead_engineer_id, remarks)
      values (site_id_value, 'Service', current_date, engineer_id, 'Day 1 demo: assigned');
  end if;
  if not exists (select 1 from public.jobs where site_id = site_id_value and remarks = 'Day 1 demo: unassigned') then
    insert into public.jobs (site_id, product_service, start_date, remarks)
      values (site_id_value, 'Service', current_date, 'Day 1 demo: unassigned');
  end if;

  select id into strict assigned_job_id from public.jobs
    where site_id = site_id_value and remarks = 'Day 1 demo: assigned';
  insert into public.job_commercial_details (job_id, quote_amount)
    values (assigned_job_id, 1500) on conflict (job_id) do nothing;
  insert into public.invoices (job_id, invoice_number, invoice_date, net_amount, gst_amount)
    values (assigned_job_id, 'DAY1-DEMO-INVOICE', current_date, 1000, 180)
    on conflict (invoice_number) do nothing;
end;
$$;

select job_number, remarks, lead_engineer_id is not null as has_lead_engineer
from public.jobs
where remarks in ('Day 1 demo: assigned', 'Day 1 demo: unassigned')
order by job_number;

commit;

-- Check the same row-level rules the app uses. Test settings and deactivation
-- are rolled back so both accounts remain available for browser testing.
begin;
select set_config('day1.manager_id', (select id::text from public.profiles where email = 'manager@example.test'), true);
select set_config('day1.engineer_id', (select id::text from public.profiles where email = 'engineer@example.test'), true);

set local role authenticated;
select set_config('request.jwt.claim.sub', current_setting('day1.manager_id'), true);
do $$
begin
  if (select count(distinct job_number) from public.jobs where remarks in ('Day 1 demo: assigned', 'Day 1 demo: unassigned')) <> 2
    or not exists (select 1 from public.invoices where invoice_number = 'DAY1-DEMO-INVOICE' and gross_amount = 1180) then
    raise exception 'Day 1 failed: management could not read both jobs and the demo invoice';
  end if;
end;
$$;

select set_config('request.jwt.claim.sub', current_setting('day1.engineer_id'), true);
do $$
begin
  if not exists (select 1 from public.jobs where remarks = 'Day 1 demo: assigned')
    or exists (select 1 from public.jobs where remarks = 'Day 1 demo: unassigned')
    or exists (select 1 from public.invoices where invoice_number = 'DAY1-DEMO-INVOICE')
    or exists (select 1 from public.job_commercial_details) then
    raise exception 'Day 1 failed: engineer could not read the assigned job or could see restricted records';
  end if;
end;
$$;

reset role;
update public.profiles set active = false where id = current_setting('day1.engineer_id')::uuid;
set local role authenticated;
do $$
begin
  if exists (select 1 from public.jobs where remarks = 'Day 1 demo: assigned') then
    raise exception 'Day 1 failed: deactivated engineer could still see the assigned job';
  end if;
end;
$$;
rollback;

select 'PASS: management, engineer, and deactivation database checks' as result;
