import Link from "next/link";
import type { Database } from "../../lib/operations";
import { money } from "../../lib/finance";
import { currentYear, detailsFilter, detailsParams, detailsRequest, months, paymentStatuses, yearFrom,
  type Dashboard, type Monthly, type ReportQuery, type YearReport } from "../../lib/reporting";
import { LoadError, Panel, Select, Text } from "./operations-pages";

function Metric({ label, value, detail, href }: { label: string; value: string | number; detail?: string; href?: string }) {
  const content = <><p className="text-sm font-semibold text-slate-600">{label}</p>
    <p className="mt-2 break-words text-[clamp(1.5rem,3vw,2.25rem)] leading-tight font-semibold tracking-tight tabular-nums">{value}</p>
    {detail && <p className="mt-2 text-sm text-slate-600">{detail}</p>}</>;
  return href ? <Link href={href} className="erp-panel metric-link">{content}</Link> : <div className="erp-panel">{content}</div>;
}

type Series = { label: string; key: Exclude<keyof Monthly, "month">; color: string };
const jobSeries: Series[] = [{ label: "Starts", key: "starts", color: "chart-indigo" },
  { label: "Completions", key: "completions", color: "chart-green" }, { label: "Currently in progress", key: "inProgress", color: "chart-gray" }];
const financeSeries: Series[] = [{ label: "Billed", key: "billed", color: "chart-indigo" },
  { label: "Received", key: "received", color: "chart-green" }, { label: "Expenses", key: "expenses", color: "chart-gray" }];

function Chart({ values, series, currency }: { values: Monthly[]; series: Series[]; currency?: boolean }) {
  const maximum = Math.max(1, ...values.flatMap(value => series.map(item => Number(value[item.key]))));
  const formatted = (value: number | string) => currency ? money(value) : String(value);
  return <figure className="mt-4">
    <figcaption className="mb-4 flex flex-wrap gap-x-5 gap-y-2 text-sm text-slate-600">{series.map(item =>
      <span className="inline-flex items-center gap-2" key={item.key}><span aria-hidden className={`size-2.5 rounded-sm ${item.color}`} />{item.label}</span>
    )}</figcaption>
    <div aria-hidden className="overflow-x-auto">
      <div className="chart-grid grid min-w-[34rem] grid-cols-12 gap-2">
        {values.map(month => <div key={month.month} className="min-w-0">
          <div className="flex h-40 items-end justify-center gap-0.5 border-b border-slate-200 px-0.5">
            {series.map(item => <div key={item.key} className={`w-1/4 rounded-t-sm ${item.color}`}
              style={{ height: `${Number(month[item.key]) / maximum * 100}%` }} title={`${months[month.month - 1]} · ${item.label} · ${formatted(month[item.key])}`} />)}
          </div><div className="pt-2 text-center text-xs font-medium text-slate-600">{months[month.month - 1]}</div>
        </div>)}
      </div>
    </div>
    <details className="mt-4"><summary className="erp-link cursor-pointer text-sm">Monthly values</summary>
      <div className="mt-2 overflow-auto"><table className="erp-table"><thead><tr><th scope="col">Month</th>
        {series.map(item => <th scope="col" key={item.key}>{item.label}</th>)}</tr></thead>
        <tbody>{values.map(month => <tr key={month.month}><th scope="row">{months[month.month - 1]}</th>
          {series.map(item => <td key={item.key} className="tabular-nums">{formatted(month[item.key])}</td>)}</tr>)}</tbody>
      </table></div>
    </details>
  </figure>;
}

export async function ManagementDashboard({ db }: { db: Database }) {
  const year = currentYear();
  const [metrics, report] = await Promise.all([db.rpc("erp_dashboard"), db.rpc("erp_report", { report_year: year })]);
  if (metrics.error || report.error || !metrics.data || !report.data) return <LoadError />;
  const data = metrics.data as Dashboard;
  const financial = report.data as YearReport;
  return <div className="grid gap-5">
    <section className="workspace-hero">
      <div><h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">Operations at a glance</h2>
        <p className="mt-2 text-sm text-indigo-100">Track field work, reports and billing across Prognosys.</p></div>
      <Link className="erp-secondary" href="/workspace/jobs/new">New job</Link>
    </section>
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <Metric label="Active jobs" value={data.active} href="/workspace/jobs" />
      <Metric label="Pending reports" value={data.pendingReports} detail={`${data.inReview} awaiting review`} href="/workspace/reports/job-files" />
      <Metric label="Outstanding payments" value={money(data.outstanding)} href="/workspace/finance/receivables" />
      <Metric label="Available instruments" value={`${data.assetsAvailable} / ${data.assetsTotal}`} href="/workspace/instruments" />
    </div>
    <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(16rem,1fr)]">
      <Panel><div className="flex flex-wrap items-center justify-between gap-2"><h2 className="erp-title">Finance · {year}</h2>
        <Link className="erp-link text-sm" href="/workspace/reports/payment-summary">Payment summary</Link></div>
        <Chart values={financial.months} series={financeSeries} currency />
      </Panel>
      <Panel><h2 className="erp-title mb-3">This month</h2>
        <dl className="divide-y divide-slate-200">
          {[[ "Billed revenue", money(data.billed)], ["Payments received", money(data.received)], ["Job expenses", money(data.expenses)]].map(([label,value]) =>
            <div key={label} className="flex flex-wrap justify-between gap-2 py-3"><dt className="text-sm text-slate-600">{label}</dt><dd className="font-semibold tabular-nums">{value}</dd></div>)}
        </dl>
        <Link className="erp-link mt-3 block text-sm" href="/workspace/finance/pending-invoices">{data.awaitingInvoice} jobs awaiting invoice</Link>
      </Panel>
    </div>
    <Panel><header className="mb-3 flex flex-wrap items-end justify-between gap-3"><h2 className="erp-title">Upcoming jobs</h2>
      <form action="/workspace/jobs" className="flex items-end gap-2">
        <label className="erp-field">Search jobs<input className="erp-input" type="search" name="q" maxLength={120} placeholder="Job, customer or site" /></label>
        <button className="erp-secondary">Search</button>
      </form></header>
      {data.upcoming.length ? <div className="overflow-x-auto"><table className="erp-table">
        <thead><tr><th scope="col">Job</th><th scope="col">Customer and site</th><th scope="col">Starts</th><th scope="col">Status</th></tr></thead>
        <tbody>{data.upcoming.map(job => <tr key={job.id}><td><Link className="erp-link" href={`/workspace/jobs/${job.job_number}`}>{job.job_number}</Link></td>
          <td>{job.customer_name} · {job.site_name}</td><td>{job.start_date}</td><td><span className="status-pill">{job.work_status}</span></td></tr>)}</tbody>
      </table></div> : <p className="text-slate-600">No upcoming jobs.</p>}
    </Panel>
  </div>;
}

export async function AnnualReport({ db, finance, query }: { db: Database; finance: boolean; query: ReportQuery }) {
  const year = yearFrom(query.year);
  const name = finance ? "payment-summary" : "job-summary";
  const [result, choices] = await Promise.all([
    db.rpc("erp_report", { report_year: year }), db.from("report_years").select("year").order("year", { ascending: false }),
  ]);
  if (result.error || choices.error || !result.data) return <LoadError />;
  const report = result.data as YearReport;
  const years = [...new Set([year, ...choices.data.map(row => Number(row.year))])].sort((left, right) => right - left);
  const completionRate = report.started ? new Intl.NumberFormat("en-IN", { style: "percent", maximumFractionDigits: 1 }).format(report.completedCohort / report.started) : "0%";
  const metrics = finance
    ? [["Received", money(report.received), "Receipts recorded in the selected year"], ["In Progress", money(report.inProgress), "Outstanding on partially paid invoices issued this year"], ["Pending", money(report.pending), "Outstanding on unpaid invoices issued this year"], ["Total Revenue", money(report.totalRevenue), "Gross invoices issued in the selected year"], ["Awaiting invoice estimate", money(report.estimated), "Quoted value for finished jobs in the year"]]
    : [["Jobs started", report.started, "Start date in the selected year"], ["Completed from cohort", report.completedCohort, "Completed jobs among this year's starts"], ["Completion rate", completionRate, "Completed share of this year's starts"], ["Completion events", report.completedEvents, "Completed jobs by finish date"]];
  return <div className="grid gap-4">
    <Panel><div className="flex flex-wrap items-end justify-between gap-4">
      <form className="flex items-end gap-2" action={`/workspace/reports/${name}`}>
        <Select label="Year" name="year" options={years.map(String)} value={String(year)} required />
        <button className="erp-secondary">Apply</button>
      </form>
      <a className="erp-secondary" href={`/workspace/exports/${name}?year=${year}`}>Export Excel</a>
    </div></Panel>
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{metrics.map(([label, value, detail]) =>
      <Metric key={label} label={String(label)} value={value} detail={String(detail)} />)}</div>
    <Panel><h2 className="erp-title">Monthly {finance ? "financial activity" : "job activity"}</h2>
      <p className="mt-2 text-sm text-slate-600">{finance ? "Billed by invoice date, received by payment date, and expenses by expense date." : "Starts use start date, completions use finish date, and in-progress jobs are grouped by start date using current status."}</p>
      <Chart values={report.months} series={finance ? financeSeries : jobSeries} currency={finance} />
    </Panel>
    {finance ? <Panel><h2 className="erp-title mb-4">Outstanding payment distribution</h2>
      <Breakdown rows={[{ label: "Partially paid", value: Number(report.inProgress), display: money(report.inProgress) }, { label: "Unpaid", value: Number(report.pending), display: money(report.pending) }]} />
    </Panel> : <Panel><h2 className="erp-title mb-4">Current status of jobs started in {year}</h2>
      {report.statuses.length ? <Breakdown rows={report.statuses.map(row => ({ label: row.label, value: row.count, display: String(row.count) }))} /> : <p>No jobs started in this year.</p>}
    </Panel>}
  </div>;
}

function Breakdown({ rows }: { rows: { label: string; value: number; display: string }[] }) {
  const total = rows.reduce((sum, row) => sum + row.value, 0);
  return <ul className="grid gap-3">{rows.map(row => <li key={row.label}>
    <p className="mb-1 flex justify-between gap-3 text-sm"><span>{row.label}</span><strong className="tabular-nums">{row.display}</strong></p>
    <div aria-hidden className="h-2 overflow-hidden rounded-full bg-slate-100"><div className="chart-indigo h-full rounded-full" style={{ width: `${total ? row.value / total * 100 : 0}%` }} /></div>
  </li>)}</ul>;
}

export async function JobDetailReport({ db, query }: { db: Database; query: ReportQuery }) {
  const route = "/workspace/reports/job-details";
  const filters = detailsFilter(query);
  const page = typeof query.page === "string" && /^[1-9][0-9]{0,5}$/.test(query.page) ? Number(query.page) : 1;
  const pageSize = 30;
  const start = (page - 1) * pageSize;
  const result = filters.invalid ? null : await detailsRequest(db, filters, start, start + pageSize - 1);
  const pageHref = (target: number) => {
    const params = detailsParams(filters);
    if (target > 1) params.set("page", String(target));
    return `${route}?${params}`;
  };
  return <div className="grid gap-4">
    <Panel><form action={route} className="flex flex-wrap items-end gap-3">
      <Text name="from" label="Invoice date from" type="date" value={filters.from} />
      <Text name="to" label="Invoice date to" type="date" value={filters.to} />
      <Select label="Payment status" name="status" options={paymentStatuses} value={filters.status} />
      <button className="erp-primary">Apply filters</button><Link className="erp-secondary" href={route}>Clear</Link>
      {!filters.invalid && <a className="erp-secondary" href={`/workspace/exports/job-details?${detailsParams(filters)}`}>Export Excel</a>}
    </form></Panel>
    {filters.invalid ? <p role="alert" className="text-sm text-red-800">Enter a valid date range. The start must come before the end.</p>
      : result?.error ? <LoadError /> : <Panel>
        <h2 className="erp-title mb-3">Job financial details · {result?.count ?? 0}</h2>
        {result?.data?.length ? <div className="overflow-x-auto"><table className="erp-table">
          <thead><tr>{["Job number", "Invoice number", "Client and site", "Job finish", "Invoice date", "Invoice / quote amount", "Due date", "Last payment", "Invoice status"].map(label => <th key={label} scope="col">{label}</th>)}</tr></thead>
          <tbody>{result.data.map(row => <tr key={`${row.job_id}:${row.invoice_id ?? "quote"}`}>
            <td><Link className="erp-link" href={`/workspace/jobs/${row.job_number}/finance`}>{row.job_number}</Link></td>
            <td>{row.invoice_id ? <Link className="erp-link" href={`/workspace/finance/invoices/${row.invoice_id}`}>{row.invoice_number}</Link> : "—"}</td>
            <td>{row.customer_name}<br />{row.site_name}</td><td>{row.finish_date ?? "—"}</td><td>{row.invoice_date ?? "—"}</td>
            <td className="tabular-nums">{money(row.invoice_amount ?? row.quote_amount)}</td><td>{row.due_date ?? "—"}</td><td>{row.payment_date ?? "—"}</td>
            <td><span className={`status-pill ${row.payment_status === "Paid (Payment Done)" ? "status-green" : row.payment_status === "Partially Paid" ? "status-indigo" : "status-amber"}`}>{row.payment_status}</span></td>
          </tr>)}</tbody>
        </table></div> : <p className="text-slate-600">No jobs or invoices match these filters.</p>}
        <nav aria-label="Report pages" className="mt-4 flex gap-2">
          {page > 1 && <Link className="erp-secondary" href={pageHref(page - 1)}>Previous</Link>}
          {start + pageSize < (result?.count ?? 0) && <Link className="erp-secondary" href={pageHref(page + 1)}>Next</Link>}
        </nav>
      </Panel>}
  </div>;
}
