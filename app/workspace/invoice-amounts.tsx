"use client";

import { useState } from "react";
import { money, paise } from "../../lib/finance";

export function InvoiceAmounts({ net = "", gst = "" }: { net?: string; gst?: string }) {
  const [netAmount, setNet] = useState(net);
  const [gstAmount, setGst] = useState(gst);
  const netPaise = paise(netAmount);
  const gstPaise = paise(gstAmount);
  const gross = netPaise === null || gstPaise === null ? null : Number(netPaise + gstPaise) / 100;
  return <div className="grid gap-3 sm:grid-cols-3">
    <label className="erp-field">Net amount (INR)
      <input className="erp-input" name="net_amount" inputMode="decimal" maxLength={15} required value={netAmount} onChange={event => setNet(event.target.value)} />
    </label>
    <label className="erp-field">GST amount (INR)
      <input className="erp-input" name="gst_amount" inputMode="decimal" maxLength={15} required value={gstAmount} onChange={event => setGst(event.target.value)} />
    </label>
    <div className="erp-field content-start">Gross amount
      <output className="erp-input bg-slate-50 tabular-nums">{money(gross)}</output>
    </div>
  </div>;
}
