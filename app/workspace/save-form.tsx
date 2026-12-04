"use client";

import Link from "next/link";
import { startTransition, useActionState, useState, type ReactNode } from "react";
import type { Customer, Site } from "../../lib/operations";
import type { SaveResult } from "./operations-actions";

export function SaveForm({ action, label, children, cancelHref }: {
  action: (previous: SaveResult, form: FormData) => Promise<SaveResult>;
  label: string;
  children?: ReactNode;
  cancelHref?: string;
}) {
  const [state, submit, pending] = useActionState(action, {});
  return (
    <form action={submit} className="grid gap-5" onSubmit={event => {
      event.preventDefault();
      const formData = new FormData(event.currentTarget);
      startTransition(() => submit(formData));
    }}>
      {children && <fieldset disabled={pending} className="grid min-w-0 gap-4">{children}</fieldset>}
      {state.error && <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-800">{state.error}</p>}
      <div className="flex flex-wrap items-center gap-2">
        <button disabled={pending} className="erp-primary">{pending ? "Saving…" : label}</button>
        {cancelHref && <Link className="erp-secondary" href={cancelHref}>Cancel</Link>}
      </div>
    </form>
  );
}

export function JobLocation({ customers, sites, selectedSite }: {
  customers: Customer[];
  sites: Site[];
  selectedSite?: number;
}) {
  const initialCustomer = sites.find(site => site.id === selectedSite)?.customer_id;
  const [customerId, setCustomerId] = useState(initialCustomer?.toString() ?? "");
  const [siteId, setSiteId] = useState(selectedSite?.toString() ?? "");
  const options = sites.filter(site => String(site.customer_id) === customerId);

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <label className="erp-field">Customer
        <select className="erp-input" value={customerId} required onChange={event => {
          setCustomerId(event.target.value);
          setSiteId("");
        }}>
          <option value="">Select customer</option>
          {customers.map(customer => <option key={customer.id} value={customer.id}>{customer.name}</option>)}
        </select>
      </label>
      <label className="erp-field">Site
        <select className="erp-input" name="site_id" value={siteId} required disabled={!options.length} onChange={event => setSiteId(event.target.value)}>
          <option value="">{customerId && !options.length ? "This customer has no sites" : "Select site"}</option>
          {options.map(site => <option key={site.id} value={site.id}>{site.name} ({site.state}, {site.country})</option>)}
        </select>
      </label>
    </div>
  );
}
