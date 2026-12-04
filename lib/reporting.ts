import type { Database } from "./operations";

export const months = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
export const paymentStatuses = ["Not Paid (Awaiting Payment)", "Partially Paid", "Paid (Payment Done)", "Awaiting invoice", "Not yet invoiced"];
export type ReportQuery = { year?: string; from?: string; to?: string; status?: string; page?: string };
export type Monthly = { month: number; starts: number; completions: number; inProgress: number; billed: string; received: string; expenses: string };
export type YearReport = {
  months: Monthly[]; statuses: { label: string; count: number }[]; started: number; completedCohort: number; completedEvents: number;
  received: string; inProgress: string; pending: string; totalRevenue: string; estimated: string;
};
export type Dashboard = {
  active: number; pendingReports: number; inReview: number; awaitingInvoice: number; outstanding: string;
  billed: string; received: string; expenses: string; assetsTotal: number; assetsAvailable: number;
  upcoming: { id: number; job_number: string; customer_name: string; site_name: string; start_date: string; work_status: string }[];
};
export type DetailRow = {
  job_id: number; job_number: string; invoice_id: number | null; invoice_number: string | null; customer_name: string;
  site_name: string; finish_date: string | null; invoice_date: string | null; invoice_amount: number | null;
  quote_amount: number | null; due_date: string | null; payment_date: string | null; payment_status: string;
};

export function currentYear() {
  return Number(new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", year: "numeric" }).format(new Date()));
}

export function yearFrom(value?: string) {
  const year = Number(value);
  return typeof value === "string" && /^\d{1,4}$/.test(value) && year >= 1 && year <= 9998 ? year : currentYear();
}

function date(value?: string) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith("0000")) return "";
  const parsed = new Date(value + "T00:00:00Z");
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value ? value : "";
}

export function detailsFilter(query: ReportQuery) {
  const from = date(query.from);
  const to = date(query.to);
  const status = query.status && paymentStatuses.includes(query.status) ? query.status : "";
  const invalid = Boolean((query.from && !from) || (query.to && !to) || (from && to && from > to));
  return { from, to, status, invalid };
}

export function detailsRequest(db: Database, filters: ReturnType<typeof detailsFilter>, start: number, end: number) {
  const result = db.from("job_detail_report").select("*", { count: "exact" });
  if (filters.from) result.gte("invoice_date", filters.from);
  if (filters.to) result.lte("invoice_date", filters.to);
  if (filters.status) result.eq("payment_status", filters.status);
  return result.order("job_id", { ascending: false }).order("invoice_id", { ascending: false, nullsFirst: false })
    .range(start, end).returns<DetailRow[]>();
}

export function detailsParams(filters: ReturnType<typeof detailsFilter>) {
  const params = new URLSearchParams();
  if (filters.from) params.set("from", filters.from);
  if (filters.to) params.set("to", filters.to);
  if (filters.status) params.set("status", filters.status);
  return params;
}
