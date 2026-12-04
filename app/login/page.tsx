import { supabaseKey, supabaseUrl } from "../../lib/supabase";
import { signIn } from "./actions";
import { Brand } from "../brand";

export default async function Login({ searchParams }: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;
  const configured = Boolean(supabaseUrl && supabaseKey);

  return (
    <main className="login-surface grid min-h-screen place-items-center px-5 py-10">
      <section className="login-panel w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 sm:p-10">
        <div className="mb-8"><Brand href="/login" /></div>
        <h1 className="text-3xl font-semibold tracking-tight">Sign in</h1>
        <p className="mt-2 text-slate-600">Use your Prognosys work account.</p>
        {!configured && <p role="status" className="mt-5 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">Connect the development database to enable sign-in.</p>}
        {error === "credentials" && <p role="alert" className="mt-5 text-sm text-red-700">Sign-in failed. Check your email and password.</p>}
        <form action={signIn} className="mt-6 grid gap-4">
          <label className="erp-field">
            Work email
            <input name="email" type="email" autoComplete="username" required className="erp-input" />
          </label>
          <label className="erp-field">
            Password
            <input name="password" type="password" autoComplete="current-password" required className="erp-input" />
          </label>
          <button disabled={!configured} className="erp-primary mt-2">Sign in</button>
        </form>
      </section>
    </main>
  );
}
