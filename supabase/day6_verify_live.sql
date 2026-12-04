-- Run in the development project's SQL Editor. This transaction only reads.
begin read only;

select not public as bucket_is_private, file_size_limit
from storage.buckets where id = 'job-documents';

select set_config('day6.manager_id', (select id::text from public.profiles
  where email = 'manager@example.test' and role = 'admin' and active), true);
select set_config('day6.engineer_id', (select id::text from public.profiles
  where email = 'engineer@example.test' and role in ('senior_engineer','junior_engineer') and active), true);

do $test$
begin
  if not exists (select 1 from storage.buckets where id='job-documents' and not public)
    or nullif(current_setting('day6.manager_id', true),'') is null
    or nullif(current_setting('day6.engineer_id', true),'') is null then
    raise exception 'Check the private bucket and active test account email addresses';
  end if;
end;
$test$;

set local role authenticated;
select set_config('request.jwt.claim.sub', current_setting('day6.manager_id'), true);
select jsonb_typeof(public.erp_dashboard()) = 'object' as manager_dashboard,
  exists(select 1 from public.vehicles) as manager_vehicle_catalog;
do $test$
begin
  if jsonb_typeof(public.erp_dashboard()) is distinct from 'object'
    or not exists(select 1 from public.vehicles) then
    raise exception 'Management could not read the dashboard or vehicle catalog';
  end if;
end;
$test$;

select set_config('request.jwt.claim.sub', current_setting('day6.engineer_id'), true);
select count(*) as engineer_visible_jobs from public.jobs;
select not exists(select 1 from public.invoice_balances)
    and not exists(select 1 from public.job_detail_report)
    and not exists(select 1 from public.expenses)
    and not exists(select 1 from public.vehicles)
    and not exists(select 1 from public.documents
      where category in ('quote','purchase_order','invoice','invoice_support','receipt'))
  as engineer_finance_and_catalog_hidden;

do $test$
begin
  if exists(select 1 from public.invoice_balances)
    or exists(select 1 from public.job_detail_report)
    or exists(select 1 from public.expenses)
    or exists(select 1 from public.vehicles)
    or exists(select 1 from public.documents where category in ('quote','purchase_order','invoice','invoice_support','receipt')) then
    raise exception 'Restricted records are visible to the engineer';
  end if;
  begin
    perform public.erp_dashboard();
    raise exception 'The engineer can call the management dashboard';
  exception when insufficient_privilege then
    null;
  end;
end;
$test$;

rollback;
select 'PASS: private bucket, management reports, and engineer row filtering' as result;
