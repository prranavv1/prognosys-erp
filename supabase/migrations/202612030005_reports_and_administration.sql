begin;

create view public.report_years with (security_invoker = true) as
select distinct extract(year from day)::integer as year
from (
  select start_date as day from public.jobs union all
  select finish_date from public.jobs union all
  select invoice_date from public.invoices union all
  select payment_date from public.payments union all
  select expense_date from public.expenses where deleted_at is null union all
  select (now() at time zone 'Asia/Kolkata')::date
) dates where day is not null and (select private.is_admin());

create view public.job_detail_report with (security_invoker = true) as
select j.job_id, j.job_number, j.customer_name, j.site_name, j.finish_date,
  i.id as invoice_id, i.invoice_number, i.invoice_date, i.gross_amount as invoice_amount,
  q.quote_amount, i.due_date, i.payment_date,
  coalesce(i.payment_status, case when j.work_status in ('Site Executed','Reporting','Job Completed') then 'Awaiting invoice' else 'Not yet invoiced' end) as payment_status
from public.job_finance_context j
left join public.invoice_balances i on i.job_id=j.job_id
left join public.job_commercial_details q on q.job_id=j.job_id;

create function public.erp_report(report_year integer)
returns jsonb language plpgsql stable security invoker set search_path = '' as $report$
declare
  first_day date;
  next_year date;
begin
  if not private.is_admin() then raise exception 'Management access required' using errcode='42501'; end if;
  if report_year is null or report_year not between 1 and 9998 then
    raise exception 'Select a valid report year' using errcode='22023';
  end if;
  first_day := make_date(report_year,1,1);
  next_year := make_date(report_year+1,1,1);
  return (
    with months as (
      select month from generate_series(1,12) month
    ), job_month as (
      select extract(month from start_date)::int as month, count(*) as starts,
        count(*) filter (where work_status='In Progress') as in_progress
      from public.jobs where start_date >= first_day and start_date < next_year group by 1
    ), finished_month as (
      select extract(month from finish_date)::int as month, count(*) as completions
      from public.jobs where finish_date >= first_day and finish_date < next_year
        and work_status='Job Completed' group by 1
    ), invoice_month as (
      select extract(month from invoice_date)::int as month, sum(gross_amount) as billed
      from public.invoices where invoice_date >= first_day and invoice_date < next_year group by 1
    ), received_month as (
      select extract(month from payment_date)::int as month, sum(amount) as received
      from public.payments where payment_date >= first_day and payment_date < next_year group by 1
    ), expense_month as (
      select extract(month from expense_date)::int as month, sum(amount) as expenses
      from public.expenses where expense_date >= first_day and expense_date < next_year and deleted_at is null group by 1
    ), status_counts as (
      select work_status as label, count(*) as count
      from public.jobs where start_date >= first_day and start_date < next_year group by work_status
    ), invoice_totals as (
      select coalesce(sum(outstanding) filter (where payment_status='Partially Paid'),0) as in_progress,
        coalesce(sum(outstanding) filter (where payment_status='Not Paid (Awaiting Payment)'),0) as pending,
        coalesce(sum(gross_amount),0) as total_revenue
      from public.invoice_balances where invoice_date >= first_day and invoice_date < next_year
    )
    select jsonb_build_object(
      'months',(select jsonb_agg(jsonb_build_object(
        'month',m.month,'starts',coalesce(j.starts,0),'inProgress',coalesce(j.in_progress,0),
        'completions',coalesce(f.completions,0),'billed',coalesce(i.billed,0)::text,
        'received',coalesce(r.received,0)::text,'expenses',coalesce(e.expenses,0)::text
      ) order by m.month) from months m left join job_month j using(month) left join finished_month f using(month)
        left join invoice_month i using(month) left join received_month r using(month) left join expense_month e using(month)),
      'statuses',coalesce((select jsonb_agg(to_jsonb(s) order by s.label) from status_counts s),'[]'::jsonb),
      'started',(select coalesce(sum(count),0) from status_counts),
      'completedCohort',(select coalesce(sum(count),0) from status_counts where label='Job Completed'),
      'completedEvents',(select coalesce(sum(completions),0) from finished_month),
      'received',(select coalesce(sum(received),0)::text from received_month),
      'inProgress',(select in_progress::text from invoice_totals),
      'pending',(select pending::text from invoice_totals),
      'totalRevenue',(select total_revenue::text from invoice_totals),
      'estimated',(select coalesce(sum(quote_amount),0)::text from public.jobs_awaiting_invoice
        where finish_date >= first_day and finish_date < next_year)
    )
  );
end;
$report$;

create function public.erp_dashboard()
returns jsonb language plpgsql stable security invoker set search_path='' as $dashboard$
declare
  today date := (now() at time zone 'Asia/Kolkata')::date;
  month_start date := date_trunc('month',today::timestamp)::date;
  next_month date := (month_start+interval '1 month')::date;
begin
  if not private.is_admin() then raise exception 'Management access required' using errcode='42501'; end if;
  return jsonb_build_object(
    'active',(select count(*) from public.current_engagements where active),
    'pendingReports',(select count(*) from public.jobs where report_status in
      ('Reporting Not Started','Reporting In Progress','Report In Review')),
    'inReview',(select count(*) from public.jobs where report_status='Report In Review'),
    'awaitingInvoice',(select count(*) from public.jobs_awaiting_invoice),
    'outstanding',(select coalesce(sum(outstanding),0)::text from public.invoice_balances where outstanding>0),
    'billed',(select coalesce(sum(gross_amount),0)::text from public.invoices where invoice_date>=month_start and invoice_date<next_month),
    'received',(select coalesce(sum(amount),0)::text from public.payments where payment_date>=month_start and payment_date<next_month),
    'expenses',(select coalesce(sum(amount),0)::text from public.expenses where deleted_at is null and expense_date>=month_start and expense_date<next_month),
    'assetsTotal',(select count(*) from public.assets),
    'assetsAvailable',(select count(*) from public.assets a where not exists
      (select 1 from public.job_assets ja where ja.asset_id=a.id and ja.returned_at is null)),
    'upcoming',coalesce((select jsonb_agg(to_jsonb(j) order by j.start_date,j.id) from (
      select id,job_number,customer_name,site_name,start_date,work_status
      from public.current_engagements where active and start_date >= today order by start_date,id limit 6
    ) j),'[]'::jsonb)
  );
end;
$dashboard$;

-- Profile creation is permitted only for management and links to an existing Auth identity.
grant insert (id,employee_name,username,email,role) on public.profiles to authenticated;
create policy management_create_profile on public.profiles for insert to authenticated
  with check ((select private.is_admin()));

create function public.manage_erp_profile(target uuid, full_name text, login_name text, new_role public.employee_role, enabled boolean)
returns void language plpgsql security definer set search_path='' as $manage$
begin
  perform pg_advisory_xact_lock(70319505);
  if not private.is_admin() then raise exception 'Management access required' using errcode='42501'; end if;
  if target=auth.uid() and (new_role<>'admin' or not enabled) then
    raise exception 'Your own management access must stay active' using errcode='22023';
  end if;
  if full_name is null or length(btrim(full_name)) not between 1 and 120
    or login_name is null or login_name !~ '^[A-Za-z0-9._-]{1,60}$' or new_role is null or enabled is null then
    raise exception 'Enter a valid name, username, role and status' using errcode='22023';
  end if;
  update public.profiles set employee_name=btrim(full_name), username=login_name, role=new_role, active=enabled where id=target;
  if not found then raise exception 'Account unavailable' using errcode='22023'; end if;
end;
$manage$;

create trigger profile_creation_audit after insert on public.profiles
for each row execute function private.audit_day2_edit();

revoke all on public.report_years, public.job_detail_report from public, anon, authenticated;
grant select on public.report_years, public.job_detail_report to authenticated;
revoke all on function public.erp_report(integer), public.erp_dashboard(),
  public.manage_erp_profile(uuid,text,text,public.employee_role,boolean) from public, anon;
grant execute on function public.erp_report(integer), public.erp_dashboard(),
  public.manage_erp_profile(uuid,text,text,public.employee_role,boolean) to authenticated;

commit;
