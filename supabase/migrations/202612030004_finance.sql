begin;

grant insert (job_id, quote_amount, quote_reference, quote_date, po_reference, po_date),
  update (quote_amount, quote_reference, quote_date, po_reference, po_date) on public.job_commercial_details to authenticated;
grant insert (job_id, invoice_number, invoice_date, net_amount, gst_amount, due_date, remarks),
  update (invoice_number, invoice_date, net_amount, gst_amount, due_date, remarks) on public.invoices to authenticated;
alter table public.expenses add column deleted_at timestamptz;

grant insert (job_id, expense_type, amount, expense_date, payment_status, submitted_by),
  update (expense_type, amount, expense_date, payment_status, submitted_by, deleted_at) on public.expenses to authenticated;
do $finance$
declare relation text;
begin
  foreach relation in array array['job_commercial_details','invoices','expenses'] loop
    execute format('create policy admin_insert on public.%I for insert to authenticated with check ((select private.is_admin()))', relation);
    execute format('create policy admin_update on public.%I for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()))', relation);
  end loop;
end;
$finance$;

create index payments_invoice_idx on public.payments (invoice_id);
create index invoices_job_idx on public.invoices (job_id);
create index expenses_job_idx on public.expenses (job_id);
create index documents_job_idx on public.documents (job_id);

-- The commercial record is keyed by job_id rather than id.
create function private.audit_commercial_edit()
returns trigger language plpgsql security definer set search_path = '' as $finance$
begin
  if tg_op = 'INSERT' or new is distinct from old then
    insert into public.audit_events (actor_id, operation, entity, summary)
      values (auth.uid(), lower(tg_op), 'job_commercial_details', format('Job ID %s', new.job_id));
  end if;
  return new;
end;
$finance$;
revoke all on function private.audit_commercial_edit() from public, anon, authenticated;
create trigger commercial_edit_audit after insert or update on public.job_commercial_details
for each row execute function private.audit_commercial_edit();
create trigger invoice_edit_audit after insert or update on public.invoices
for each row execute function private.audit_day2_edit();
create trigger expense_edit_audit after insert or update on public.expenses
for each row execute function private.audit_day2_edit();
create trigger payment_edit_audit after insert on public.payments
for each row execute function private.audit_day2_edit();

create function private.validate_invoice_edit()
returns trigger language plpgsql security definer set search_path = '' as $finance$
begin
  if btrim(new.invoice_number) = '' then
    raise exception 'Enter an invoice number' using errcode = '22023';
  end if;
  if tg_op = 'UPDATE' and (
    new.net_amount + new.gst_amount < (select coalesce(sum(amount),0) from public.payments where invoice_id = old.id)
    or exists (select 1 from public.payments where invoice_id = old.id and payment_date < new.invoice_date)
  ) then
    raise exception 'Invoice total cannot be below recorded payments, and invoice date cannot follow an existing payment' using errcode = '22023';
  end if;
  return new;
end;
$finance$;
revoke all on function private.validate_invoice_edit() from public, anon, authenticated;
create trigger validate_invoice_edit before insert or update on public.invoices
for each row execute function private.validate_invoice_edit();

alter table public.payments add column request_id uuid unique;

create function public.record_invoice_payment(target bigint, paid_on date, paid_amount numeric, memo text, notes text, request_key uuid)
returns void language plpgsql security definer set search_path = '' as $finance$
declare
  invoice public.invoices;
  prior public.payments;
begin
  if not private.is_admin() then raise exception 'Management access required' using errcode = '42501'; end if;
  select * into invoice from public.invoices where id = target for update;
  if not found then raise exception 'Invoice unavailable' using errcode = '22023'; end if;
  if paid_amount is null or paid_amount <= 0 or paid_amount > 999999999999.99 or paid_amount <> round(paid_amount, 2)
    or paid_on is null or paid_on < invoice.invoice_date or paid_on > (now() at time zone 'Asia/Kolkata')::date
    or length(memo) > 120 or length(notes) > 4000 or request_key is null then
    raise exception 'Enter a positive amount with up to two decimal places and a payment date between the invoice date and today' using errcode = '22023';
  end if;
  select * into prior from public.payments where request_id = request_key;
  if found then
    if prior.invoice_id = target and prior.payment_date = paid_on and prior.amount = paid_amount
      and prior.reference is not distinct from memo and prior.remarks is not distinct from notes then return; end if;
    raise exception 'This payment form was already used. Refresh before entering another payment' using errcode = '22023';
  end if;
  if paid_amount > invoice.gross_amount - (select coalesce(sum(amount),0) from public.payments where invoice_id = target) then
    raise exception 'Payment exceeds the outstanding invoice balance' using errcode = '22023';
  end if;
  insert into public.payments (invoice_id,payment_date,amount,reference,remarks,request_id)
    values (target,paid_on,paid_amount,memo,notes,request_key);
end;
$finance$;
revoke all on function public.record_invoice_payment(bigint,date,numeric,text,text,uuid) from public, anon;
grant execute on function public.record_invoice_payment(bigint,date,numeric,text,text,uuid) to authenticated;

create view public.job_finance_context with (security_invoker = true) as
select j.id as job_id, j.job_number, c.name as customer_name, s.name as site_name, s.state, s.country,
  j.start_date, j.finish_date, j.report_finish_date, j.product_service, j.work_status, j.report_status
from public.jobs j join public.sites s on s.id=j.site_id join public.customers c on c.id=s.customer_id
where (select private.is_admin());

create view public.invoice_balances with (security_invoker = true) as
select i.id, i.invoice_number, i.invoice_date, i.due_date, i.net_amount, i.gst_amount, i.gross_amount, i.remarks,
  j.*, q.quote_amount, p.total_received, p.payment_date, i.gross_amount-p.total_received as outstanding,
  case when i.gross_amount <= p.total_received then 'Paid (Payment Done)'
       when p.total_received > 0 then 'Partially Paid' else 'Not Paid (Awaiting Payment)' end as payment_status,
  greatest(0, (now() at time zone 'Asia/Kolkata')::date-i.invoice_date) as invoice_age,
  case when i.due_date is not null then greatest(0,(now() at time zone 'Asia/Kolkata')::date-i.due_date) end as overdue_days
from public.invoices i join public.job_finance_context j on j.job_id=i.job_id
left join public.job_commercial_details q on q.job_id=i.job_id
cross join lateral (
  select coalesce(sum(amount),0) as total_received, max(payment_date) as payment_date
  from public.payments where invoice_id=i.id
) p;

create view public.jobs_awaiting_invoice with (security_invoker = true) as
select j.*, q.quote_amount, source.remarks,
  case when j.finish_date is not null then greatest(0,(now() at time zone 'Asia/Kolkata')::date-j.finish_date) end as days_since_finish
from public.job_finance_context j join public.jobs source on source.id=j.job_id
left join public.job_commercial_details q on q.job_id=j.job_id
where j.work_status in ('Site Executed','Reporting','Job Completed')
  and not exists (select 1 from public.invoices i where i.job_id=j.job_id);

revoke all on public.job_finance_context, public.invoice_balances, public.jobs_awaiting_invoice from public, anon, authenticated;
grant select on public.job_finance_context, public.invoice_balances, public.jobs_awaiting_invoice to authenticated;

create function public.reserve_finance_document(target bigint, kind text, filename text, mime text, bytes bigint, parent_id bigint)
returns text language plpgsql security definer set search_path = '' as $finance$
declare object_path text;
begin
  if not private.is_admin() then raise exception 'Management access required' using errcode = '42501'; end if;
  case
    when kind in ('quote','purchase_order') and parent_id is null then
      if not exists (select 1 from public.job_commercial_details where job_id=target) then
        raise exception 'Save the quotation or purchase order details before attaching files' using errcode = '22023';
      end if;
    when kind in ('invoice','invoice_support') and parent_id is not null then
      if not exists (select 1 from public.invoices where id=parent_id and job_id=target) then
        raise exception 'Invoice unavailable for this job' using errcode = '22023';
      end if;
    when kind = 'receipt' and parent_id is not null then
      if not exists (select 1 from public.expenses where id=parent_id and job_id=target and deleted_at is null) then
        raise exception 'Expense unavailable for this job' using errcode = '22023';
      end if;
    else raise exception 'Select a valid financial document category' using errcode = '22023';
  end case;
  -- Reuse file validation, path generation, and private reservation in one transaction.
  object_path := public.reserve_job_document(target, 'job_support', filename, mime, bytes);
  update public.documents set category=kind,
    invoice_id=case when kind in ('invoice','invoice_support') then parent_id end,
    expense_id=case when kind='receipt' then parent_id end
  where storage_path=object_path;
  return object_path;
end;
$finance$;
revoke all on function public.reserve_finance_document(bigint,text,text,text,bigint,bigint) from public, anon;
grant execute on function public.reserve_finance_document(bigint,text,text,text,bigint,bigint) to authenticated;

-- A pending financial upload must remain management-only if its uploader's role changes.
create function private.guard_finance_document()
returns trigger language plpgsql security definer set search_path = '' as $finance$
begin
  if old.category in ('quote','purchase_order','invoice','invoice_support','receipt')
    and auth.uid() is not null and not private.is_admin() then
    raise exception 'Management access required' using errcode = '42501';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$finance$;
revoke all on function private.guard_finance_document() from public, anon, authenticated;
create trigger guard_finance_document before update or delete on public.documents
for each row execute function private.guard_finance_document();

drop policy job_document_insert on storage.objects;
create policy job_document_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'job-documents' and exists (
    select 1 from public.documents d where d.storage_path = objects.name
    and d.finalized_at is null and not d.discard_requested and d.uploaded_by = (select auth.uid())
    and ((d.category in ('job_report','job_support') and private.can_read_job(d.job_id))
      or (d.category in ('quote','purchase_order','invoice','invoice_support','receipt') and (select private.is_admin())))
  ));

commit;
