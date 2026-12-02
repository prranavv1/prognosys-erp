import { supabaseKey, supabaseUrl } from "../../lib/supabase";
import { signIn } from "./actions";

export default async function Login({ searchParams }: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;
  const configured = Boolean(supabaseUrl && supabaseKey);

  return (
    <main className="grid min-h-screen place-items-center px-5 py-10">
      <section className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <div className="mb-8 flex items-center gap-3 font-semibold">
          <span aria-hidden="true" className="grid size-9 place-items-center rounded-lg bg-indigo-700 text-white">P</span>
          Prognosys
        </div>
        <h1 className="text-3xl font-semibold tracking-tight">Sign in</h1>
        <p className="mt-2 text-slate-600">Use your Prognosys work account.</p>
        {!configured && <p role="status" className="mt-5 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">Connect the development database to enable sign-in.</p>}
        {error === "credentials" && <p role="alert" className="mt-5 text-sm text-red-700">Sign-in failed. Check your email and password.</p>}
        <form action={signIn} className="mt-6 grid gap-4">
          <label className="grid gap-1.5 text-sm font-medium">
            Work email
            <input name="email" type="email" autoComplete="username" required className="rounded-lg border border-slate-300 px-3 py-2 text-base" />
          </label>
          <label className="grid gap-1.5 text-sm font-medium">
            Password
            <input name="password" type="password" autoComplete="current-password" required className="rounded-lg border border-slate-300 px-3 py-2 text-base" />
          </label>
          <button disabled={!configured} className="mt-2 rounded-lg bg-indigo-700 px-4 py-2.5 font-medium text-white hover:bg-indigo-800 disabled:cursor-not-allowed disabled:opacity-50">Sign in</button>
        </form>
      </section>
    </main>
  );
}
