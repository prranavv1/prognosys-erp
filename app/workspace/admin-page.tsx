import Link from "next/link";
import { notFound } from "next/navigation";
import type { Database } from "../../lib/operations";
import { createAccount, saveVehicle, updateAccount } from "./admin-actions";
import { LoadError, Notice, Panel, Text } from "./operations-pages";
import { SaveForm } from "./save-form";

type Account = { id: string; employee_name: string; username: string; email: string; role: string; active: boolean };
const roleLabels: Record<string, string> = { admin: "Management", senior_engineer: "Senior Engineer", junior_engineer: "Junior Engineer" };

export async function Administration({ db, member, viewer, saved }: { db: Database; member?: string; viewer: string; saved?: string }) {
  const creating = member === "new";
  const listing = !member;
  if (member && !creating && !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(member)) notFound();
  const request = db.from("profiles").select("id,employee_name,username,email,role,active").order("employee_name");
  const rows = creating ? null : await (listing ? request : request.eq("id", member!)).returns<Account[]>();
  if (rows?.error) return <LoadError />;
  const ready = Boolean(process.env.SUPABASE_SECRET_KEY);
  const account = listing ? undefined : rows?.data?.[0];
  if (!listing && !creating && !account) notFound();
  return <div className="grid gap-4">
    {saved === "created" && <Notice>Account created.</Notice>}
    {saved === "updated" && <Notice>Account settings saved.</Notice>}
    {listing ? <Panel>
      <header className="mb-3 flex flex-wrap items-center justify-between gap-3"><h2 className="erp-title">User directory</h2>
        <div className="flex flex-wrap gap-2"><Link className="erp-secondary" href="/workspace/administration/vehicles">Vehicle catalog</Link>
          <Link className="erp-primary" href="/workspace/administration/new">Create account</Link></div></header>
      <ul className="divide-y divide-slate-200">{rows?.data?.map(user => <li key={user.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
        <div className="min-w-0 break-words"><p className="font-semibold">{user.employee_name}</p><p className="text-sm text-slate-600">{user.email} · {roleLabels[user.role]}</p></div>
        <div className="flex items-center gap-3"><span className={user.active ? "status-pill status-green" : "status-pill"}>{user.active ? "Active" : "Inactive"}</span>
          <Link className="erp-secondary" href={`/workspace/administration/${user.id}`}>Edit account</Link></div>
      </li>)}</ul>
    </Panel> : <Panel>
      <h2 className="erp-title mb-4">{creating ? "Create account" : `Edit account · ${account?.email}`}</h2>
      {creating && !ready ? <p role="status" className="mb-4 text-slate-600">Set SUPABASE_SECRET_KEY on the server to enable private account creation.</p>
        : <SaveForm action={account ? updateAccount.bind(null, account.id) : createAccount} label={creating ? "Create account" : "Save account"} cancelHref="/workspace/administration">
          <div className="grid gap-4 sm:grid-cols-2">
            <Text label="Employee name" name="employee_name" value={account?.employee_name} required />
            <Text label="Username" name="username" value={account?.username} required />
            {creating && <><Text label="Email" name="email" type="email" required />
              <label className="erp-field">Temporary password<input className="erp-input" type="password" name="password" autoComplete="new-password" minLength={14} maxLength={72} required /></label></>}
            <label className="erp-field">Role
              <select className="erp-input" name="role" defaultValue={account?.role ?? "junior_engineer"} required>
                {Object.entries(roleLabels).filter(([key]) => account?.id !== viewer || key === "admin").map(([key, label]) => <option key={key} value={key}>{label}</option>)}
              </select>
            </label>
            {account && <label className="erp-field">Account status
              <select className="erp-input" name="active" defaultValue={account.active ? "yes" : "no"}>
                <option value="yes">Active</option>{account.id !== viewer && <option value="no">Inactive</option>}
              </select>
            </label>}
          </div>
        </SaveForm>}
      {creating && !ready && <Link className="erp-link" href="/workspace/administration">Back to user directory</Link>}
    </Panel>}
  </div>;
}

export async function VehicleCatalog({ db, saved }: { db: Database; saved?: string }) {
  const vehicles = await db.from("vehicles").select("id,name,active").order("name");
  if (vehicles.error) return <LoadError />;
  return <div className="grid gap-4">
    <Link className="erp-link justify-self-start" href="/workspace/administration">Administration</Link>
    {saved === "vehicle" && <Notice>Vehicle saved.</Notice>}
    <Panel><h2 className="erp-title mb-4">Add vehicle</h2>
      <SaveForm action={saveVehicle.bind(null, null)} label="Add vehicle"><Text name="name" label="Vehicle name" required /></SaveForm>
    </Panel>
    <Panel><h2 className="erp-title mb-4">Vehicle catalog</h2><ul className="divide-y divide-slate-200">
      {vehicles.data.map(vehicle => <li key={vehicle.id} className="py-3">
        <details><summary className="cursor-pointer font-semibold">{vehicle.name} · {vehicle.active ? "Active" : "Inactive"}</summary>
          <div className="mt-3"><SaveForm action={saveVehicle.bind(null, String(vehicle.id))} label="Save vehicle">
            <Text name="name" label="Vehicle name" value={vehicle.name} required />
            <label className="erp-field">Status<select className="erp-input" name="active" defaultValue={vehicle.active ? "yes" : "no"}>
              <option value="yes">Active</option><option value="no">Inactive</option>
            </select></label>
          </SaveForm></div>
        </details>
      </li>)}
    </ul></Panel>
  </div>;
}
