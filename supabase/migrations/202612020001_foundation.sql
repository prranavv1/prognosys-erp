begin;

create type public.employee_role as enum ('admin', 'senior_engineer', 'junior_engineer');
create type public.work_status as enum (
  'To Be Executed', 'In Progress', 'Site Executed', 'Reporting', 'Cancelled / On Hold', 'Job Completed'
);
create type public.report_status as enum (
  'Job To Be Executed', 'Job Completed', 'Reporting Not Started', 'Reporting In Progress',
  'Report In Review', 'Report Completed', 'Job Cancelled / On Hold'
);
create type public.expense_status as enum ('Not Paid', 'In Process', 'Payment Done');

create table public.profiles (
  id uuid primary key references auth.users(id),
  employee_name text not null check (btrim(employee_name) <> ''),
  username text not null unique,
  email text not null unique,
  role public.employee_role not null,
  active boolean not null default true
);
create table public.customers (
  id bigint generated always as identity primary key,
  name text not null unique check (btrim(name) <> '')
);
create table public.sites (
  id bigint generated always as identity primary key,
  customer_id bigint not null references public.customers(id),
  name text not null,
  state text not null,
  country text not null,
  unique (customer_id, name, state, country)
);
create table public.yearly_job_counters (
  year integer primary key,
  sequence bigint not null check (sequence > 0)
);
create function public.next_job_number()
returns text language plpgsql security definer set search_path = '' as $$
declare
  business_year integer := extract(year from now() at time zone 'Asia/Kolkata');
  next_sequence bigint;
begin
  insert into public.yearly_job_counters as counters (year, sequence)
    values (business_year, 1)
    on conflict (year) do update set sequence = counters.sequence + 1
    returning sequence into next_sequence;
  return business_year::text || lpad(next_sequence::text, greatest(3, length(next_sequence::text)), '0');
end;
$$;
revoke all on function public.next_job_number() from public, anon, authenticated;

create table public.jobs (
  id bigint generated always as identity primary key,
  job_number text not null unique,
  site_id bigint not null references public.sites(id),
  product_service text not null check (product_service in ('Product', 'Service')),
  plant_type text check (plant_type in ('Hydroelectric', 'Thermal', 'Nuclear', 'Wind', 'Solar', 'Others')),
  start_date date not null,
  finish_date date check (finish_date >= start_date),
  report_finish_date date check (report_finish_date >= start_date),
  transport_mode text check (transport_mode in ('By Air', 'Prognosys Vehicle', 'Public Transport - Bus', 'Public Transport - Train', 'Own Transportation', 'Other')),
  vehicle_details text,
  driver_accompanied boolean,
  lead_engineer_id uuid references public.profiles(id),
  machine_activity_details text,
  work_status public.work_status not null default 'To Be Executed',
  report_status public.report_status not null default 'Job To Be Executed',
  report_prepared_by uuid references public.profiles(id),
  report_reviewed_by uuid references public.profiles(id),
  remarks text
);
create function public.assign_job_number()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.job_number := public.next_job_number();
  elsif new.job_number is distinct from old.job_number then
    raise exception 'The job number cannot be changed';
  end if;
  return new;
end;
$$;
revoke all on function public.assign_job_number() from public, anon, authenticated;
create trigger assign_job_number before insert or update on public.jobs
for each row execute function public.assign_job_number();

create table public.job_engineers (
  job_id bigint references public.jobs(id),
  engineer_id uuid references public.profiles(id),
  primary key (job_id, engineer_id)
);
create table public.assets (
  id bigint generated always as identity primary key,
  asset_number text not null unique,
  asset_type text not null,
  available_location text not null
);
create table public.job_assets (
  id bigint generated always as identity primary key,
  job_id bigint not null references public.jobs(id),
  asset_id bigint not null references public.assets(id),
  assigned_at timestamptz not null default now(),
  returned_at timestamptz check (returned_at >= assigned_at)
);
create unique index one_active_job_per_asset on public.job_assets (asset_id) where returned_at is null;
create table public.test_types (
  id bigint generated always as identity primary key,
  name text not null unique
);
insert into public.test_types (name) values
  ('Insulation Resistance Test'), ('Polarization Index Test'), ('Tan Delta / Dissipation Factor'),
  ('Partial Discharge Measurement'), ('Infrared Thermography'), ('Vibration Analysis'),
  ('Functional / Operational Test'), ('Others');
create table public.job_tests (
  job_id bigint references public.jobs(id),
  test_type_id bigint references public.test_types(id),
  primary key (job_id, test_type_id)
);
create table public.job_commercial_details (
  job_id bigint primary key references public.jobs(id),
  quote_amount numeric(14,2) check (quote_amount >= 0),
  quote_reference text,
  quote_date date,
  po_reference text,
  po_date date
);
create table public.invoices (
  id bigint generated always as identity primary key,
  job_id bigint not null references public.jobs(id),
  invoice_number text not null unique,
  invoice_date date not null,
  net_amount numeric(14,2) not null check (net_amount >= 0),
  gst_amount numeric(14,2) not null check (gst_amount >= 0),
  gross_amount numeric(15,2) generated always as (net_amount + gst_amount) stored,
  due_date date check (due_date >= invoice_date),
  remarks text,
  unique (id, job_id)
);
create table public.payments (
  id bigint generated always as identity primary key,
  invoice_id bigint not null references public.invoices(id),
  payment_date date not null,
  amount numeric(14,2) not null check (amount > 0),
  reference text,
  remarks text
);
create table public.expenses (
  id bigint generated always as identity primary key,
  job_id bigint not null references public.jobs(id),
  expense_type text not null check (expense_type in ('Travel', 'Accommodation', 'Food', 'Misc')),
  amount numeric(14,2) not null check (amount > 0),
  expense_date date not null,
  payment_status public.expense_status not null default 'Not Paid',
  submitted_by uuid references public.profiles(id),
  unique (id, job_id)
);
create table public.documents (
  id bigint generated always as identity primary key,
  job_id bigint not null references public.jobs(id),
  invoice_id bigint,
  expense_id bigint,
  category text not null check (category in (
    'job_report', 'job_support', 'quote', 'purchase_order', 'invoice', 'invoice_support', 'receipt'
  )),
  original_file_name text not null,
  storage_path text not null unique,
  mime_type text not null,
  file_size bigint not null check (file_size >= 0),
  uploaded_by uuid not null references public.profiles(id),
  uploaded_at timestamptz not null default now(),
  foreign key (invoice_id, job_id) references public.invoices(id, job_id),
  foreign key (expense_id, job_id) references public.expenses(id, job_id),
  check ((invoice_id is not null) = (category in ('invoice', 'invoice_support'))),
  check ((expense_id is not null) = (category = 'receipt'))
);
create table public.audit_events (
  id bigint generated always as identity primary key,
  actor_id uuid references public.profiles(id),
  operation text not null,
  entity text not null,
  occurred_at timestamptz not null default now(),
  summary text not null
);

create schema if not exists private;
grant usage on schema private to authenticated;
create function private.is_active()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = (select auth.uid()) and active);
$$;
create function private.is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = (select auth.uid()) and active and role = 'admin');
$$;
create function private.can_read_job(requested_job bigint)
returns boolean language sql stable security definer set search_path = '' as $$
  select private.is_admin() or (
    private.is_active() and (
      exists (select 1 from public.jobs where id = requested_job and lead_engineer_id = (select auth.uid()))
      or exists (select 1 from public.job_engineers
        where job_id = requested_job and engineer_id = (select auth.uid()))
    )
  );
$$;
revoke all on function private.is_active(), private.is_admin(), private.can_read_job(bigint) from public, anon;
grant execute on function private.is_active(), private.is_admin(), private.can_read_job(bigint) to authenticated;

do $$
declare
  relation text;
begin
  foreach relation in array array[
    'profiles', 'customers', 'sites', 'jobs', 'yearly_job_counters', 'job_engineers',
    'assets', 'job_assets', 'test_types', 'job_tests', 'job_commercial_details',
    'invoices', 'payments', 'expenses', 'documents', 'audit_events'
  ] loop
    execute format('alter table public.%I enable row level security', relation);
    execute format('revoke all on table public.%I from public, anon, authenticated', relation);
    if relation <> 'yearly_job_counters' then
      execute format('grant select on table public.%I to authenticated', relation);
      execute format('create policy admin_read on public.%I for select to authenticated using ((select private.is_admin()))', relation);
    end if;
  end loop;
end;
$$;

create policy profile_self on public.profiles for select to authenticated
  using (id = (select auth.uid()) and active);
create policy assigned_jobs on public.jobs for select to authenticated
  using (private.can_read_job(id));
create policy assigned_sites on public.sites for select to authenticated
  using (exists (select 1 from public.jobs where site_id = sites.id));
create policy assigned_customers on public.customers for select to authenticated
  using (exists (select 1 from public.sites where customer_id = customers.id));
create policy assigned_engineers on public.job_engineers for select to authenticated
  using (private.can_read_job(job_id));
create policy assigned_job_assets on public.job_assets for select to authenticated
  using (private.can_read_job(job_id));
create policy assigned_assets on public.assets for select to authenticated
  using (exists (select 1 from public.job_assets where asset_id = assets.id));
create policy assigned_tests on public.job_tests for select to authenticated
  using (private.can_read_job(job_id));
create policy active_test_catalog on public.test_types for select to authenticated
  using ((select private.is_active()));
create policy assigned_engineering_documents on public.documents for select to authenticated
  using (category in ('job_report', 'job_support') and private.can_read_job(job_id));

insert into storage.buckets (id, name, public)
values ('job-documents', 'job-documents', false);

commit;
