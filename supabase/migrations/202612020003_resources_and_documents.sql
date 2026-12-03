begin;

grant update (employee_name, username) on public.profiles to authenticated;
create policy admin_edit_engineer on public.profiles for update to authenticated
  using ((select private.is_admin()) and role <> 'admin')
  with check ((select private.is_admin()) and role <> 'admin');
grant insert (asset_number, asset_type, available_location),
  update (asset_number, asset_type, available_location) on public.assets to authenticated;
create policy admin_create_asset on public.assets for insert to authenticated
  with check ((select private.is_admin()));
create policy admin_edit_asset on public.assets for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
create trigger engineer_edit_audit after update on public.profiles
for each row execute function private.audit_day2_edit();
create trigger asset_edit_audit after insert or update on public.assets
for each row execute function private.audit_day2_edit();

create function public.save_job_resources(target bigint, supporting uuid[], tests bigint[])
returns void language plpgsql security definer set search_path = '' as $$
declare
  job_row public.jobs;
begin
  if not private.is_admin() then raise exception 'Management access required' using errcode = '42501'; end if;
  select * into strict job_row from public.jobs where id = target for update;

  if exists (
    select 1 from unnest(supporting) as selected(id)
    left join public.profiles p on p.id = selected.id
    where p.id is null or p.role = 'admin' or selected.id = job_row.lead_engineer_id
      or (not p.active and not exists (
        select 1 from public.job_engineers where job_id = target and engineer_id = p.id
      ))
  ) then
    raise exception 'Choose supporting engineers distinct from the lead' using errcode = '22023';
  end if;

  delete from public.job_engineers where job_id = target and not (engineer_id = any(supporting));
  insert into public.job_engineers (job_id, engineer_id)
    select target, unnest(supporting) on conflict do nothing;
  delete from public.job_tests where job_id = target and not (test_type_id = any(tests));
  insert into public.job_tests (job_id, test_type_id)
    select target, unnest(tests) on conflict do nothing;
  insert into public.audit_events (actor_id, operation, entity, summary)
    values (auth.uid(), 'update', 'job_resources', format('Job ID %s', target));
end;
$$;

create function public.allocate_instrument(target bigint, instrument bigint)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'Management access required' using errcode = '42501'; end if;
  insert into public.job_assets (job_id, asset_id) values (target, instrument);
  insert into public.audit_events (actor_id, operation, entity, summary)
    values (auth.uid(), 'assign', 'job_assets', format('Instrument %s to job %s', instrument, target));
end;
$$;

create function public.return_instrument(target bigint, assignment bigint, location text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  instrument bigint;
begin
  if not private.is_admin() then raise exception 'Management access required' using errcode = '42501'; end if;
  if nullif(btrim(location), '') is null or length(location) > 120 then
    raise exception 'Enter a valid return location' using errcode = '22023';
  end if;
  update public.job_assets set returned_at = clock_timestamp()
    where id = assignment and job_id = target and returned_at is null returning asset_id into instrument;
  if not found then raise exception 'The instrument has already been returned or belongs to another job'; end if;
  update public.assets set available_location = btrim(location) where id = instrument;
  insert into public.audit_events (actor_id, operation, entity, summary)
    values (auth.uid(), 'return', 'job_assets', format('Instrument %s from job %s', instrument, target));
end;
$$;

-- Keep the primary lead out of the supporting roster even when set in the job editor.
create function private.check_job_lead()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (tg_op = 'INSERT' or new.lead_engineer_id is distinct from old.lead_engineer_id)
     and new.lead_engineer_id is not null then
    if not exists (select 1 from public.profiles
      where id = new.lead_engineer_id and active and role <> 'admin') then
      raise exception 'Select an active engineer as lead' using errcode = '22023';
    end if;
    if exists (select 1 from public.job_engineers
      where job_id = new.id and engineer_id = new.lead_engineer_id) then
      raise exception 'Remove the engineer from the supporting roster first' using errcode = '22023';
    end if;
  end if;
  return new;
end;
$$;
create trigger check_job_lead before insert or update of lead_engineer_id on public.jobs
for each row execute function private.check_job_lead();

alter table public.documents add column finalized_at timestamptz default now();
alter table public.documents alter column finalized_at drop default;
alter table public.documents add column discard_requested boolean not null default false;
drop policy assigned_engineering_documents on public.documents;
create policy assigned_engineering_documents on public.documents for select to authenticated
  using (category in ('job_report', 'job_support') and private.can_read_job(job_id)
    and (finalized_at is not null or uploaded_by = (select auth.uid())));

update storage.buckets
set file_size_limit = 6291456,
    allowed_mime_types = array['application/pdf','image/jpeg','image/png','application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet']
where id = 'job-documents';

create function public.reserve_job_document(target bigint, kind text, filename text, mime text, bytes bigint)
returns text language plpgsql security definer set search_path = '' as $$
declare
  object_path text;
  extension text;
begin
  if not private.can_read_job(target) then raise exception 'Job access required' using errcode = '42501'; end if;
  extension := case mime
    when 'application/pdf' then 'pdf'
    when 'image/jpeg' then 'jpg'
    when 'image/png' then 'png'
    when 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' then 'docx'
    when 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' then 'xlsx'
  end;
  if kind is null or kind not in ('job_report','job_support') or extension is null
    or bytes is null or bytes not between 1 and 6291456 or filename is null
    or length(btrim(filename)) not between 1 and 180 or filename ~ '[[:cntrl:]/\\]' then
    raise exception 'Choose a supported non-empty file up to 6 MB' using errcode = '22023';
  end if;
  object_path := target::text || '/' || gen_random_uuid()::text || '.' || extension;
  insert into public.documents (job_id, category, original_file_name, storage_path, mime_type, file_size, uploaded_by)
    values (target, kind, btrim(filename), object_path, mime, bytes, auth.uid());
  return object_path;
end;
$$;

create policy job_document_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'job-documents' and exists (
    select 1 from public.documents d where d.storage_path = objects.name
    and d.finalized_at is null and not d.discard_requested and d.uploaded_by = (select auth.uid())
    and d.category in ('job_report','job_support') and private.can_read_job(d.job_id)
  ));
create policy job_document_read on storage.objects for select to authenticated
  using (bucket_id = 'job-documents' and exists (
    select 1 from public.documents d where d.storage_path = objects.name
    and (d.finalized_at is not null or (d.uploaded_by = (select auth.uid()) and private.can_read_job(d.job_id)))
  ));
create policy job_document_delete_pending on storage.objects for delete to authenticated
  using (bucket_id = 'job-documents' and exists (
    select 1 from public.documents d where d.storage_path = objects.name
    and d.finalized_at is null and d.discard_requested
    and d.uploaded_by = (select auth.uid()) and private.can_read_job(d.job_id)
  ));

create function public.finish_job_document(object_path text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  file_record public.documents;
begin
  select * into file_record from public.documents
    where storage_path = object_path and uploaded_by = auth.uid() for update;
  if not found or not private.can_read_job(file_record.job_id) then
    raise exception 'Upload unavailable' using errcode = '42501';
  end if;
  if file_record.finalized_at is not null then return; end if;
  if file_record.discard_requested then raise exception 'This upload is being discarded' using errcode = '22023'; end if;
  if not exists (
    select 1 from storage.objects where bucket_id = 'job-documents' and name = object_path
      and metadata->>'size' = file_record.file_size::text and metadata->>'mimetype' = file_record.mime_type
  ) then
    raise exception 'Uploaded file is missing or does not match its details' using errcode = '22023';
  end if;
  update public.documents set finalized_at = now(), uploaded_at = now() where id = file_record.id;
  insert into public.audit_events (actor_id, operation, entity, summary)
    values (auth.uid(), 'upload', 'documents', format('Document %s for job %s', file_record.id, file_record.job_id));
end;
$$;

create function public.request_job_document_discard(object_path text)
returns boolean language sql security definer set search_path = '' as $$
  with marked as (
    update public.documents set discard_requested = true
    where storage_path = object_path and uploaded_by = auth.uid() and finalized_at is null
      and private.can_read_job(job_id)
    returning id
  )
  select exists (select 1 from marked);
$$;

create function public.cancel_job_document(object_path text)
returns boolean language sql security definer set search_path = '' as $$
  with cancelled as (
    delete from public.documents where storage_path = object_path and uploaded_by = auth.uid()
    and finalized_at is null and discard_requested and not exists (
      select 1 from storage.objects where bucket_id = 'job-documents' and name = object_path
    ) returning id
  )
  select exists (select 1 from cancelled);
$$;

create function public.change_job_report(target bigint, decision text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  job_row public.jobs;
begin
  if not private.can_read_job(target) then raise exception 'Job access required' using errcode = '42501'; end if;
  select * into strict job_row from public.jobs where id = target for update;
  if not private.can_read_job(target) then raise exception 'Job access required' using errcode = '42501'; end if;

  if decision in ('approve', 'return') then
    if not private.is_admin() then raise exception 'Management review required' using errcode = '42501'; end if;
    if job_row.report_status <> 'Report In Review' then
      raise exception 'Only a report in review can be approved or returned' using errcode = '22023';
    end if;
    update public.jobs set
      report_status = case when decision = 'approve' then 'Report Completed'::public.report_status else 'Reporting In Progress'::public.report_status end,
      report_reviewed_by = case when decision = 'approve' then auth.uid() else null end,
      report_finish_date = case when decision = 'approve' then greatest(start_date, (now() at time zone 'Asia/Kolkata')::date) else null end
    where id = target;
  elsif decision in ('start', 'submit') then
    if job_row.report_status in ('Report Completed','Report In Review','Job Cancelled / On Hold') then
      raise exception 'This report cannot be changed in its current status' using errcode = '22023';
    end if;
    if decision = 'submit' and not exists (
      select 1 from public.documents where job_id = target and category = 'job_report' and finalized_at is not null
    ) then
      raise exception 'Upload a job report before submitting it for review' using errcode = '22023';
    end if;
    update public.jobs set
      report_status = case when decision = 'submit' then 'Report In Review'::public.report_status else 'Reporting In Progress'::public.report_status end,
      report_prepared_by = case when decision = 'submit' then auth.uid() else coalesce(report_prepared_by, auth.uid()) end,
      report_reviewed_by = null, report_finish_date = null
    where id = target;
  else
    raise exception 'Unknown report action' using errcode = '22023';
  end if;
end;
$$;

revoke all on function private.check_job_lead() from public, anon, authenticated;
revoke all on function public.save_job_resources(bigint, uuid[], bigint[]), public.allocate_instrument(bigint, bigint),
  public.return_instrument(bigint, bigint, text), public.reserve_job_document(bigint, text, text, text, bigint),
  public.finish_job_document(text), public.request_job_document_discard(text),
  public.cancel_job_document(text), public.change_job_report(bigint, text) from public, anon;
grant execute on function public.save_job_resources(bigint, uuid[], bigint[]), public.allocate_instrument(bigint, bigint),
  public.return_instrument(bigint, bigint, text), public.reserve_job_document(bigint, text, text, text, bigint),
  public.finish_job_document(text), public.request_job_document_discard(text),
  public.cancel_job_document(text), public.change_job_report(bigint, text) to authenticated;

commit;
