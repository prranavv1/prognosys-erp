import type { createClient } from "./supabase";

export type Database = NonNullable<Awaited<ReturnType<typeof createClient>>>;
export const productServices = ["Product", "Service"];
export const plantTypes = ["Hydroelectric", "Thermal", "Nuclear", "Wind", "Solar", "Others"];
export const transportModes = ["By Air", "Prognosys Vehicle", "Public Transport - Bus", "Public Transport - Train", "Own Transportation", "Other"];
export const workStatuses = ["To Be Executed", "In Progress", "Site Executed", "Reporting", "Cancelled / On Hold", "Job Completed"];
export const reportStatuses = ["Job To Be Executed", "Job Completed", "Reporting Not Started", "Reporting In Progress", "Report In Review", "Report Completed", "Job Cancelled / On Hold"];
export const states = ["Telangana", "Andhra Pradesh", "Karnataka", "Tamil Nadu", "Maharashtra", "Gujarat", "Rajasthan"];
export const countries = ["India", "United Arab Emirates", "Singapore", "Qatar", "Saudi Arabia"];
export const vehicles = ["Mahindra Xylo", "Innova", "Swift"];

export type Customer = { id: number; name: string };
export type Site = { id: number; customer_id: number; name: string; state: string; country: string };
export type Person = { id: string; employee_name: string; active: boolean };
export type Job = {
  job_number: string;
  site_id: number;
  product_service: string;
  plant_type: string | null;
  start_date: string;
  finish_date: string | null;
  report_finish_date: string | null;
  transport_mode: string | null;
  vehicle_details: string | null;
  driver_accompanied: boolean | null;
  lead_engineer_id: string | null;
  machine_activity_details: string | null;
  work_status: string;
  report_status: string;
  report_prepared_by: string | null;
  report_reviewed_by: string | null;
  remarks: string | null;
};

export async function readDirectory(db: Database) {
  const [customers, sites] = await Promise.all([
    db.from("customers").select("id, name").order("name").order("id").returns<Customer[]>(),
    db.from("sites").select("id, customer_id, name, state, country").order("name").order("id").returns<Site[]>(),
  ]);
  return { customers: customers.data ?? [], sites: sites.data ?? [], error: Boolean(customers.error || sites.error) };
}
