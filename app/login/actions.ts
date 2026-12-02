"use server";

import { redirect } from "next/navigation";
import { createClient } from "../../lib/supabase";

export async function signIn(formData: FormData) {
  const email = formData.get("email");
  const password = formData.get("password");
  if (typeof email !== "string" || typeof password !== "string" || !email.trim() || !password) {
    redirect("/login?error=credentials");
  }

  const supabase = await createClient();
  if (!supabase) redirect("/login");

  const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
  if (error) redirect("/login?error=credentials");
  redirect("/workspace");
}

export async function signOut() {
  const supabase = await createClient();
  const result = await supabase?.auth.signOut({ scope: "local" });
  if (result?.error) redirect("/workspace?error=signout");
  redirect("/login");
}
