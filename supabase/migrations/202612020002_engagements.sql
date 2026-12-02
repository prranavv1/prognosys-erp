begin;

grant insert (name), update (name) on public.customers to authenticated;
grant insert (customer_id, name, state, country), update (name, state, country) on public.sites to authenticated;
grant insert (site_id, product_service, plant_type, start_date, finish_date, report_finish_date,
  transport_mode, vehicle_details, driver_accompanied, lead_engineer_id, machine_activity_details,
  work_status, report_status, report_prepared_by, report_reviewed_by, remarks),
  update (site_id, product_service, plant_type, start_date, finish_date, report_finish_date,
  transport_mode, vehicle_details, driver_accompanied, lead_engineer_id, machine_activity_details,
  work_status, report_status, report_prepared_by, report_reviewed_by, remarks)
on public.jobs to authenticated;

do $$
declare
  relation text;
begin
  foreach relation in array array['customers', 'sites', 'jobs'] loop
    execute format('create policy admin_insert on public.%I for insert to authenticated with check ((select private.is_admin()))', relation);
    execute format('create policy admin_update on public.%I for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()))', relation);
  end loop;
end;
$$;

alter table public.sites add constraint site_fields_present check (
  btrim(name) <> '' and btrim(state) <> '' and btrim(country) <> ''
);

create index jobs_by_site on public.jobs (site_id);
create index jobs_by_lead on public.jobs (lead_engineer_id);
create index jobs_by_start on public.jobs (start_date desc, id desc);

create view public.current_engagements with (security_invoker = true) as
select j.id, j.job_number, j.start_date, j.work_status, j.report_status,
  c.name as customer_name, s.name as site_name, p.employee_name as lead_name,
  (j.work_status not in ('Job Completed', 'Cancelled / On Hold')) as active,
  concat_ws(' ', j.job_number, c.name, s.name) as search_text
from public.jobs j
join public.sites s on s.id = j.site_id
join public.customers c on c.id = s.customer_id
left join public.profiles p on p.id = j.lead_engineer_id;
revoke all on public.current_engagements from public, anon, authenticated;
grant select on public.current_engagements to authenticated;

create function private.audit_day2_edit()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and new is not distinct from old then
    return new;
  end if;
  insert into public.audit_events (actor_id, operation, entity, summary)
    values (auth.uid(), lower(tg_op), tg_table_name, format('Record ID %s', new.id));
  return new;
end;
$$;
revoke all on function private.audit_day2_edit() from public, anon, authenticated;

create trigger customer_edit_audit after insert or update on public.customers
for each row execute function private.audit_day2_edit();
create trigger site_edit_audit after insert or update on public.sites
for each row execute function private.audit_day2_edit();
create trigger job_edit_audit after insert or update on public.jobs
for each row execute function private.audit_day2_edit();

commit;
