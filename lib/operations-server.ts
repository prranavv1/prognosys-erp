import "server-only";

import { createClient } from "./supabase";

export const assetTypes = ["Camera", "Laptop", "Testing Kit", "Tool Box"];

export async function managementDatabase() {
  const db = await createClient();
  if (!db) return null;
  const { data: auth } = await db.auth.getUser();
  if (!auth.user) return null;
  const { data: profile } = await db.from("profiles").select("role, active").eq("id", auth.user.id).maybeSingle();
  return profile?.active && profile.role === "admin" ? db : null;
}

export function field(form: FormData, name: string) {
  const value = form.get(name);
  return typeof value === "string" ? value.trim() : "";
}

export function validId(value: string) {
  return /^[1-9][0-9]{0,18}$/.test(value);
}
