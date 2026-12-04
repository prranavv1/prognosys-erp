import { randomUUID } from "node:crypto";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Database } from "../../lib/operations";
import { validId } from "../../lib/operations-server";
import { businessDate, expenseStatuses, expenseTypes, money } from "../../lib/finance";
import { DocumentUpload } from "./document-upload";
import { removeExpense, saveCommercial, saveExpense, saveInvoice, savePayment, saveQueueRemarks } from "./finance-actions";
import { InvoiceAmounts } from "./invoice-amounts";
import { LoadError, Notice, Panel, Select, Text } from "./operations-pages";
import { documentColumns, DocumentHistory, type JobDocument } from "./resource-pages";
import { SaveForm } from "./save-form";

export type FinanceQuery = { job?: string; expense?: string; mode?: string; q?: string; page?: string; saved?: string };
type JobContext = {
  job_id: number; job_number: string; customer_name: string; site_name: string; state: string; country: string;
  start_date: string; finish_date: string | null; report_finish_date: string | null; product_service: string;
  work_status: string; report_status: string;
};
type Invoice = JobContext & {
  id: number; invoice_number: string; invoice_date: string; due_date: string | null;
  net_amount: number; gst_amount: number; gross_amount: number; total_received: number; outstanding: number;
  payment_date: string | null; payment_status: string; invoice_age: number; overdue_days: number | null;
  remarks: string | null; quote_amount: number | null;
};
type Commercial = {
  quote_amount: number | null; quote_reference: string | null; quote_date: string | null;
  po_reference: string | null; po_date: string | null;
};
type Payment = { id: number; payment_date: string; amount: number; reference: string | null; remarks: string | null };
type Expense = { id: number; expense_type: string; amount: number; expense_date: string; payment_status: string; submitted_by: string | null };
type Awaiting = JobContext & { quote_amount: number | null; days_since_finish: number | null; remarks: string | null };

const pageSize = 25;
const invoiceHref = (id: number) => `/workspace/finance/invoices/${id}`;
const jobFinanceHref = (job: string) => `/workspace/jobs/${job}/finance`;

function FinanceIntro({ kind }: { kind: "issued" | "awaiting" | "receivable" }) {
  const content = {
    issued: ["Issued invoices", "Open a job to create an invoice, or select an issued invoice to record payments."],
    awaiting: ["Invoicing queue", "Track completed work awaiting an invoice and issued invoices still awaiting payment."],
    receivable: ["Collections", "Track balances on issued invoices. Age starts on the invoice date. Overdue days start after the due date."],
  }[kind];
  return <section className={`finance-intro finance-${kind}`}><h2 className="font-semibold">{content[0]}</h2>
    <p className="mt-1 text-sm">{content[1]}</p></section>;
}

function PaymentStatus({ value }: { value: string }) {
  return <span className={`status-pill ${value === "Paid (Payment Done)" ? "status-green"
    : value === "Partially Paid" ? "status-indigo" : "status-amber"}`}>{value}</span>;
}

function Summary({ job }: { job: JobContext }) {
  return <Panel>
    <h2 className="erp-title mb-3">Job {job.job_number}</h2>
    <dl className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
      {[
        ["Customer", job.customer_name], ["Site", `${job.site_name} · ${job.state}, ${job.country}`],
        ["Product or service", job.product_service], ["Start date", job.start_date], ["Finish date", job.finish_date],
        ["Work status", job.work_status], ["Report status", job.report_status], ["Report finish date", job.report_finish_date],
      ].map(([label, value]) => <div key={label}><dt className="text-slate-600">{label}</dt><dd className="font-medium">{value ?? "—"}</dd></div>)}
    </dl>
  </Panel>;
}

function Amount({ name, label, value, required = false }: { name: string; label: string; value?: number | null; required?: boolean }) {
  return <label className="erp-field">{label}<input className="erp-input" name={name} inputMode="decimal"
    maxLength={15} required={required} defaultValue={value ?? ""} /></label>;
}

function Remarks({ value }: { value?: string | null }) {
  return <label className="erp-field">Remarks<textarea className="erp-input" name="remarks" rows={2} maxLength={4000} defaultValue={value ?? ""} /></label>;
}

async function readContext(db: Database, jobNumber: string) {
  if (!/^\d{7,23}$/.test(jobNumber)) notFound();
  const result = await db.from("job_finance_context").select("*").eq("job_number", jobNumber).maybeSingle<JobContext>();
  if (!result.error && !result.data) notFound();
  return result;
}

function InvoiceForm({ jobId, invoice }: { jobId: number; invoice?: Invoice }) {
  return <SaveForm action={saveInvoice.bind(null, jobId, invoice?.id ?? null)} label={invoice ? "Save invoice" : "Create invoice"}>
    <div className="grid gap-3 sm:grid-cols-3">
      <Text name="invoice_number" label="Invoice number" value={invoice?.invoice_number} required />
      <Text name="invoice_date" label="Invoice date" type="date" value={invoice?.invoice_date ?? businessDate()} required />
      <Text name="due_date" label="Payment due date" type="date" value={invoice?.due_date} />
    </div>
    <InvoiceAmounts net={invoice ? String(invoice.net_amount) : ""} gst={invoice ? String(invoice.gst_amount) : "0"} />
    <Remarks value={invoice?.remarks} />
  </SaveForm>;
}

async function FinanceDocuments({ db, jobId, parentId, categories }: {
  db: Database; jobId: number; parentId: number | null; categories: [string, string][];
}) {
  const query = db.from("documents").select(documentColumns).eq("job_id", jobId)
    .in("category", categories.map(([category]) => category)).not("finalized_at", "is", null)
    .order("uploaded_at", { ascending: false });
  if (parentId !== null) query.eq(categories[0][0] === "receipt" ? "expense_id" : "invoice_id", parentId);
  const documents = await query.returns<JobDocument[]>();
  if (documents.error) return <LoadError />;
  return <div className="grid gap-5">
    <DocumentUpload key={`${jobId}:${parentId ?? "commercial"}`} jobId={jobId} finance={{ parentId, categories }} />
    <DocumentHistory documents={documents.data} />
  </div>;
}

export async function JobFinance({ db, jobNumber, saved }: { db: Database; jobNumber: string; saved?: string }) {
  const result = await readContext(db, jobNumber);
  if (result.error || !result.data) return <LoadError />;
  const job = result.data;
  const [commercial, invoices] = await Promise.all([
    db.from("job_commercial_details").select("*").eq("job_id", job.job_id).maybeSingle<Commercial>(),
    db.from("invoice_balances").select("*").eq("job_id", job.job_id).order("invoice_date", { ascending: false }).returns<Invoice[]>(),
  ]);
  if (commercial.error || invoices.error) return <LoadError />;
  const details = commercial.data;
  return <div className="grid gap-4">
    <Summary job={job} />
    <Link className="erp-link justify-self-start" href={`/workspace/finance/expenses?job=${jobNumber}`}>Manage job expenses</Link>
    {saved === "commercial" && <Notice>Quotation and purchase order saved.</Notice>}
    <Panel>
      <h2 className="erp-title mb-4">Quotation and purchase order</h2>
      <SaveForm action={saveCommercial.bind(null, job.job_id, jobNumber)} label="Save quote and PO">
        <div className="grid gap-3 sm:grid-cols-3">
          <Amount name="quote_amount" label="Quote amount (INR)" value={details?.quote_amount} />
          <Text name="quote_reference" label="Quote reference" value={details?.quote_reference} />
          <Text name="quote_date" label="Quote date" type="date" value={details?.quote_date} />
          <Text name="po_reference" label="PO reference" value={details?.po_reference} />
          <Text name="po_date" label="PO date" type="date" value={details?.po_date} />
        </div>
      </SaveForm>
      {details && <div className="mt-5 border-t border-slate-200 pt-4">
        <FinanceDocuments db={db} jobId={job.job_id} parentId={null} categories={[["quote", "Quotation"], ["purchase_order", "Purchase order"]]} />
      </div>}
    </Panel>
    <Panel>
      <h2 className="erp-title mb-3">Job invoices</h2>
      {invoices.data.length ? <InvoiceList invoices={invoices.data} /> : <p className="text-slate-600">No invoices issued for this job.</p>}
    </Panel>
    <Panel><h2 className="erp-title mb-4">Create invoice</h2><InvoiceForm jobId={job.job_id} /></Panel>
  </div>;
}

function InvoiceList({ invoices }: { invoices: Invoice[] }) {
  return <ul className="divide-y divide-slate-200">
    {invoices.map(invoice => <li key={invoice.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
      <div><Link className="erp-link" href={invoiceHref(invoice.id)}>{invoice.invoice_number}</Link>
        <p className="text-sm text-slate-600">Job {invoice.job_number} · {invoice.customer_name} · {invoice.invoice_date}</p></div>
      <div className="text-sm tabular-nums"><PaymentStatus value={invoice.payment_status} /><p className="mt-1">{money(invoice.outstanding)} outstanding</p></div>
    </li>)}
  </ul>;
}

export async function InvoiceDetail({ db, id, saved }: { db: Database; id: string; saved?: string }) {
  if (!validId(id)) notFound();
  const [result, payments] = await Promise.all([
    db.from("invoice_balances").select("*").eq("id", id).maybeSingle<Invoice>(),
    db.from("payments").select("id,payment_date,amount,reference,remarks").eq("invoice_id", id)
      .order("payment_date", { ascending: false }).order("id", { ascending: false }).returns<Payment[]>(),
  ]);
  if (result.error || payments.error) return <LoadError />;
  if (!result.data) notFound();
  const invoice = result.data;
  return <div className="grid gap-4">
    <Link className="erp-link justify-self-start" href={jobFinanceHref(invoice.job_number)}>Job finance</Link>
    {saved === "invoice" && <Notice>Invoice saved.</Notice>}
    {saved === "payment" && <Notice>Payment recorded.</Notice>}
    <Summary job={invoice} />
    <Panel>
      <h2 className="erp-title mb-3">Invoice {invoice.invoice_number}</h2>
      <dl className="mb-4 grid grid-cols-2 gap-3 tabular-nums sm:grid-cols-4">
        {[[ "Gross", money(invoice.gross_amount)], ["Received", money(invoice.total_received)], ["Outstanding", money(invoice.outstanding)], ["Payment status", invoice.payment_status]]
          .map(([label, value]) => <div key={label}><dt className="text-sm text-slate-600">{label}</dt><dd className="font-semibold">{value}</dd></div>)}
      </dl>
      <InvoiceForm key={`${invoice.id}:${invoice.net_amount}:${invoice.gst_amount}`} jobId={invoice.job_id} invoice={invoice} />
    </Panel>
    <Panel>
      <h2 className="erp-title mb-3">Payments</h2>
      {payments.data.length ? <ul className="mb-4 divide-y divide-slate-200">
        {payments.data.map(payment => <li key={payment.id} className="py-3">
          <p className="font-semibold tabular-nums">{money(payment.amount)} · {payment.payment_date}{payment.reference && ` · ${payment.reference}`}</p>
          {payment.remarks && <p className="text-sm text-slate-600">{payment.remarks}</p>}
        </li>)}
      </ul> : <p className="mb-4 text-slate-600">No payments recorded.</p>}
      {invoice.outstanding > 0 && <SaveForm key={String(invoice.total_received)} action={savePayment.bind(null, invoice.id, randomUUID())} label="Record payment">
        <div className="grid gap-3 sm:grid-cols-3">
          <Amount name="amount" label="Payment amount (INR)" required />
          <Text name="payment_date" label="Payment date" type="date" value={businessDate()} required />
          <Text name="reference" label="Payment reference" />
        </div>
        <Remarks />
      </SaveForm>}
    </Panel>
    <Panel><h2 className="erp-title mb-4">Invoice documents</h2>
      <FinanceDocuments db={db} jobId={invoice.job_id} parentId={invoice.id} categories={[["invoice", "Invoice"], ["invoice_support", "Supporting document"]]} />
    </Panel>
  </div>;
}

const getSearch = (query: FinanceQuery) => typeof query.q === "string" ? query.q.trim().slice(0, 120) : "";
const escapeSearch = (value: string) => value.replace(/[\\%_]/g, "\\$&");

function Search({ route, value }: { route: string; value: string }) {
  return <form action={route} className="mb-4 flex flex-wrap items-end gap-2">
    <label className="erp-field">Search by job number, customer or site
      <input className="erp-input sm:w-72" type="search" name="q" maxLength={120} defaultValue={value} />
    </label>
    <button className="erp-secondary">Search</button>
  </form>;
}

async function JobPicker({ db, mode, query }: { db: Database; mode: "invoices" | "expenses"; query: FinanceQuery }) {
  const route = `/workspace/finance/${mode}`;
  const search = getSearch(query);
  const request = db.from("current_engagements").select("job_number,customer_name,site_name");
  if (search) request.ilike("search_text", `%${escapeSearch(search)}%`);
  const rows = await request.order("id", { ascending: false }).limit(25);
  if (rows.error) return <LoadError />;
  return <Panel>
    <h2 className="erp-title mb-3">Find a job</h2>
    <Search route={route} value={search} />
    {rows.data.length ? <ul className="divide-y divide-slate-200">
      {rows.data.map(job => <li key={job.job_number} className="flex flex-wrap items-center justify-between gap-2 py-3">
        <p>{job.job_number} · {job.customer_name} · {job.site_name}</p>
        <Link className="erp-secondary" href={mode === "invoices" ? jobFinanceHref(job.job_number) : `${route}?job=${job.job_number}`}>Open job</Link>
      </li>)}
    </ul> : <p className="text-slate-600">No matching jobs.</p>}
  </Panel>;
}

export async function InvoiceDirectory({ db, query }: { db: Database; query: FinanceQuery }) {
  const invoices = await db.from("invoice_balances").select("*").order("invoice_date", { ascending: false }).order("id", { ascending: false })
    .limit(25).returns<Invoice[]>();
  if (invoices.error) return <LoadError />;
  return <div className="grid gap-4">
    <FinanceIntro kind="issued" />
    <JobPicker db={db} mode="invoices" query={query} />
    <Panel><h2 className="erp-title mb-3">Recent invoices</h2>
      {invoices.data.length ? <InvoiceList invoices={invoices.data} /> : <p className="text-slate-600">No invoices yet.</p>}
    </Panel>
  </div>;
}

export async function Expenses({ db, query }: { db: Database; query: FinanceQuery }) {
  if (!query.job) return <JobPicker db={db} mode="expenses" query={query} />;
  const context = await readContext(db, query.job);
  if (context.error || !context.data) return <LoadError />;
  const job = context.data;
  const base = `/workspace/finance/expenses?job=${job.job_number}`;
  const [rows, people] = await Promise.all([
    db.from("expenses").select("id,expense_type,amount,expense_date,payment_status,submitted_by").eq("job_id", job.job_id)
      .is("deleted_at", null).order("expense_date", { ascending: false }).order("id", { ascending: false }).returns<Expense[]>(),
    db.from("profiles").select("id,employee_name,active").neq("role", "admin").order("employee_name"),
  ]);
  if (rows.error || people.error) return <LoadError />;
  const expense = query.expense ? rows.data.find(row => String(row.id) === query.expense) : undefined;
  if (query.expense && !expense) notFound();
  const editing = Boolean(expense) && query.mode === "edit";
  const creating = !expense && query.mode === "new";
  const viewingReceipts = Boolean(expense) && query.mode === "receipts";
  return <div className="grid gap-4">
    <div className="flex flex-wrap gap-3"><Link className="erp-link" href="/workspace/finance/expenses">Find another job</Link>
      <Link className="erp-link" href={jobFinanceHref(job.job_number)}>Job finance</Link></div>
    <Summary job={job} />
    {query.saved === "expense" && <Notice>Expense saved.</Notice>}
    {query.saved === "removed" && <Notice>Expense removed.</Notice>}
    <Panel><header className="mb-3 flex flex-wrap items-center justify-between gap-3">
      <h2 className="erp-title">Job expenses</h2>
      <Link className="erp-primary" href={`${base}&mode=new`}>Add expense</Link>
    </header>
      {rows.data.length ? <ul className="divide-y divide-slate-200">
        {rows.data.map(row => <li key={row.id} className="flex flex-wrap justify-between gap-3 py-3">
          <div><p className="font-semibold">{row.expense_type} · {money(row.amount)}</p><p className="text-sm text-slate-600">{row.expense_date} · {row.payment_status}</p></div>
          <div className="flex flex-wrap gap-2">
            <Link className="erp-secondary" href={`${base}&expense=${row.id}&mode=edit`}>Edit</Link>
            <Link className="erp-secondary" href={`${base}&expense=${row.id}&mode=receipts`}>View Receipts</Link>
          </div>
        </li>)}
      </ul> : <p className="text-slate-600">No expenses for this job.</p>}
    </Panel>
    {(creating || editing) && <Panel>
      <h2 className="erp-title mb-4">{editing ? "Edit expense" : "Add expense"}</h2>
      <SaveForm key={expense?.id ?? "new"} action={saveExpense.bind(null, job.job_id, job.job_number, expense?.id ?? null)} label="Save expense" cancelHref={base}>
        <div className="grid gap-3 sm:grid-cols-2">
          <Select name="expense_type" label="Expense type" options={expenseTypes} value={expense?.expense_type} required />
          <Amount name="amount" label="Amount (INR)" value={expense?.amount} required />
          <Text name="expense_date" label="Expense date" type="date" value={expense?.expense_date ?? businessDate()} required />
          <Select name="payment_status" label="Payment status" options={expenseStatuses} value={expense?.payment_status ?? expenseStatuses[0]} required />
          <label className="erp-field">Submitted by
            <select className="erp-input" name="submitted_by" defaultValue={expense?.submitted_by ?? ""}>
              <option value="">None selected</option>
              {people.data.filter(person => person.active || person.id === expense?.submitted_by).map(person =>
                <option key={person.id} value={person.id}>{person.employee_name}</option>)}
            </select>
          </label>
        </div>
      </SaveForm>
      {expense && <details className="mt-4 border-t border-slate-200 pt-3">
        <summary className="cursor-pointer text-sm font-semibold text-red-800">Remove expense</summary>
        <p className="my-2 text-sm text-slate-600">This removes the expense from the active list and keeps its receipts for audit history.</p>
        <SaveForm action={removeExpense.bind(null, job.job_id, job.job_number, expense.id)} label="Confirm removal" />
      </details>}
    </Panel>}
    {viewingReceipts && expense && <Panel><header className="mb-4 flex flex-wrap items-center justify-between gap-2">
      <h2 className="erp-title">Receipts · {expense.expense_type} · {money(expense.amount)}</h2>
      <Link className="erp-secondary" href={base}>Close receipts</Link>
    </header>
      <FinanceDocuments db={db} jobId={job.job_id} parentId={expense.id} categories={[["receipt", "Expense receipt"]]} />
    </Panel>}
  </div>;
}

function QueueRemarks({ id, awaiting, back, value }: { id: number; awaiting: boolean; back: string; value: string | null }) {
  return <details className="min-w-44">
    <summary className="cursor-pointer break-words text-indigo-800">{value || "Add remarks"}</summary>
    <div className="mt-2"><SaveForm action={saveQueueRemarks.bind(null, String(id), awaiting, back)} label="Save remarks"><Remarks value={value} /></SaveForm></div>
  </details>;
}

const queueCell = "px-3 py-3 align-top";

export async function FinanceQueue({ db, pending, query }: { db: Database; pending: boolean; query: FinanceQuery }) {
  const route = pending ? "/workspace/finance/pending-invoices" : "/workspace/finance/receivables";
  const jobNumber = pending && typeof query.job === "string" ? query.job.trim().slice(0, 23) : "";
  const page = typeof query.page === "string" && /^[1-9][0-9]{0,5}$/.test(query.page) ? Number(query.page) : 1;
  function queueHref(target: number) {
    const params = new URLSearchParams();
    if (jobNumber) params.set("job", jobNumber);
    if (target > 1) params.set("page", String(target));
    return params.size ? `${route}?${params}` : route;
  }
  const back = queueHref(page);
  const start = (page - 1) * pageSize;
  const issuedQuery = db.from("invoice_balances").select("*", { count: "exact" }).gt("outstanding", 0);
  const awaitingQuery = db.from("jobs_awaiting_invoice").select("*", { count: "exact" });
  if (jobNumber) {
    issuedQuery.eq("job_number", jobNumber);
    awaitingQuery.eq("job_number", jobNumber);
  }
  const [outstanding, awaiting, aged30, aged60] = await Promise.all([
    issuedQuery
      .order("invoice_date").order("id").range(start, start + pageSize - 1).returns<Invoice[]>(),
    pending ? awaitingQuery.order("finish_date", { ascending: false, nullsFirst: false })
      .order("job_id", { ascending: false }).range(start, start + pageSize - 1).returns<Awaiting[]>() : null,
    pending ? null : db.from("invoice_balances").select("id", { count: "exact", head: true }).gt("outstanding", 0).gte("invoice_age", 30),
    pending ? null : db.from("invoice_balances").select("id", { count: "exact", head: true }).gt("outstanding", 0).gte("invoice_age", 60),
  ]);
  if (!pending && (outstanding.error || aged30?.error || aged60?.error)) return <LoadError />;
  const totalPages = Math.ceil(Math.max(outstanding.count ?? 0, awaiting?.count ?? 0) / pageSize);
  return <div className="grid gap-4">
    <FinanceIntro kind={pending ? "awaiting" : "receivable"} />
    {query.saved === "remarks" && <Notice>Remarks saved.</Notice>}
    {!pending && <div className="grid gap-3 sm:grid-cols-3">
      {[[ "Outstanding invoices", outstanding.count], ["Invoice age 30+ days", aged30?.count], ["Invoice age 60+ days", aged60?.count]].map(([label, count]) =>
        <Panel key={label}><p className="text-sm text-slate-600">{label}</p><p className="text-2xl font-semibold tabular-nums">{count}</p></Panel>)}
    </div>}
    {pending && <Panel>
      <form action={route} className="mb-4 flex flex-wrap items-end gap-2">
        <label className="erp-field">Job number
          <input className="erp-input" name="job" type="search" inputMode="numeric" pattern="[0-9]+" maxLength={23} defaultValue={jobNumber} />
        </label>
        <button className="erp-secondary">Find job</button>
        {jobNumber && <Link className="erp-secondary" href={route}>Clear</Link>}
      </form>
      <h2 className="erp-title mb-3">Awaiting invoice{awaiting?.error ? "" : ` · ${awaiting?.count ?? 0}`}</h2>
      {awaiting?.error ? <LoadError /> : awaiting?.data?.length ? <div className="overflow-x-auto"><table className="w-full text-left text-sm">
        <thead className="bg-slate-50"><tr>{["Job", "Customer and site", "Job finish", "Report status", "Quote / estimated pending", "Days since finish", "Remarks"].map(label =>
          <th scope="col" className={queueCell} key={label}>{label}</th>)}</tr></thead>
        <tbody className="divide-y divide-slate-200">{awaiting.data.map(row => <tr key={row.job_id}>
          <td className={queueCell}><Link className="erp-link" href={jobFinanceHref(row.job_number)}>{row.job_number}</Link></td>
          <td className={queueCell}>{row.customer_name}<br />{row.site_name}</td>
          <td className={queueCell}>{row.finish_date ?? "—"}</td><td className={queueCell}>{row.report_status}</td>
          <td className={queueCell}>{money(row.quote_amount)}</td><td className={queueCell}>{row.days_since_finish ?? "—"}</td>
          <td className={queueCell}><QueueRemarks id={row.job_id} awaiting back={back} value={row.remarks} /></td>
        </tr>)}</tbody>
      </table></div> : <p className="text-slate-600">No jobs awaiting an invoice on this page.</p>}
    </Panel>}
    <Panel>
      <header className="mb-3 flex flex-wrap items-center justify-between gap-2"><h2 className="erp-title">{pending ? "Issued invoices awaiting payment" : "Outstanding issued invoices"}</h2>
        <a className="erp-secondary" href={back}>Refresh</a></header>
      {outstanding.error ? <LoadError /> : outstanding.data.length ? <div className="overflow-x-auto"><table className="w-full text-left text-sm">
        <thead className="bg-slate-50"><tr>{["Job / invoice", "Customer and site", "Job finish / report", "Invoice / due date", "Gross / outstanding", ...(pending ? ["Quote"] : []), "Status / age / overdue", "Remarks"].map(label =>
          <th scope="col" className={queueCell} key={label}>{label}</th>)}</tr></thead>
        <tbody className="divide-y divide-slate-200">{outstanding.data.map(row => <tr key={row.id}>
          <td className={queueCell}>{row.job_number}<br /><Link className="erp-link" href={invoiceHref(row.id)}>{row.invoice_number}</Link></td>
          <td className={queueCell}>{row.customer_name}<br />{row.site_name}</td>
          <td className={queueCell}>{row.finish_date ?? "—"}<br />{row.report_status}</td>
          <td className={queueCell}>{row.invoice_date}<br />{row.due_date ?? "—"}</td>
          <td className={queueCell}>{money(row.gross_amount)}<br /><span className="font-semibold">{money(row.outstanding)}</span></td>
          {pending && <td className={queueCell}>{money(row.quote_amount)}</td>}
          <td className={queueCell}><PaymentStatus value={row.payment_status} /><p className="mt-1">{row.invoice_age} days old{row.overdue_days ? ` · ${row.overdue_days} days overdue` : ""}</p></td>
          <td className={queueCell}><QueueRemarks id={row.id} awaiting={false} back={back} value={row.remarks} /></td>
        </tr>)}</tbody>
      </table></div> : <p className="text-slate-600">No outstanding invoices on this page.</p>}
    </Panel>
    {totalPages > 1 && <nav aria-label="Finance pages" className="flex items-center gap-3 text-sm">
      {page > 1 && <Link className="erp-secondary" href={queueHref(page - 1)}>Previous</Link>}
      <span>Page {page} of {totalPages}</span>
      {page < totalPages && <Link className="erp-secondary" href={queueHref(page + 1)}>Next</Link>}
    </nav>}
  </div>;
}
