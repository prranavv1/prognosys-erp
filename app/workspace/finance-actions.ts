"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { businessDate, expenseStatuses, expenseTypes, paise } from "../../lib/finance";
import { field, managementDatabase, validId } from "../../lib/operations-server";

function validDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith("0000")) return false;
  const d = new Date(value + "T00:00:00Z");
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

function saved(path: string, message: string): never {
  revalidatePath("/workspace");
  redirect(path + (path.includes("?") ? "&" : "?") + "saved=" + message);
}

function failure(error?: { code: string; message: string } | null) {
  return { error: error?.code === "22023" ? error.message : error?.code === "23505" ? "This number or record already exists. Reload and try again." : "The record could not be saved. Reload and try again." };
}

export async function saveCommercial(job: number, jobNumber: string, _previous: unknown, form: FormData) {
  const db = await managementDatabase();
  if (!db) return { error: "Management access is required." };
  const amount = field(form, "quote_amount"), quoteDate = field(form, "quote_date"), poDate = field(form, "po_date");
  const quoteRef = field(form, "quote_reference"), poRef = field(form, "po_reference");
  if ((amount && paise(amount) === null) || [quoteDate, poDate].some(value => value && !validDate(value))
    || Math.max(quoteRef.length, poRef.length) > 120) return { error: "Check the amount, dates and references. Use at most two decimal places." };
  const values = { quote_amount: amount || null, quote_reference: quoteRef || null, quote_date: quoteDate || null, po_reference: poRef || null, po_date: poDate || null };
  const result = await db.from("job_commercial_details").update(values).eq("job_id", job).select("job_id").maybeSingle();
  if (result.error) return failure(result.error);
  if (!result.data) {
    const created = await db.from("job_commercial_details").insert({ job_id: job, ...values });
    if (created.error) return failure(created.error);
  }
  saved(`/workspace/jobs/${jobNumber}/finance`, "commercial");
}

export async function saveInvoice(job: number, id: number | null, _previous: unknown, form: FormData) {
  const db = await managementDatabase();
  if (!db) return { error: "Management access is required." };
  const invoice_number = field(form, "invoice_number"), invoice_date = field(form, "invoice_date");
  const net_amount = field(form, "net_amount"), gst_amount = field(form, "gst_amount");
  const due = field(form, "due_date"), remarks = field(form, "remarks");
  if (!invoice_number || invoice_number.length > 120 || !validDate(invoice_date) || (due && (!validDate(due) || due < invoice_date))
    || paise(net_amount) === null || paise(gst_amount) === null || remarks.length > 4000) {
    return { error: "Enter a valid invoice number, amounts and invoice date. A due date must be on or after the invoice date." };
  }
  const values = { invoice_number, invoice_date, net_amount, gst_amount, due_date: due || null, remarks: remarks || null };
  const request = id ? db.from("invoices").update(values).eq("id", id).eq("job_id", job) : db.from("invoices").insert({ job_id: job, ...values });
  const { data, error } = await request.select("id").maybeSingle();
  if (!data || error) return failure(error);
  saved(`/workspace/finance/invoices/${data.id}`, "invoice");
}

export async function savePayment(id: number, requestKey: string, _previous: unknown, form: FormData) {
  const db = await managementDatabase();
  if (!db) return { error: "Management access is required." };
  const amount = field(form, "amount"), paidOn = field(form, "payment_date"), memo = field(form, "reference"), notes = field(form, "remarks");
  const cents = paise(amount);
  if (cents === null || cents <= BigInt(0) || !validDate(paidOn) || paidOn > businessDate() || memo.length > 120 || notes.length > 4000) {
    return { error: "Enter a positive amount and a payment date on or before today." };
  }
  const { error } = await db.rpc("record_invoice_payment", {
    target: id, paid_on: paidOn, paid_amount: amount, memo: memo || null, notes: notes || null, request_key: requestKey,
  });
  if (error) return failure(error);
  saved(`/workspace/finance/invoices/${id}`, "payment");
}

export async function saveExpense(job: number, jobNumber: string, id: number | null, _previous: unknown, form: FormData) {
  const db = await managementDatabase();
  if (!db) return { error: "Management access is required." };
  const expense_type = field(form, "expense_type"), expense_date = field(form, "expense_date");
  const amount = field(form, "amount"), payment_status = field(form, "payment_status"), submitted = field(form, "submitted_by");
  const cents = paise(amount);
  if (cents === null || cents <= BigInt(0) || !validDate(expense_date) || expense_date > businessDate()
    || !expenseTypes.includes(expense_type) || !expenseStatuses.includes(payment_status)
    || (submitted && !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(submitted))) return { error: "Enter a valid expense amount, date, type and payment status." };
  const values = { expense_type, expense_date, amount, payment_status, submitted_by: submitted || null };
  const request = id ? db.from("expenses").update(values).eq("id", id).eq("job_id", job).is("deleted_at", null)
    : db.from("expenses").insert({ job_id: job, ...values });
  const { data, error } = await request.select("id").maybeSingle();
  if (!data || error) return failure(error);
  saved(`/workspace/finance/expenses?job=${jobNumber}&expense=${data.id}`, "expense");
}

export async function removeExpense(job: number, jobNumber: string, expense: number, _previous: unknown, _form: FormData) {
  const db = await managementDatabase();
  if (!db) return { error: "Management access is required." };
  const { data, error } = await db.from("expenses").update({ deleted_at: new Date().toISOString() })
    .eq("id", expense).eq("job_id", job).is("deleted_at", null).select("id").maybeSingle();
  if (!data || error) return failure(error);
  saved(`/workspace/finance/expenses?job=${jobNumber}`, "removed");
}

export async function saveQueueRemarks(id: string, awaitingInvoice: boolean, back: string, _previous: unknown, form: FormData) {
  const db = await managementDatabase();
  if (!db) return { error: "Management access is required." };
  const remarks = field(form, "remarks");
  if (!validId(id) || remarks.length > 4000) return { error: "Use up to 4,000 characters for remarks." };
  const { data, error } = await db.from(awaitingInvoice ? "jobs" : "invoices").update({ remarks: remarks || null }).eq("id", id).select("id").maybeSingle();
  if (!data || error) return failure(error);
  saved(back, "remarks");
}
