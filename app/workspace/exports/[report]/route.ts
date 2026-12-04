import { managementDatabase } from "../../../../lib/operations-server";
import { detailsFilter, detailsRequest, months, yearFrom, type YearReport } from "../../../../lib/reporting";
import { excelAmount, excelDate, reportWorkbook } from "../../../../lib/report-workbook";

export const runtime = "nodejs";
const decimal = "#,##0.00";
const date = "yyyy-mm-dd";

export async function GET(request: Request, { params }: { params: Promise<{ report: string }> }) {
  const db = await managementDatabase();
  if (!db) return new Response("Management access required", { status: 403 });
  const { report } = await params;
  const search = new URL(request.url).searchParams;
  let name = report;
  let bytes: Uint8Array<ArrayBuffer>;
  if (report === "job-details") {
    const filters = detailsFilter({ from: search.get("from") ?? "", to: search.get("to") ?? "", status: search.get("status") ?? "" });
    if (filters.invalid) return new Response("Invalid invoice date range", { status: 400 });
    const headers = ["Job number","Invoice number","Client","Site","Job finish","Invoice date","Invoice amount INR","Quote amount INR","Due date","Last payment","Invoice status"];
    const rows: (string | number | Date | null)[][] = [];
    const batch = 500;
    for (let offset = 0; ; offset += batch) {
      const result = await detailsRequest(db, filters, offset, offset + batch - 1);
      if (result.error) return new Response("Report unavailable", { status: 503 });
      rows.push(...result.data.map(row => [row.job_number,row.invoice_number,row.customer_name,row.site_name,excelDate(row.finish_date),excelDate(row.invoice_date),row.invoice_amount,row.quote_amount,excelDate(row.due_date),excelDate(row.payment_date),row.payment_status]));
      if (result.data.length < batch || offset + batch >= (result.count ?? Infinity)) break;
    }
    bytes = await reportWorkbook("Job details", headers, rows, [16,20,28,28,15,15,20,20,15,15,30],
      { 5: date, 6: date, 7: decimal, 8: decimal, 9: date, 10: date }, true);
  } else if (report === "job-summary" || report === "payment-summary") {
    const year = yearFrom(search.get("year") ?? undefined);
    const { data, error } = await db.rpc("erp_report", { report_year: year });
    if (error || !data) return new Response("Report unavailable", { status: 503 });
    const summary = data as YearReport;
    name = `${report}-${year}`;
    bytes = report === "job-summary"
      ? await reportWorkbook(`Job summary ${year}`, ["Month","Starts by start date","Completions by finish date","Currently in progress by start date"], [
        ...summary.months.map(m => [months[m.month - 1],m.starts,m.completions,m.inProgress]),
        [], ["Metric","Total"], ["Jobs started",summary.started], ["Completed from cohort",summary.completedCohort],
        ["Completion rate",summary.started ? summary.completedCohort / summary.started : 0],
        ["Completion events",summary.completedEvents], [], ["Current work status","Jobs started in year"],
        ...summary.statuses.map(row => [row.label,row.count])], [31,24,28,32], {})
      : await reportWorkbook(`Payment summary ${year}`, ["Month","Billed INR","Received INR","Expenses INR"], [
        ...summary.months.map(m => [months[m.month - 1],excelAmount(m.billed),excelAmount(m.received),excelAmount(m.expenses)]), [],
        ["Metric","INR"],["Received",excelAmount(summary.received)],["In Progress",excelAmount(summary.inProgress)],["Pending",excelAmount(summary.pending)],
        ["Total Revenue",excelAmount(summary.totalRevenue)],["Awaiting invoice estimate",excelAmount(summary.estimated)]],
        [32,22,22,22], { 2: decimal, 3: decimal, 4: decimal });
  } else {
    return new Response("Unknown report", { status: 404 });
  }
  return new Response(bytes, { headers: {
    "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "Content-Disposition": `attachment; filename="prognosys-${name}.xlsx"`,
    "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff",
  } });
}
