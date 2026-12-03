"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "../../lib/supabase";
import { assetTypes, field, managementDatabase, validId } from "../../lib/operations-server";

export async function saveEngineer(id: string, _state: unknown, form: FormData) {
  const db = await managementDatabase();
  if (!db) return { error: "A management account is required." };
  const employee_name = field(form, "employee_name");
  const username = field(form, "username");
  if (!employee_name || employee_name.length > 120 || !/^[a-zA-Z0-9._-]{1,60}$/.test(username)) {
    return { error: "Enter a name and a username of up to 60 letters, numbers, dots, underscores or hyphens." };
  }
  const { data, error } = await db.from("profiles").update({ employee_name, username }).eq("id", id).select("id").maybeSingle();
  if (!data || error) return { error: error?.code === "23505" ? "That username is already used." : "The engineer could not be saved." };
  redirect("/workspace/people?saved=engineer");
}

export async function saveAsset(id: string | null, _state: unknown, form: FormData) {
  const db = await managementDatabase();
  if (!db) return { error: "A management account is required." };
  const asset_number = field(form, "asset_number");
  const asset_type = field(form, "asset_type");
  const available_location = field(form, "available_location");
  if (!asset_number || !available_location || asset_number.length > 60 || available_location.length > 120 || !assetTypes.includes(asset_type)) {
    return { error: "Enter an asset number, type and location. Asset numbers are limited to 60 characters." };
  }
  const values = { asset_number, asset_type, available_location };
  const request = id ? db.from("assets").update(values).eq("id", id) : db.from("assets").insert(values);
  const { data, error } = await request.select("id").maybeSingle();
  if (!data || error) return { error: error?.code === "23505" ? "That asset number is already used." : "The instrument could not be saved." };
  redirect("/workspace/instruments?saved=instrument");
}

export async function changeResources(jobId: number, jobNumber: string, operation: "team" | "assign" | "return", _state: unknown, form: FormData) {
  const db = await managementDatabase();
  if (!db) return { error: "A management account is required." };
  const id = field(form, "id");
  const location = field(form, "location");
  if (operation !== "team" && (!validId(id) || (operation === "return" && (!location || location.length > 120)))) {
    return { error: "Choose an instrument or enter a valid return location." };
  }
  const result = operation === "team"
    ? await db.rpc("save_job_resources", { target: jobId, supporting: form.getAll("supporting"), tests: form.getAll("tests") })
    : operation === "assign"
      ? await db.rpc("allocate_instrument", { target: jobId, instrument: id })
      : await db.rpc("return_instrument", { target: jobId, assignment: id, location });
  if (result.error) return { error: result.error.code === "23505"
    ? "This instrument is already assigned. Reload to check availability."
    : result.error.code === "22023" ? result.error.message : "Resources could not be updated. Reload and try again." };
  revalidatePath("/workspace");
  redirect(`/workspace/jobs/${jobNumber}/resources?saved=${operation}`);
}

export async function changeReport(jobId: number, back: string, decision: string, _state: unknown, _form: FormData) {
  const db = await createClient();
  if (!db || !(await db.auth.getUser()).data.user) return { error: "Sign in to change the report status." };
  const { error } = await db.rpc("change_job_report", { target: jobId, decision });
  if (error) return { error: error.code === "22023" || error.code === "42501" ? error.message : "The report could not be updated." };
  revalidatePath("/workspace");
  redirect(`${back}?saved=report`);
}
