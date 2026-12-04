begin;

create table public.vehicles (
  id bigint generated always as identity primary key,
  name text not null check (length(btrim(name)) between 1 and 120),
  active boolean not null default true
);
create unique index vehicles_normalized_name on public.vehicles (lower(btrim(name)));
insert into public.vehicles (name) values ('Mahindra Xylo'), ('Innova'), ('Swift');

alter table public.vehicles enable row level security;
revoke all on public.vehicles from public, anon, authenticated;
grant select, insert (name), update (name, active) on public.vehicles to authenticated;
create policy management_read on public.vehicles for select to authenticated using ((select private.is_admin()));
create policy management_create on public.vehicles for insert to authenticated with check ((select private.is_admin()));
create policy management_edit on public.vehicles for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
create trigger vehicle_edit_audit after insert or update on public.vehicles
for each row execute function private.audit_day2_edit();

commit;
