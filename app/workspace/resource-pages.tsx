import Link from "next/link";
import { notFound } from "next/navigation";
import type { Database, Person } from "../../lib/operations";
import { assetTypes, validId } from "../../lib/operations-server";
import { DocumentUpload } from "./document-upload";
import { LoadError, Notice, Panel, Select, Text } from "./operations-pages";
import { changeReport, changeResources, saveAsset, saveEngineer } from "./resource-actions";
import { SaveForm } from "./save-form";

type Engineer = Person & { username: string; email: string; role: string };
type Asset = { id: number; asset_number: string; asset_type: string; available_location: string };
type Assignment = { id: number; job_id: number; asset_id: number; assigned_at: string; returned_at: string | null };
type Engagement = { id: number; job_number: string; customer_name: string; site_name: string; lead_name: string | null; start_date: string; work_status: string };
type ReportJob = { id: number; job_number: string; lead_engineer_id: string | null; work_status: string; report_status: string; report_finish_date: string | null; report_prepared_by: string | null; report_reviewed_by: string | null };
export type JobDocument = { id: number; job_id: number; original_file_name: string; category: string; file_size: number; uploaded_at: string; uploaded_by: string };

const assetColumns = "id,asset_number,asset_type,available_location";
const assignmentColumns = "id,job_id,asset_id,assigned_at,returned_at";
export const documentColumns = "id,job_id,original_file_name,category,file_size,uploaded_at,uploaded_by";
const reportColumns = "id,job_number,lead_engineer_id,work_status,report_status,report_finish_date,report_prepared_by,report_reviewed_by";

export function JobTabs({ jobNumber, active }: { jobNumber: string; active: string }) {
  const base = `/workspace/jobs/${jobNumber}`;
  return <nav aria-label="Job sections" className="mb-5 flex flex-wrap gap-2">
    {[["overview", "Overview", base], ["resources", "Team & instruments", base + "/resources"], ["reports", "Reports & files", base + "/reports"], ["finance", "Finance", base + "/finance"], ["activity", "Activity", base + "/activity"]].map(([key, label, href]) =>
      <Link key={key} href={href} aria-current={active === key ? "page" : undefined} className={active === key ? "erp-tab-active" : "erp-secondary"}>{label}</Link>
    )}
  </nav>;
}

export async function EngineerDirectory({ db, id, saved }: { db: Database; id?: string; saved?: string }) {
  if (id && !/^[a-f0-9-]{36}$/i.test(id)) notFound();
  const request = db.from("profiles").select("id,employee_name,username,email,role,active").neq("role", "admin");
  const rows = await (id ? request.eq("id", id) : request).order("employee_name").returns<Engineer[]>();
  if (rows.error) return <LoadError />;
  if (id) {
    const engineer = rows.data[0];
    if (!engineer) notFound();
    return <div className="grid gap-4">
      <Link className="erp-link" href="/workspace/people">Engineer directory</Link>
      <Panel>
        <h2 className="erp-title mb-3">Edit engineer</h2>
        <p className="mb-4 text-slate-600">{engineer.email}</p>
        <SaveForm action={saveEngineer.bind(null, engineer.id)} label="Save engineer">
          <Text name="employee_name" label="Employee name" value={engineer.employee_name} required />
          <Text name="username" label="Username" value={engineer.username} required />
        </SaveForm>
      </Panel>
    </div>;
  }
  return <div className="grid gap-4">
    {saved === "engineer" && <Notice>Engineer saved.</Notice>}
    <Panel>
      <h2 className="erp-title mb-3">Engineer directory</h2>
      {rows.data.length ? <ul className="divide-y divide-slate-200">
        {rows.data.map(engineer => <li key={engineer.id} className="flex flex-wrap items-center justify-between gap-3 py-4">
          <div className="min-w-0 break-words">
            <p className="font-semibold">{engineer.employee_name}</p>
            <p className="text-sm text-slate-600">{engineer.email} · {engineer.role === "senior_engineer" ? "Senior Engineer" : "Junior Engineer"} · {engineer.active ? "Active" : "Inactive"}</p>
          </div>
          <Link className="erp-secondary" href={`/workspace/people/${engineer.id}`}>Edit profile</Link>
        </li>)}
      </ul> : <p>No engineers are provisioned yet.</p>}
    </Panel>
  </div>;
}

export async function Instruments({ db, id, saved }: { db: Database; id?: string; saved?: string }) {
  if (id && id !== "new" && !validId(id)) notFound();
  if (id) {
    const item = id === "new" ? null : await db.from("assets").select(assetColumns).eq("id", id).maybeSingle<Asset>();
    if (item?.error) return <LoadError />;
    if (item && !item.data) notFound();
    const asset = item?.data;
    return <div className="grid gap-4">
      <Link className="erp-link" href="/workspace/instruments">Instrument inventory</Link>
      <Panel>
        <h2 className="erp-title mb-4">{asset ? "Edit instrument" : "Add instrument"}</h2>
        <SaveForm action={saveAsset.bind(null, asset ? String(asset.id) : null)} label="Save instrument">
          <Text label="Asset number" name="asset_number" value={asset?.asset_number} required />
          <Select label="Asset type" name="asset_type" options={assetTypes} value={asset?.asset_type} required />
          <Text label="Available location" name="available_location" value={asset?.available_location} required />
        </SaveForm>
      </Panel>
    </div>;
  }
  const [assets, assignments, jobs] = await Promise.all([
    db.from("assets").select(assetColumns).order("asset_number").returns<Asset[]>(),
    db.from("job_assets").select(assignmentColumns).is("returned_at", null).returns<Assignment[]>(),
    db.from("current_engagements").select("id,job_number,customer_name,site_name,lead_name,start_date,work_status").returns<Engagement[]>(),
  ]);
  if (assets.error || assignments.error || jobs.error) return <LoadError />;
  const assigned = new Map(assignments.data.map(row => [row.asset_id, row]));
  const jobById = new Map(jobs.data.map(job => [job.id, job]));
  return <div className="grid gap-4">
    {saved === "instrument" && <Notice>Instrument saved.</Notice>}
    <Panel>
      <header className="mb-4 flex flex-wrap items-center justify-between gap-3"><h2 className="erp-title">Instrument inventory</h2>
        <Link className="erp-primary" href="/workspace/instruments/new">Add instrument</Link>
      </header>
      {assets.data.length ? <ul className="divide-y divide-slate-200">
        {assets.data.map(asset => {
          const allocation = assigned.get(asset.id);
          const job = allocation && jobById.get(allocation.job_id);
          return <li key={asset.id} className="flex flex-wrap items-center justify-between gap-3 py-4">
            <div>
              <p className="font-semibold">{asset.asset_number} <span className="font-normal text-slate-600">· {asset.asset_type}</span></p>
              {job ? <p className="text-sm text-slate-600">In use · <Link className="erp-link" href={`/workspace/jobs/${job.job_number}/resources`}>{job.job_number}</Link> · {job.customer_name}, {job.site_name} · {job.start_date} · {job.lead_name ?? "Unassigned lead"} · {job.work_status}</p>
                : <p className="text-sm text-slate-600">{allocation ? "In use" : `Available · ${asset.available_location}`}</p>}
            </div>
            <Link className="erp-secondary" href={`/workspace/instruments/${asset.id}`}>Edit</Link>
          </li>;
        })}
      </ul> : <p>No instruments in inventory yet.</p>}
    </Panel>
  </div>;
}

async function readJob(db: Database, jobNumber: string) {
  if (!/^\d{7,23}$/.test(jobNumber)) notFound();
  const result = await db.from("jobs").select(reportColumns).eq("job_number", jobNumber).maybeSingle<ReportJob>();
  if (!result.error && !result.data) notFound();
  return result;
}

export async function JobActivity({ db, jobNumber }: { db: Database; jobNumber: string }) {
  const job = await readJob(db, jobNumber);
  if (job.error || !job.data) return <LoadError />;
  const id = job.data.id;
  const events = await db.from("audit_events").select("id,operation,entity,occurred_at,summary,profiles(employee_name)")
    .or(`and(entity.eq.jobs,summary.eq.Record ID ${id}),and(entity.in.(job_resources,job_commercial_details),summary.eq.Job ID ${id}),and(entity.in.(job_assets,documents),summary.like.* job ${id})`)
    .order("occurred_at", { ascending: false }).order("id", { ascending: false }).limit(50)
    .returns<{ id: number; operation: string; entity: string; occurred_at: string; summary: string; profiles: { employee_name: string } | null }[]>();
  if (events.error) return <LoadError />;
  const labels: Record<string, string> = { jobs: "Job", job_resources: "Team and tests", job_commercial_details: "Quote and PO", job_assets: "Instrument", documents: "Document" };
  const date = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });
  return <Panel><h2 className="erp-title mb-3">Recent activity · {jobNumber}</h2>
    {events.data.length ? <ul className="divide-y divide-slate-200">
      {events.data.map(event => <li key={event.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
        <div><p className="font-semibold">{labels[event.entity]} <span className="capitalize text-slate-600">{event.operation}</span></p>
          <p className="text-sm text-slate-600">{event.profiles?.employee_name ?? "System"} · {event.summary}</p></div>
        <time className="text-sm text-slate-600" dateTime={event.occurred_at}>{date.format(new Date(event.occurred_at))}</time>
      </li>)}
    </ul> : <p className="text-slate-600">No recorded activity for this job.</p>}
  </Panel>;
}

export async function JobResources({ db, jobNumber, saved }: { db: Database; jobNumber: string; saved?: string }) {
  const job = await readJob(db, jobNumber);
  if (job.error || !job.data) return <LoadError />;
  const target = job.data;
  const [engineers, supporting, assets, assignments, tests, selectedTests] = await Promise.all([
    db.from("profiles").select("id,employee_name,active").neq("role", "admin").order("employee_name").returns<Person[]>(),
    db.from("job_engineers").select("engineer_id").eq("job_id", target.id),
    db.from("assets").select(assetColumns).order("asset_number").returns<Asset[]>(),
    db.from("job_assets").select(assignmentColumns).or(`returned_at.is.null,job_id.eq.${target.id}`).order("assigned_at", { ascending: false }).returns<Assignment[]>(),
    db.from("test_types").select("id,name").order("name"),
    db.from("job_tests").select("test_type_id").eq("job_id", target.id),
  ]);
  if (engineers.error || supporting.error || assets.error || assignments.error || tests.error || selectedTests.error) return <LoadError />;
  const supporters = new Set(supporting.data.map(row => row.engineer_id));
  const planned = new Set(selectedTests.data.map(row => row.test_type_id));
  const inUse = new Set(assignments.data.filter(row => !row.returned_at).map(row => row.asset_id));
  const available = assets.data.filter(asset => !inUse.has(asset.id));
  const byAsset = new Map(assets.data.map(asset => [asset.id, asset]));
  const jobAssignments = assignments.data.filter(row => row.job_id === target.id);
  const lead = engineers.data.find(engineer => engineer.id === target.lead_engineer_id);
  return <div className="grid gap-4">
    {saved && ["team","assign","return"].includes(saved) && <Notice>{saved === "team" ? "Team and tests saved." : saved === "assign" ? "Instrument assigned." : "Instrument returned."}</Notice>}
    <Panel>
      <h2 className="erp-title mb-2">Team and planned tests · {jobNumber}</h2>
      <p className="mb-4 text-sm text-slate-600">Lead engineer · {lead?.employee_name ?? "Unassigned"}. <Link className="erp-link" href={`/workspace/jobs/${jobNumber}`}>Edit lead</Link></p>
      <SaveForm action={changeResources.bind(null, target.id, jobNumber, "team")} label="Save team and tests">
        <fieldset className="grid gap-2"><legend className="mb-2 font-medium">Supporting engineers</legend>
          {engineers.data.filter(person => person.id !== target.lead_engineer_id && (person.active || supporters.has(person.id))).map(person =>
            <label key={person.id} className="flex items-center gap-2">
              <input type="checkbox" name="supporting" value={person.id} defaultChecked={supporters.has(person.id)} />
              {person.employee_name}{!person.active && " (inactive)"}
            </label>
          )}
        </fieldset>
        <fieldset className="grid gap-2"><legend className="mb-2 font-medium">Planned tests</legend>
          {tests.data.map(test => <label key={test.id} className="flex items-center gap-2">
            <input type="checkbox" name="tests" value={test.id} defaultChecked={planned.has(test.id)} />{test.name}
          </label>)}
        </fieldset>
      </SaveForm>
    </Panel>
    <Panel>
      <h2 className="erp-title mb-4">Instruments</h2>
      {available.length ? <SaveForm action={changeResources.bind(null, target.id, jobNumber, "assign")} label="Assign instrument">
        <label className="erp-field">Available instrument
          <select className="erp-input" name="id" required><option value="">Choose an instrument</option>
            {available.map(asset => <option key={asset.id} value={asset.id}>{asset.asset_number} · {asset.asset_type} · {asset.available_location}</option>)}
          </select>
        </label>
      </SaveForm> : <p className="text-slate-600">No instruments available for assignment.</p>}
      {jobAssignments.length > 0 && <ul className="mt-4 divide-y divide-slate-200 border-t border-slate-200">
        {jobAssignments.map(row => <li key={row.id} className="grid gap-3 py-3">
          <p className="font-medium">{byAsset.get(row.asset_id)?.asset_number ?? "Instrument"} · {row.returned_at ? "Returned" : "In use"}</p>
          {!row.returned_at && <SaveForm action={changeResources.bind(null, target.id, jobNumber, "return")} label="Return instrument">
            <input type="hidden" name="id" value={row.id} />
            <Text name="location" label="Return location" value={byAsset.get(row.asset_id)?.available_location} required />
          </SaveForm>}
        </li>)}
      </ul>}
    </Panel>
  </div>;
}

const documentLabels: Record<string, string> = {
  job_report: "Job report", job_support: "Supporting document", quote: "Quotation",
  purchase_order: "Purchase order", invoice: "Invoice", invoice_support: "Invoice supporting document", receipt: "Expense receipt",
};

export function DocumentHistory({ documents, jobNumbers, uploaderNames }: { documents: JobDocument[]; jobNumbers?: Map<number, string>; uploaderNames?: Map<string, string> }) {
  if (!documents.length) return <p className="text-slate-600">No documents uploaded yet.</p>;
  return <ul className="divide-y divide-slate-200">
    {documents.map(doc => <li key={doc.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
      <div className="min-w-0 break-all">
        <p className="font-semibold">{doc.original_file_name}</p>
        <p className="text-sm text-slate-600">{documentLabels[doc.category] ?? "Document"}
          {jobNumbers?.has(doc.job_id) && ` · Job ${jobNumbers.get(doc.job_id)}`} · {Math.ceil(doc.file_size / 1024)} KB
          {" · "}{new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" }).format(new Date(doc.uploaded_at))}
          {uploaderNames?.has(doc.uploaded_by) && ` · ${uploaderNames.get(doc.uploaded_by)}`}
        </p>
      </div>
      <a className="erp-secondary" href={`/workspace/files/${doc.id}`}>Download</a>
    </li>)}
  </ul>;
}

async function AssignedJobDetails({ db, jobId }: { db: Database; jobId: number }) {
  const [location, details, assignments, tests] = await Promise.all([
    db.from("current_engagements").select("customer_name,site_name,start_date").eq("id", jobId).maybeSingle(),
    db.from("jobs").select("product_service,machine_activity_details,finish_date").eq("id", jobId).maybeSingle(),
    db.from("job_assets").select("assets(asset_number,asset_type)").eq("job_id", jobId).is("returned_at", null)
      .returns<{ assets: Pick<Asset, "asset_number" | "asset_type"> | null }[]>(),
    db.from("job_tests").select("test_types(name)").eq("job_id", jobId).returns<{ test_types: { name: string } | null }[]>(),
  ]);
  if (location.error || details.error || assignments.error || tests.error || !location.data || !details.data) return <LoadError />;
  const instruments = assignments.data.flatMap(row => row.assets ? [`${row.assets.asset_number} · ${row.assets.asset_type}`] : []);
  const plannedTests = tests.data.flatMap(row => row.test_types ? [row.test_types.name] : []);
  return <Panel>
    <h2 className="erp-title mb-3">Job details</h2>
    <dl className="grid gap-3 sm:grid-cols-2">
      <div><dt className="text-sm text-slate-600">Customer and site</dt><dd>{location.data.customer_name} · {location.data.site_name}</dd></div>
      <div><dt className="text-sm text-slate-600">Dates</dt><dd>{location.data.start_date}{details.data.finish_date && ` to ${details.data.finish_date}`}</dd></div>
      <div><dt className="text-sm text-slate-600">Work</dt><dd>{details.data.product_service}{details.data.machine_activity_details && ` · ${details.data.machine_activity_details}`}</dd></div>
      <div><dt className="text-sm text-slate-600">Instruments</dt><dd>{instruments.join(", ") || "None assigned"}</dd></div>
      <div><dt className="text-sm text-slate-600">Planned tests</dt><dd>{plannedTests.join(", ") || "None selected"}</dd></div>
    </dl>
  </Panel>;
}

export async function JobReports({ db, jobNumber, manager, saved }: { db: Database; jobNumber: string; manager: boolean; saved?: string }) {
  const [job, people] = await Promise.all([
    readJob(db, jobNumber),
    db.from("profiles").select("id,employee_name").returns<{ id: string; employee_name: string }[]>(),
  ]);
  if (job.error || !job.data || people.error) return <LoadError />;
  const current = job.data;
  const names = new Map(people.data.map(person => [person.id, person.employee_name]));
  const records = await db.from("documents").select(documentColumns).eq("job_id", current.id)
    .in("category", ["job_report", "job_support"]).not("finalized_at", "is", null)
    .order("uploaded_at", { ascending: false }).returns<JobDocument[]>();
  if (records.error) return <LoadError />;
  const review = current.report_status === "Report In Review";
  const editable = !review && !["Report Completed", "Job Cancelled / On Hold"].includes(current.report_status);
  const back = manager ? `/workspace/jobs/${jobNumber}/reports` : `/workspace/my-jobs/${jobNumber}`;
  return <div className="grid gap-4">
    {!manager && <Link className="erp-link" href="/workspace/my-jobs">My jobs</Link>}
    {saved === "report" && <Notice>Report status updated.</Notice>}
    {!manager && <AssignedJobDetails db={db} jobId={current.id} />}
    <Panel>
      <h2 className="erp-title mb-3">Report · {jobNumber}</h2>
      <dl className="grid gap-3 sm:grid-cols-2">
        <div><dt className="text-sm text-slate-600">Work status</dt><dd>{current.work_status}</dd></div>
        <div><dt className="text-sm text-slate-600">Report status</dt><dd>{current.report_status}</dd></div>
        {current.report_prepared_by && names.has(current.report_prepared_by) && <div><dt className="text-sm text-slate-600">Prepared by</dt><dd>{names.get(current.report_prepared_by)}</dd></div>}
        {current.report_reviewed_by && names.has(current.report_reviewed_by) && <div><dt className="text-sm text-slate-600">Reviewed by</dt><dd>{names.get(current.report_reviewed_by)}</dd></div>}
        {current.report_finish_date && <div><dt className="text-sm text-slate-600">Report finish date</dt><dd>{current.report_finish_date}</dd></div>}
      </dl>
      <div className="mt-4 flex flex-wrap gap-3">
        {editable && current.report_status !== "Reporting In Progress" && <SaveForm action={changeReport.bind(null, current.id, back, "start")} label="Mark reporting in progress" />}
        {editable && records.data.some(doc => doc.category === "job_report") && <SaveForm action={changeReport.bind(null, current.id, back, "submit")} label="Submit for review" />}
        {review && manager && <>
          <SaveForm action={changeReport.bind(null, current.id, back, "approve")} label="Approve report" />
          <SaveForm action={changeReport.bind(null, current.id, back, "return")} label="Return for revision" />
        </>}
      </div>
    </Panel>
    <Panel><h2 className="erp-title mb-4">Upload document</h2><DocumentUpload jobId={current.id} /></Panel>
    <Panel><h2 className="erp-title mb-3">Document history</h2><DocumentHistory documents={records.data} uploaderNames={names} /></Panel>
  </div>;
}

export async function DocumentDirectory({ db, manager }: { db: Database; manager: boolean }) {
  const [files, jobs, people] = await Promise.all([
    db.from("documents").select(documentColumns).not("finalized_at", "is", null)
      .in("category", ["job_report", "job_support"]).order("uploaded_at", { ascending: false }).limit(50).returns<JobDocument[]>(),
    db.from("jobs").select("id,job_number,report_status").order("job_number", { ascending: false })
      .returns<Pick<ReportJob, "id" | "job_number" | "report_status">[]>(),
    db.from("profiles").select("id,employee_name").returns<{ id: string; employee_name: string }[]>(),
  ]);
  if (files.error || jobs.error || people.error) return <LoadError />;
  const pending = jobs.data.filter(job => job.report_status === "Report In Review");
  return <div className="grid gap-4">
    {manager && <Panel><h2 className="erp-title mb-3">Awaiting review</h2>
      {pending.length ? <ul className="divide-y divide-slate-200">
        {pending.map(job => <li key={job.id} className="flex items-center justify-between gap-3 py-3">
          <p className="font-medium">Job {job.job_number}</p>
          <Link className="erp-secondary" href={`/workspace/jobs/${job.job_number}/reports`}>Review report</Link>
        </li>)}
      </ul> : <p className="text-slate-600">No reports waiting for review.</p>}
    </Panel>}
    <Panel><h2 className="erp-title mb-3">Recent job documents</h2>
      <DocumentHistory documents={files.data} jobNumbers={new Map(jobs.data.map(job => [job.id, job.job_number]))}
        uploaderNames={new Map(people.data.map(person => [person.id, person.employee_name]))} />
    </Panel>
  </div>;
}
