import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import {
  countries, plantTypes, productServices, readDirectory, reportStatuses, states, transportModes, vehicles, workStatuses,
  type Customer, type Database, type Job, type Person, type Site,
} from "../../lib/operations";
import { saveCustomer, saveJob, saveSite } from "./operations-actions";
import { JobLocation, SaveForm } from "./save-form";

type Query = { q?: string; view?: string; page?: string; saved?: string };
type Engagement = {
  id: number; job_number: string; customer_name: string; site_name: string; lead_name: string | null;
  start_date: string; work_status: string; report_status: string;
};

export function Panel({ children }: { children: ReactNode }) {
  return <section className="erp-panel">{children}</section>;
}

export function LoadError() {
  return <p role="alert" className="rounded-lg bg-red-50 p-4 text-red-800">Records could not be loaded. Refresh the page and try again.</p>;
}

export function Notice({ children }: { children: ReactNode }) {
  return <p role="status" className="rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-900">{children}</p>;
}

export function Text({ label, name, value, type = "text", required, options }: {
  label: string; name: string; value?: string | null; type?: string; required?: boolean; options?: string[];
}) {
  const list = options ? `${name}-options` : undefined;
  return <label className="erp-field">{label}
    <input className="erp-input" name={name} type={type} defaultValue={value ?? ""} required={required} maxLength={120} list={list} />
    {list && <datalist id={list}>{options?.map(option => <option key={option} value={option} />)}</datalist>}
  </label>;
}

export function Select({ label, name, options, value, required }: {
  label: string; name: string; options: string[]; value?: string | null; required?: boolean;
}) {
  return <label className="erp-field">{label}
    <select className="erp-input" name={name} defaultValue={value ?? ""} required={required}>
      <option value="">{required ? "Select an option" : "None selected"}</option>
      {options.map(option => <option key={option}>{option}</option>)}
    </select>
  </label>;
}

function PersonSelect({ label, name, people, selected }: {
  label: string; name: string; people: Person[]; selected?: string | null;
}) {
  return <label className="erp-field">{label}
    <select className="erp-input" name={name} defaultValue={selected ?? ""}>
      <option value="">Unassigned</option>
      {people.filter(person => person.active || person.id === selected).map(person =>
        <option key={person.id} value={person.id}>{person.employee_name}{!person.active && " (inactive)"}</option>
      )}
    </select>
  </label>;
}

export async function CustomerDirectory({ db, segments, query }: { db: Database; segments: string[]; query: Query }) {
  const [customerId, mode, siteId] = segments;
  if (!customerId) {
    const { data, error } = await db.from("customers").select("id, name").order("name").returns<Customer[]>();
    if (error) return <LoadError />;
    return <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(16rem,22rem)]">
      <div className="grid content-start gap-4">
        {query.saved === "customer" && <Notice>Customer saved.</Notice>}
        <Panel>
          <h2 className="erp-title">Customer directory</h2>
          {!data.length ? <p className="mt-3 text-slate-600">No customers yet. Add your first customer to create a site.</p>
            : <ul className="mt-2 divide-y divide-slate-200">
              {data.map(customer => <li key={customer.id} className="flex items-center justify-between gap-4 py-3">
                <span className="break-words font-medium">{customer.name}</span>
                <Link className="erp-secondary shrink-0" href={`/workspace/customers/${customer.id}`}>Manage</Link>
              </li>)}
            </ul>}
        </Panel>
      </div>
      <Panel>
        <h2 className="erp-title mb-4">Add customer</h2>
        <SaveForm action={saveCustomer.bind(null, null)} label="Add customer"><Text label="Customer name" name="name" required /></SaveForm>
      </Panel>
    </div>;
  }

  if (!/^[1-9][0-9]{0,18}$/.test(customerId)
    || (mode && (mode !== "sites" || !siteId || (siteId !== "new" && !/^[1-9][0-9]{0,18}$/.test(siteId))))
    || segments.length > 3) notFound();

  const [customer, siteRows] = await Promise.all([
    db.from("customers").select("id, name").eq("id", customerId).maybeSingle<Customer>(),
    db.from("sites").select("id, customer_id, name, state, country").eq("customer_id", customerId).order("name").returns<Site[]>(),
  ]);
  if (customer.error || siteRows.error) return <LoadError />;
  if (!customer.data) notFound();
  const editSite = siteRows.data.find(site => String(site.id) === siteId);
  if (siteId && siteId !== "new" && !editSite) notFound();
  const customerHref = `/workspace/customers/${customerId}`;

  return <div className="grid gap-5">
    <div><Link className="erp-link" href="/workspace/customers">All customers</Link></div>
    {query.saved === "site" && <Notice>Site saved.</Notice>}
    {mode ? <Panel>
      <h2 className="erp-title mb-4">{editSite ? "Edit site" : "Add site"} · {customer.data.name}</h2>
      <SaveForm action={saveSite.bind(null, customerId, editSite ? String(editSite.id) : null)} label="Save site">
        <Text label="Site name" name="name" value={editSite?.name} required />
        <div className="grid gap-4 sm:grid-cols-2">
          <Text label="State" name="state" value={editSite?.state} options={states} required />
          <Text label="Country" name="country" value={editSite?.country} options={countries} required />
        </div>
        <Link className="erp-link" href={customerHref}>Cancel</Link>
      </SaveForm>
    </Panel> : <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(16rem,22rem)]">
      <Panel>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="erp-title">Sites · {customer.data.name}</h2>
          <Link className="erp-primary" href={`${customerHref}/sites/new`}>Add site</Link>
        </div>
        {!siteRows.data.length ? <p className="mt-4 text-slate-600">This customer has no sites yet.</p>
          : <ul className="mt-2 divide-y divide-slate-200">
            {siteRows.data.map(site => <li key={site.id} className="flex items-center justify-between gap-4 py-3">
              <div className="min-w-0 break-words"><p className="font-medium">{site.name}</p><p className="text-sm text-slate-600">{site.state}, {site.country}</p></div>
              <Link className="erp-secondary shrink-0" href={`${customerHref}/sites/${site.id}`}>Edit site</Link>
            </li>)}
          </ul>}
      </Panel>
      <Panel>
        <h2 className="erp-title mb-4">Edit customer</h2>
        <SaveForm action={saveCustomer.bind(null, customerId)} label="Save customer"><Text label="Customer name" name="name" value={customer.data.name} required /></SaveForm>
      </Panel>
    </div>}
  </div>;
}

const pageSize = 25;

export async function Engagements({ db, query }: { db: Database; query: Query }) {
  const search = typeof query.q === "string" ? query.q.trim().slice(0, 120) : "";
  const showAll = query.view === "all";
  const page = /^[1-9][0-9]{0,6}$/.test(query.page ?? "") ? Number(query.page) : 1;
  const offset = (page - 1) * pageSize;
  const escaped = search.replace(/[\\%_]/g, "\\$&");
  let request = db.from("current_engagements")
    .select("id, job_number, customer_name, site_name, lead_name, start_date, work_status, report_status", { count: "exact" });
  if (!showAll) request = request.eq("active", true);
  if (search) request = request.ilike("search_text", `%${escaped}%`);

  const [jobs, total, active, reports] = await Promise.all([
    request.order("start_date", { ascending: false }).order("id", { ascending: false })
      .range(offset, offset + pageSize - 1).returns<Engagement[]>(),
    db.from("current_engagements").select("id", { count: "exact", head: true }),
    db.from("current_engagements").select("id", { count: "exact", head: true }).eq("active", true),
    db.from("current_engagements").select("id", { count: "exact", head: true }).in("report_status", ["Reporting Not Started", "Reporting In Progress", "Report In Review"]),
  ]);

  if ([jobs, total, active, reports].some(result => result.error) || !jobs.data) return <LoadError />;
  const link = (all: boolean, targetPage = 1) => `/workspace/jobs?${new URLSearchParams({
    view: all ? "all" : "active", ...(search ? { q: search } : {}), ...(targetPage > 1 ? { page: String(targetPage) } : {}),
  })}`;

  return <div className="grid gap-5">
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
      {[["Active jobs", active.count], ["All jobs", total.count], ["Reports pending", reports.count]].map(([label, value]) =>
        <div key={label} className="erp-panel"><p className="text-sm font-medium text-slate-600">{label}</p><p className="mt-1 text-3xl font-semibold tabular-nums">{value}</p></div>
      )}
    </div>
    <Panel>
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="erp-title">Current engagements</h2>
        <Link className="erp-primary" href="/workspace/jobs/new">New job</Link>
      </header>
      <div className="my-5 flex flex-wrap items-end justify-between gap-4">
        <nav aria-label="Job views" className="flex gap-2">
          <Link className={showAll ? "erp-secondary" : "erp-tab-active"} href={link(false)} aria-current={!showAll ? "page" : undefined}>Active</Link>
          <Link className={showAll ? "erp-tab-active" : "erp-secondary"} href={link(true)} aria-current={showAll ? "page" : undefined}>All jobs</Link>
        </nav>
        <form action="/workspace/jobs" className="flex flex-wrap items-end gap-2">
          <input type="hidden" name="view" value={showAll ? "all" : "active"} />
          <label className="erp-field">Search by job number, customer or site
            <input className="erp-input sm:w-72" type="search" name="q" maxLength={120} defaultValue={search} />
          </label>
          <button className="erp-secondary">Search</button>
          {search && <Link className="erp-secondary" href={`/workspace/jobs?view=${showAll ? "all" : "active"}`}>Clear</Link>}
        </form>
      </div>
      {!jobs.data.length ? <p className="border-t border-slate-200 py-5 text-slate-600">No jobs match this view.</p>
        : <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-slate-600">
              <tr>{["Job number", "Customer and site", "Work status", "Report status", "Lead engineer", "Action"].map(label => <th key={label} scope="col" className="px-3 py-3 font-semibold">{label}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {jobs.data.map(job => <tr key={job.id}>
                <td className="px-3 py-4 font-semibold tabular-nums"><Link className="erp-link" href={`/workspace/jobs/${job.job_number}`}>{job.job_number}</Link></td>
                <td className="px-3 py-4">{job.customer_name}<br /><span className="text-slate-600">{job.site_name}</span></td>
                <td className="px-3 py-4"><span className="rounded bg-indigo-50 px-2 py-1 text-indigo-900">{job.work_status}</span></td>
                <td className="px-3 py-4">{job.report_status}</td>
                <td className="px-3 py-4">{job.lead_name ?? "Unassigned"}</td>
                <td className="px-3 py-4"><Link className="erp-link" aria-label={`Edit job ${job.job_number}`} href={`/workspace/jobs/${job.job_number}`}>Edit</Link></td>
              </tr>)}
            </tbody>
          </table>
        </div>}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm text-slate-600">
        <span>{jobs.count ?? 0} matching jobs</span>
        <nav aria-label="Job pages" className="flex gap-2">
          {page > 1 && <Link className="erp-secondary" href={link(showAll, page - 1)}>Previous</Link>}
          {offset + pageSize < (jobs.count ?? 0) && <Link className="erp-secondary" href={link(showAll, page + 1)}>Next</Link>}
        </nav>
      </div>
    </Panel>
  </div>;
}

export async function JobEditor({ db, keyValue, query }: { db: Database; keyValue: string; query: Query }) {
  if (keyValue !== "new" && !/^\d{7,23}$/.test(keyValue)) notFound();
  const creating = keyValue === "new";
  const [directory, people, jobResult, catalog] = await Promise.all([
    readDirectory(db),
    db.from("profiles").select("id, employee_name, active, role").order("employee_name").returns<(Person & { role: string })[]>(),
    creating ? null : db.from("jobs").select("*").eq("job_number", keyValue).maybeSingle<Job>(),
    db.from("vehicles").select("name").eq("active", true).order("name"),
  ]);
  if (directory.error || people.error || jobResult?.error) return <LoadError />;
  if (!creating && !jobResult?.data) notFound();
  const job = jobResult?.data;
  return <div className="grid gap-5">
    <div><Link className="erp-link" href="/workspace/jobs">Current engagements</Link></div>
    {query.saved === "created" && job && <Notice>Job {job.job_number} created.</Notice>}
    {query.saved === "updated" && job && <Notice>Job {job.job_number} updated.</Notice>}
    <Panel>
      <h2 className="erp-title mb-5">{job ? `Job ${job.job_number}` : "New job"}</h2>
      {!directory.sites.length ? <p>Add a site in the <Link className="erp-link" href="/workspace/customers">customer directory</Link> before creating a job.</p>
        : <SaveForm action={saveJob.bind(null, job?.job_number ?? null)} label={job ? "Save job" : "Create job"}>
          <JobLocation customers={directory.customers} sites={directory.sites} selectedSite={job?.site_id} />
          <div className="grid gap-4 border-t border-slate-200 pt-4 sm:grid-cols-2">
            <Select label="Product or service" name="product_service" options={productServices} value={job?.product_service} required />
            <Select label="Plant type" name="plant_type" options={plantTypes} value={job?.plant_type} />
            <Text label="Start date" name="start_date" type="date" value={job?.start_date} required />
            <Text label="Finish date" name="finish_date" type="date" value={job?.finish_date} />
            <Text label="Report finish date" name="report_finish_date" type="date" value={job?.report_finish_date} />
            <Select label="Transport mode" name="transport_mode" options={transportModes} value={job?.transport_mode} />
            <Text label="Vehicle details" name="vehicle_details" options={catalog.error ? vehicles : catalog.data.map(row => row.name)} value={job?.vehicle_details} />
            <label className="erp-field">Driver accompanied
              <select className="erp-input" name="driver_accompanied" defaultValue={job?.driver_accompanied == null ? "" : job.driver_accompanied ? "yes" : "no"}>
                <option value="">None selected</option><option value="yes">Yes</option><option value="no">No</option>
              </select>
            </label>
          </div>
          <div className="grid gap-4 border-t border-slate-200 pt-4 sm:grid-cols-2">
            <Select label="Work status" name="work_status" options={workStatuses} value={job?.work_status ?? workStatuses[0]} required />
            <Select label="Report status" name="report_status" options={reportStatuses} value={job?.report_status ?? reportStatuses[0]} required />
            <PersonSelect label="Lead engineer" name="lead_engineer_id" people={people.data?.filter(person => person.role !== "admin" || person.id === job?.lead_engineer_id) ?? []} selected={job?.lead_engineer_id} />
            <PersonSelect label="Report prepared by" name="report_prepared_by" people={people.data ?? []} selected={job?.report_prepared_by} />
            <PersonSelect label="Report reviewed by" name="report_reviewed_by" people={people.data ?? []} selected={job?.report_reviewed_by} />
          </div>
          <label className="erp-field">Machine and activity details
            <textarea className="erp-input" name="machine_activity_details" rows={3} maxLength={4000} defaultValue={job?.machine_activity_details ?? ""} />
          </label>
          <label className="erp-field">Remarks
            <textarea className="erp-input" name="remarks" rows={3} maxLength={4000} defaultValue={job?.remarks ?? ""} />
          </label>
        </SaveForm>}
    </Panel>
  </div>;
}
