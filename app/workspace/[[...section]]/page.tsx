import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { Brand } from "../../brand";
import { signOut } from "../../login/actions";
import { createClient } from "../../../lib/supabase";
import { CustomerDirectory, Engagements, JobEditor } from "../operations-pages";
import { DocumentDirectory, EngineerDirectory, Instruments, JobActivity, JobReports, JobResources, JobTabs } from "../resource-pages";
import { Expenses, FinanceQueue, InvoiceDetail, InvoiceDirectory, JobFinance, type FinanceQuery } from "../finance-pages";
import { Administration, VehicleCatalog } from "../admin-page";
import { AnnualReport, JobDetailReport, ManagementDashboard } from "../report-pages";
import type { ReportQuery } from "../../../lib/reporting";

const management = [
  ["overview", "Overview"], ["jobs", "Jobs"], ["customers", "Customers"], ["people", "People"],
  ["instruments", "Instruments"], ["finance/invoices", "Invoices"], ["finance/expenses", "Expenses"],
  ["finance/receivables", "Receivables"], ["finance/pending-invoices", "Pending invoices"],
  ["reports/job-details", "Job details"], ["reports/job-summary", "Job summary"],
  ["reports/payment-summary", "Payment summary"], ["reports/job-files", "Report review"], ["administration", "Administration"], ["profile", "Profile"],
] as const;
const engineering = [["my-jobs", "My jobs"], ["documents", "Documents"], ["profile", "Profile"]] as const;

function Navigation({ manager, current }: { manager: boolean; current: string }) {
  const groups = manager ? [
    { title: "Operations", links: management.slice(0, 5) },
    { title: "Finance", links: management.slice(5, 9) },
    { title: "Reports", links: management.slice(9, 13) },
    { title: "Settings", links: management.slice(13) },
  ] : [{ title: "Workspace", links: engineering }];
  return <nav aria-label="Workspace" className="workspace-nav">
    {groups.map(group => <div key={group.title} className="nav-group">
      <p>{group.title}</p>
      {group.links.map(([path, label]) => <Link key={path} href={`/workspace/${path}`} aria-current={path === current ? "page" : undefined}>
        {label}
      </Link>)}
    </div>)}
  </nav>;
}

export default async function Workspace({ params, searchParams }: {
  params: Promise<{ section?: string[] }>;
  searchParams: Promise<FinanceQuery & ReportQuery & { error?: string; view?: string }>;
}) {
  const supabase = await createClient();
  if (!supabase) redirect("/login");
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect("/login");

  const { data: profile, error } = await supabase
    .from("profiles").select("employee_name, username, role, active").eq("id", auth.user.id).maybeSingle();

  if (error || !profile?.active) {
    return <main className="mx-auto max-w-xl p-8">
      <h1 className="text-2xl font-semibold">Workspace unavailable</h1>
      <p className="my-4">{error ? "Your profile could not be loaded. Try again shortly." : "Ask your administrator to activate your ERP profile."}</p>
      {(await searchParams).error === "signout" && <p role="alert">Sign-out failed. Please try again.</p>}
      <form action={signOut}><button className="underline">Sign out</button></form>
    </main>;
  }

  const routes = profile.role === "admin" ? management : engineering;
  const { section } = await params;
  const selected = section?.join("/") ?? routes[0][0];
  const manager = profile.role === "admin";
  const root = section?.[0];
  const operationsRoot = root && (manager ? ["jobs", "customers", "people", "instruments"].includes(root) : root === "my-jobs") ? root : null;
  const invoiceDetail = manager && root === "finance" && section?.[1] === "invoices" && section.length === 3;
  const adminDetail = manager && root === "administration" && section?.length === 2;
  const page = routes.find(([path]) => path === (invoiceDetail ? "finance/invoices" : adminDetail ? "administration" : operationsRoot ?? selected));
  if (!page) notFound();
  const jobNumber = section?.[1];
  const jobTab = section?.[2];
  if (operationsRoot === "jobs" && (section!.length > 3
    || (jobTab && (jobNumber === "new" || !["resources", "reports", "finance", "activity"].includes(jobTab))))) notFound();
  if (operationsRoot && ["people", "instruments", "my-jobs"].includes(operationsRoot) && section!.length > 2) notFound();
  const query = await searchParams;

  const showsJobs = selected === "my-jobs";
  const jobs = showsJobs
    ? await supabase.from("jobs").select("id, job_number, start_date, work_status, report_status")
      .order("start_date", { ascending: false }).limit(50)
    : null;

  return (
    <div className="workspace-shell">
      <aside className="workspace-sidebar">
        <Brand href={`/workspace/${routes[0][0]}`} />
        <div className="hidden md:block"><Navigation manager={manager} current={page[0]} /></div>
        <details className="mobile-nav md:hidden">
          <summary>Menu</summary>
          <Navigation key={page[0]} manager={manager} current={page[0]} />
        </details>
      </aside>
      <main className="workspace-main">
        <header className="workspace-header">
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">{page[1]}</h1>
          <form action={signOut} className="flex flex-wrap items-center gap-3 text-sm">
            <span className="font-medium text-slate-600">{profile.employee_name}</span>
            <button className="erp-secondary">Sign out</button>
          </form>
        </header>
        {query.error === "signout" && <p role="alert" className="mb-4 text-red-800">Sign-out failed. Please try again.</p>}
        <Suspense fallback={<p role="status" className="erp-panel text-slate-600">Loading workspace…</p>}>
        {selected === "overview" ? (
          <ManagementDashboard db={supabase} />
        ) : selected === "reports/job-details" ? (
          <JobDetailReport db={supabase} query={query} />
        ) : selected === "reports/job-summary" || selected === "reports/payment-summary" ? (
          <AnnualReport db={supabase} finance={selected === "reports/payment-summary"} query={query} />
        ) : selected === "administration" || adminDetail ? (
          section?.[1] === "vehicles" ? <VehicleCatalog db={supabase} saved={query.saved} />
            : <Administration db={supabase} member={adminDetail ? section[1] : undefined} viewer={auth.user.id} saved={query.saved} />
        ) : operationsRoot === "customers" ? (
          <CustomerDirectory db={supabase} segments={section?.slice(1) ?? []} query={query} />
        ) : operationsRoot === "people" ? (
          <EngineerDirectory db={supabase} id={jobNumber} saved={query.saved} />
        ) : operationsRoot === "instruments" ? (
          <Instruments db={supabase} id={jobNumber} saved={query.saved} />
        ) : operationsRoot === "jobs" ? (
          jobNumber ? <>
            {jobNumber !== "new" && <JobTabs jobNumber={jobNumber} active={jobTab ?? "overview"} />}
            {jobTab === "resources" ? <JobResources db={supabase} jobNumber={jobNumber} saved={query.saved} />
              : jobTab === "reports" ? <JobReports db={supabase} jobNumber={jobNumber} manager saved={query.saved} />
              : jobTab === "finance" ? <JobFinance db={supabase} jobNumber={jobNumber} saved={query.saved} />
              : jobTab === "activity" ? <JobActivity db={supabase} jobNumber={jobNumber} />
              : <JobEditor key={jobNumber} db={supabase} keyValue={jobNumber} query={query} />}
          </> : <Engagements db={supabase} query={query} />
        ) : invoiceDetail ? (
          <InvoiceDetail db={supabase} id={section[2]} saved={query.saved} />
        ) : selected === "finance/invoices" ? (
          <InvoiceDirectory db={supabase} query={query} />
        ) : selected === "finance/expenses" ? (
          <Expenses db={supabase} query={query} />
        ) : selected === "finance/receivables" || selected === "finance/pending-invoices" ? (
          <FinanceQueue db={supabase} pending={selected === "finance/pending-invoices"} query={query} />
        ) : operationsRoot === "my-jobs" && jobNumber ? (
          <JobReports db={supabase} jobNumber={jobNumber} manager={false} saved={query.saved} />
        ) : selected === "documents" || selected === "reports/job-files" ? (
          <DocumentDirectory db={supabase} manager={manager} />
        ) : <section className="rounded-xl border border-slate-200 bg-white p-6 text-slate-600">
          {jobs ? (
            jobs.error ? <p role="alert">Jobs could not be loaded. Please try again.</p>
              : jobs.data.length === 0 ? <p>No jobs to show yet.</p>
              : <ul className="divide-y divide-slate-200">
                {jobs.data.map((job) => (
                  <li key={job.id} className="grid gap-1 py-3 sm:grid-cols-3">
                    <Link className="erp-link" href={`/workspace/my-jobs/${job.job_number}`}>{job.job_number}</Link>
                    <span><span className="status-pill status-indigo">{job.work_status}</span></span>
                    <span><span className="status-pill">{job.report_status}</span></span>
                  </li>
                ))}
              </ul>
          ) : selected === "profile" ? (
            <dl className="grid gap-2">
              <dt className="font-semibold">Name</dt><dd>{profile.employee_name}</dd>
              <dt className="font-semibold">Work email</dt><dd>{auth.user.email}</dd>
              <dt className="font-semibold">Username</dt><dd>{profile.username}</dd>
              <dt className="font-semibold">Role</dt><dd>{profile.role === "admin" ? "Management" : profile.role === "senior_engineer" ? "Senior Engineer" : "Junior Engineer"}</dd>
            </dl>
          ) : "This section is scheduled for a later development day."}
        </section>}
        </Suspense>
      </main>
    </div>
  );
}
