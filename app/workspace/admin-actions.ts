"use server";

import { createClient as createAdminClient } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import { field, managementDatabase, validId } from "../../lib/operations-server";
import { supabaseUrl } from "../../lib/supabase";

const roles = ["admin", "senior_engineer", "junior_engineer"];

function identity(form: FormData) {
  const name = field(form, "employee_name");
  const username = field(form, "username");
  const role = field(form, "role");
  return name.length >= 1 && name.length <= 120 && /^[A-Za-z0-9._-]{1,60}$/.test(username) && roles.includes(role)
    ? { name, username, role }
    : null;
}

export async function createAccount(_state: unknown, form: FormData) {
  const db = await managementDatabase();
  if (!db) return { error: "Management access is required." };
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!supabaseUrl || !secret) return { error: "Account creation needs a Supabase server key." };
  const details = identity(form);
  const email = field(form, "email").toLowerCase();
  const password = form.get("password");
  if (!details || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254
    || typeof password !== "string" || password.length < 14 || password.length > 72) {
    return { error: "Enter valid account details and a temporary password of 14 to 72 characters." };
  }
  const auth = createAdminClient(supabaseUrl, secret, { auth: { persistSession: false, autoRefreshToken: false } }).auth.admin;
  const existing = await db.from("profiles").select("id").eq("username", details.username).maybeSingle();
  if (existing.error) return { error: "Could not verify the username. Try again." };
  if (existing.data) return { error: "This username is already in use." };

  const created = await auth.createUser({ email, password, email_confirm: true });
  if (created.error || !created.data.user) return { error: created.error?.code === "email_exists"
    ? "This email address is already registered." : "Account creation failed. Check your account settings and try again." };
  const id = created.data.user.id;
  const profile = await db.from("profiles").insert({
    id, employee_name: details.name, username: details.username, email, role: details.role,
  });
  if (profile.error) {
    const verification = await db.from("profiles").select("id").eq("id", id).maybeSingle();
    if (verification.data) redirect("/workspace/administration?saved=created");
    if (!verification.error && !(await auth.deleteUser(id)).error) return { error: "The profile could not be saved. No active account was created." };
    return { error: "Could not confirm the profile. Check Authentication → Users in Supabase before retrying." };
  }
  redirect("/workspace/administration?saved=created");
}

export async function updateAccount(id: string, _state: unknown, form: FormData) {
  const db = await managementDatabase();
  if (!db) return { error: "Management access is required." };
  const details = identity(form);
  if (!details) return { error: "Enter a valid name, username and role." };
  const { error } = await db.rpc("manage_erp_profile", {
    target: id, full_name: details.name, login_name: details.username, new_role: details.role, enabled: field(form, "active") === "yes",
  });
  if (error) return { error: error.code === "22023" ? error.message : error.code === "23505"
    ? "This username is already in use." : "Could not save the account." };
  redirect("/workspace/administration?saved=updated");
}

export async function saveVehicle(id: string | null, _state: unknown, form: FormData) {
  const db = await managementDatabase();
  if (!db) return { error: "Management access is required." };
  const name = field(form, "name");
  const status = field(form, "active");
  if (!name || name.length > 120 || (id && (!validId(id) || !["yes", "no"].includes(status)))) {
    return { error: "Enter a vehicle name and choose its status." };
  }
  const request = id ? db.from("vehicles").update({ name, active: status === "yes" }).eq("id", id)
    : db.from("vehicles").insert({ name });
  const result = await request.select("id").maybeSingle();
  if (result.error || !result.data) return { error: result.error?.code === "23505" ? "A vehicle already uses that name." : "The vehicle could not be saved." };
  redirect("/workspace/administration/vehicles?saved=vehicle");
}
