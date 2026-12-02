import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { signOut } from "../../login/actions";
import { createClient } from "../../../lib/supabase";

const management = [
  ["overview", "Overview"], ["jobs", "Jobs"], ["customers", "Customers"], ["people", "People"],
  ["instruments", "Instruments"], ["finance/invoices", "Invoices"], ["finance/expenses", "Expenses"],
  ["finance/receivables", "Receivables"], ["finance/pending-invoices", "Pending invoices"],
  ["reports/job-details", "Job details"], ["reports/job-summary", "Job summary"],
  ["reports/payment-summary", "Payment summary"], ["administration", "Administration"],
] as const;
const engineering = [["my-jobs", "My jobs"], ["documents", "Documents"], ["profile", "Profile"]] as const;

export default async function Workspace({ params, searchParams }: {
  params: Promise<{ section?: string[] }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const supabase = await createClient();
  if (!supabase) redirect("/login");
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect("/login");

  const { data: profile, error } = await supabase
    .from("profiles").select("employee_name, role, active").eq("id", auth.user.id).maybeSingle();

  if (error || !profile?.active) {
    return <main className="mx-auto max-w-xl p-8">
      <h1 className="text-2xl font-semibold">Workspace unavailable</h1>
      <p className="my-4">{error ? "Your profile could not be loaded. Try again shortly." : "Ask your administrator to activate your ERP profile."}</p>
      {(await searchParams).error === "signout" && <p role="alert">Sign-out failed. Please try again.</p>}
      <form action={signOut}><button className="underline">Sign out</button></form>
    </main>;
  }

  const routes = profile.role === "admin" ? management : engineering;
  const { section } = await params;
  const selected = section?.join("/") ?? routes[0][0];
  const page = routes.find(([path]) => path === selected);
  if (!page) notFound();

  const showsJobs = selected === "my-jobs" || selected === "jobs";
  const jobs = showsJobs
    ? await supabase.from("jobs").select("id, job_number, start_date, work_status, report_status")
      .order("start_date", { ascending: false }).limit(50)
    : null;

  return (
    <div className="min-h-screen md:grid md:grid-cols-[15rem_1fr]">
      <aside className="border-b border-slate-200 bg-white p-5 md:border-r md:border-b-0">
        <div className="mb-5 text-lg font-semibold">Prognosys</div>
        <nav aria-label="Workspace" className="flex flex-wrap gap-1 md:grid">
          {routes.map(([path, label]) => (
            <Link key={path} href={`/workspace/${path}`} aria-current={path === selected ? "page" : undefined}
              className="rounded-md px-3 py-2 text-sm hover:bg-slate-100 aria-[current=page]:bg-indigo-50 aria-[current=page]:font-semibold aria-[current=page]:text-indigo-800">
              {label}
            </Link>
          ))}
        </nav>
      </aside>
      <main className="min-w-0 p-6 md:p-10">
        <header className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <h1 className="text-3xl font-semibold tracking-tight">{page[1]}</h1>
          <form action={signOut} className="flex items-center gap-4 text-sm">
            <span>{profile.employee_name}</span>
            <button className="rounded-lg border border-slate-300 bg-white px-3 py-2 hover:bg-slate-50">Sign out</button>
          </form>
        </header>
        {(await searchParams).error === "signout" && <p role="alert">Sign-out failed. Please try again.</p>}
        <section className="rounded-xl border border-slate-200 bg-white p-6 text-slate-600">
          {jobs ? (
            jobs.error ? <p role="alert">Jobs could not be loaded. Please try again.</p>
              : jobs.data.length === 0 ? <p>No jobs to show yet.</p>
              : <ul className="divide-y divide-slate-200">
                {jobs.data.map((job) => (
                  <li key={job.id} className="grid gap-1 py-3 sm:grid-cols-3">
                    <span className="font-semibold text-slate-900">{job.job_number}</span>
                    <span>{job.work_status}</span>
                    <span>{job.report_status}</span>
                  </li>
                ))}
              </ul>
          ) : selected === "profile" ? (
            <dl className="grid gap-2">
              <dt className="font-semibold">Name</dt><dd>{profile.employee_name}</dd>
              <dt className="font-semibold">Work email</dt><dd>{auth.user.email}</dd>
            </dl>
          ) : "This section is scheduled for a later development day."}
        </section>
      </main>
    </div>
  );
}
