"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "../../lib/supabase";
import { plantTypes, productServices, reportStatuses, transportModes, workStatuses } from "../../lib/operations";

export type SaveResult = { error?: string };

async function managementDatabase() {
  const db = await createClient();
  if (!db) return null;
  const { data: auth } = await db.auth.getUser();
  if (!auth.user) return null;
  const { data: profile } = await db.from("profiles").select("role, active").eq("id", auth.user.id).maybeSingle();
  return profile?.active && profile.role === "admin" ? db : null;
}

function field(form: FormData, name: string) {
  const value = form.get(name);
  return typeof value === "string" ? value.trim() : "";
}

function validId(value: string) {
  return /^[1-9][0-9]{0,18}$/.test(value);
}

function uuid(value: string) {
  return /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value);
}

function date(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith("0000")) return false;
  const parsed = new Date(value + "T00:00:00Z");
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function failure(code: string | undefined, duplicate: string, record: string): SaveResult {
  if (code === "23505") return { error: duplicate };
  if (code === "23503") return { error: "A selected record is no longer available. Reload the form and try again." };
  return { error: `The ${record} could not be saved. Reload the form and try again.` };
}

export async function saveCustomer(id: string | null, _previous: SaveResult, form: FormData): Promise<SaveResult> {
  const db = await managementDatabase();
  if (!db) return { error: "A management account is required." };
  const name = field(form, "name");
  if (!name || name.length > 120 || (id !== null && !validId(id))) return { error: "Enter a customer name of up to 120 characters." };
  const request = id ? db.from("customers").update({ name }).eq("id", id) : db.from("customers").insert({ name });
  const { data, error } = await request.select("id").maybeSingle();
  if (error || !data) return failure(error?.code, "A customer with that name already exists.", "customer");
  revalidatePath("/workspace");
  redirect("/workspace/customers?saved=customer");
}

export async function saveSite(customerId: string, id: string | null, _previous: SaveResult, form: FormData): Promise<SaveResult> {
  const db = await managementDatabase();
  if (!db) return { error: "A management account is required." };
  const name = field(form, "name");
  const state = field(form, "state");
  const country = field(form, "country");
  if (!validId(customerId) || (id !== null && !validId(id)) || [name, state, country].some(value => !value || value.length > 120)) {
    return { error: "Enter a site name, state and country, each up to 120 characters." };
  }
  const request = id
    ? db.from("sites").update({ name, state, country }).eq("id", id).eq("customer_id", customerId)
    : db.from("sites").insert({ customer_id: customerId, name, state, country });
  const { data, error } = await request.select("id").maybeSingle();
  if (error || !data) return failure(error?.code, "That site already exists for this customer.", "site");
  revalidatePath("/workspace");
  redirect(`/workspace/customers/${customerId}?saved=site`);
}

export async function saveJob(jobNumber: string | null, _previous: SaveResult, form: FormData): Promise<SaveResult> {
  const db = await managementDatabase();
  if (!db) return { error: "A management account is required." };
  if (jobNumber !== null && !/^\d{7,23}$/.test(jobNumber)) return { error: "The job number is invalid." };

  const siteId = field(form, "site_id");
  const product = field(form, "product_service");
  const plant = field(form, "plant_type");
  const transport = field(form, "transport_mode");
  const driver = field(form, "driver_accompanied");
  const start = field(form, "start_date");
  const finish = field(form, "finish_date");
  const reportFinish = field(form, "report_finish_date");
  const work = field(form, "work_status");
  const report = field(form, "report_status");
  const lead = field(form, "lead_engineer_id");
  const preparer = field(form, "report_prepared_by");
  const reviewer = field(form, "report_reviewed_by");
  const vehicle = field(form, "vehicle_details");
  const activity = field(form, "machine_activity_details");
  const remarks = field(form, "remarks");

  if (!validId(siteId) || !productServices.includes(product)) return { error: "Select a site and a product or service." };
  if (!date(start) || [finish, reportFinish].some(value => value && (!date(value) || value < start))) {
    return { error: "Enter a valid start date. Finish dates must be on or after the start date." };
  }
  if ((plant && !plantTypes.includes(plant)) || (transport && !transportModes.includes(transport))
    || !["", "yes", "no"].includes(driver) || !workStatuses.includes(work) || !reportStatuses.includes(report)) {
    return { error: "Select valid work, report and travel options." };
  }
  if ([lead, preparer, reviewer].some(value => value && !uuid(value)) || vehicle.length > 120 || activity.length > 4000 || remarks.length > 4000) {
    return { error: "Check the selected people and keep vehicle details under 120 characters and notes under 4,000 characters." };
  }

  const values = {
    site_id: siteId, product_service: product, plant_type: plant || null, transport_mode: transport || null,
    driver_accompanied: driver ? driver === "yes" : null, vehicle_details: vehicle || null,
    start_date: start, finish_date: finish || null, report_finish_date: reportFinish || null,
    work_status: work, report_status: report, lead_engineer_id: lead || null, report_prepared_by: preparer || null,
    report_reviewed_by: reviewer || null, machine_activity_details: activity || null, remarks: remarks || null,
  };
  const request = jobNumber ? db.from("jobs").update(values).eq("job_number", jobNumber) : db.from("jobs").insert(values);
  const { data, error } = await request.select("job_number").maybeSingle();
  if (error || !data) return failure(error?.code, "A job with that number already exists.", "job");
  revalidatePath("/workspace");
  redirect(`/workspace/jobs/${data.job_number}?saved=${jobNumber ? "updated" : "created"}`);
}
