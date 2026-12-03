export const expenseTypes = ["Travel", "Accommodation", "Food", "Misc"];
export const expenseStatuses = ["Not Paid", "In Process", "Payment Done"];

const inr = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });

export function money(value: number | string | null) {
  return value == null ? "—" : inr.format(Number(value));
}

export function paise(value: string) {
  if (!/^\d{1,12}(?:\.\d{1,2})?$/.test(value)) return null;
  const [whole, fraction = ""] = value.split(".");
  return BigInt(whole) * BigInt(100) + BigInt(fraction.padEnd(2, "0"));
}

export function businessDate() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}
