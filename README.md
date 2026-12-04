# Prognosys ERP

Private operations software for Prognosys. See the [build specification](Prognosys_Build_Specification.md) for the six-day roadmap and release checks.

## Day 1

The app uses Supabase email/password sign-in and checks each user's active ERP profile. The legacy app used a username to sign in. Usernames are still stored in ERP profiles, and the team signs in with their work email. Management and engineering have different navigation. Jobs shown to engineers come from the same PostgreSQL tables that enforce assignment-based access.

### Connect a development database

1. Sign in to [Supabase](https://supabase.com/dashboard) with the account your company wants to use. Create a development project called `prognosys-erp-dev` in the company organization.
2. In Authentication settings, turn off **Allow new users to sign up** and keep anonymous sign-ins disabled. Use the SQL Editor to run the [foundation migration](supabase/migrations/202612020001_foundation.sql) once in this fresh development project.
3. Copy `.env.example` to `.env.local` in this folder. From the Supabase project's **Connect** dialog, copy the project URL and **publishable** key into the corresponding lines of `.env.local`. Save the file.
4. Open PowerShell in this folder. Run `npm.cmd install` and then `npm.cmd run dev`. Open the local address printed in PowerShell.

### Set up two test accounts

In Supabase, go to **Authentication → Users → Add user → Create new user**. Create two fictional test accounts with distinct emails and passwords and mark those test emails confirmed. In the SQL Editor, use the following query after replacing the example addresses with the test accounts' email addresses.

```sql
insert into public.profiles (id, employee_name, username, email, role)
select id, 'Avery Demo', 'avery.demo', email, 'admin'::public.employee_role
from auth.users where email = 'manager@example.test'
union all
select id, 'Jordan Demo', 'jordan.demo', email, 'junior_engineer'::public.employee_role
from auth.users where email = 'engineer@example.test';
```

### Day 1 acceptance

**Passed on 2 December 2026.** The project owner confirmed the foundation migration, both test profiles, and all live acceptance checks. The fictional records persisted across refresh and sign-in. Management saw both demo jobs, the engineer saw only the assigned job, and the direct finance route was denied. The live database script passed role visibility and temporary deactivation checks. Independently, the production build, TypeScript, local database policy checks, signed-out redirect, and Supabase Auth connection passed.

- Run [the demo records and database checks](supabase/day1_demo.sql) in the development project's SQL Editor after setting up the test accounts. Use the test email addresses above, or update them in the script to match your accounts. The final result should say `PASS: management, engineer, and deactivation database checks`. The script keeps the demo records and rolls back the temporary deactivation.
- Verify sign-in and sign-out for both accounts. Signed-out access to the workspace should send the browser to sign-in.
- Open **Jobs** as the manager and record the two demo job numbers. Open **My jobs** as the engineer and confirm it shows only the assigned job. Reload, sign out, and sign in again to check persistence.
- As the engineer, open `/workspace/finance/invoices` and confirm the app shows a page-not-found response.
- The initial migration enables read access for the routes above. App writes and file uploads are introduced with their workflows on later days.

## Day 2

Apply [the Day 2 migration](supabase/migrations/202612020002_engagements.sql) in the same development project's SQL Editor. Run the file once, after the Day 1 foundation. It keeps existing records and adds management-only writes for customers, sites, and jobs.

### Day 2 acceptance

**Passed on 2 December 2026.** The project owner confirmed the signed-in browser checklist below, including customer and site persistence, distinct job numbers, job search and updates, and assignment-based access. The live checks independently confirmed that Supabase Auth responded, the engagements view denied anonymous reads, and protected routes redirected signed-out visitors.

1. Sign in as `manager@example.test` and open **Customers**. Add a fictional customer, select **Manage**, and add a site. Edit both names and confirm that the directory shows the changes. Sites stay linked to their original customer.
2. Open **Jobs → New job**. Choose the new customer and site, select **Service**, enter a start date, and assign Jordan Demo as lead engineer. Create the job and note the number on the confirmation screen. Create a second job at the same site and confirm it has a different number.
3. Search **Jobs** by the first job number, by customer name, and by site name. Open the first job, set **Work status** to **Job Completed** and **Report status** to **Report In Review**, and save. Confirm the first job moves out of **Active**, appears in **All jobs**, and retains both statuses when you reopen it after a refresh.
4. Sign out and sign in as `engineer@example.test`. Confirm **My jobs** shows the assigned job and that **Customers** and management job editing remain unavailable. To check direct access, open the first job's management edit URL saved in step 3 and confirm you get a page-not-found screen.

The migration passed local PostgreSQL checks over Day 1 data for customer and site edits, unique job numbers, reopening edited jobs, search, active filtering, audit records, date validation, and engineer access boundaries. Live browser acceptance requires the migration and the two development accounts.

## Day 3

Apply [the Day 3 migration](supabase/migrations/202612020003_resources_and_documents.sql) once in the development project's SQL Editor. It adds resource allocation, report review and access rules for the private `job-documents` bucket.

### Day 3 acceptance

**Passed on 3 December 2026.** The project owner confirmed the live checklist, including engineer and inventory edits, assignment and return, persistent upload and download, report review, and access revocation. The production build, local database policy tests, and signed-out route checks also passed.

1. As the manager, open **People**, edit the demo engineer's display name and confirm it persists. **People** manages existing engineering profiles. Account invitations, role changes and account deactivation are scheduled for Day 5.
2. In **Instruments**, add a fictional Camera with a unique asset number and an available location. Edit it and refresh. Open a fictional job and select **Team & instruments**. Save a planned test, select an eligible supporting engineer if the project has one, and assign the camera. It should appear in the inventory as **In use**, with the job number and site. Open a second job and confirm the camera is unavailable there. Return it from the first job, enter a return location, and confirm it is available for assignment again. With two management tabs open before assignment, submitting the same instrument to both jobs should succeed once and show an assignment conflict in the other tab.
3. Sign in as the assigned engineer. In **My jobs**, open the job and confirm its planned tests and instruments are visible. Upload a fictional PDF as **Job report**, and optionally upload a separate **Supporting document**. Files can be PDF, JPG, PNG, DOCX or XLSX up to 6 MB. Refresh, download the uploaded report from its history, and open it to confirm the contents. Mark reporting in progress and submit the report for review.
4. As the manager, open **Report review**. Download the report, return it for revision, and confirm the engineer sees **Reporting In Progress**. Submit it again as the engineer, then approve it as the manager. Confirm **Report Completed**, the reviewer and finish date persist after refresh, and work status is unchanged.
5. Copy the fictional job's engineer detail URL and its **Download** link. As the manager, remove the engineer's lead or supporting assignment. As that engineer, confirm the job and file disappear from **My jobs** and **Documents**. Open both copied URLs and confirm the app denies them. A signed-out visitor should also be unable to download the file. Restore the fictional assignment if you want to reuse it.

Local PostgreSQL verification applied all three migrations and checked engineer edits, instrument allocation/return, duplicate allocation, document ownership and scope, metadata verification, discard and retry, report transitions, and access revocation. Live Storage file transfer and signed-in browser acceptance are tracked separately until the hosted migration and these checks run.

## Day 4

Apply [the Day 4 migration](supabase/migrations/202612030004_finance.sql) once in the development project's SQL Editor after Day 3. Use fictional test data. GST is the actual tax amount from the invoice. The application adds it to the net amount and derives paid status and outstanding balance from the payment records.

### Day 4 acceptance

**Passed on 3 December 2026.** The project owner confirmed the live finance workflows, including quote and PO storage, invoice and GST reconciliation, partial payments, expense receipts, and finance access rules. Job 2026004 was confirmed in the Pending Invoices workflow. Local decimal, permission and queue regression checks also passed.

1. As the manager, use a fictional job with finish date filled in and **Work status** set to **Site Executed**. Open the job's **Finance** tab. Save a quote of ₹1,500.01, a quote number and date, and a PO number and date. Upload fictional PDF attachments for the quote and PO. Refresh and confirm you can download them.
2. Open **Pending invoices** before creating an invoice. The job should appear under **Awaiting invoice** with its estimated quote and days since finish. Add a remark, refresh, and confirm it persists.
3. Create an invoice on that job with net ₹1,000.05 and GST ₹180.01. Confirm gross ₹1,180.06. Use a fictional invoice date at least 60 days ago and a later due date that is still in the past if you want to exercise both aging counts. Attach a fictional invoice PDF. The job should leave **Awaiting invoice** and the issued invoice should appear in both queues.
4. Record payments of ₹400.01 and ₹200.02, dated between invoice date and today. Confirm ₹600.03 received, ₹580.03 outstanding and **Partially Paid** after refresh. Try ₹580.04 and confirm it is rejected. Confirm **Receivables** shows the same outstanding amount, invoice age, and days overdue from the due date. Save an invoice remark in either queue and confirm it appears in the other. Record the remaining ₹580.03 and confirm the invoice is marked **Paid (Payment Done)** and drops out of both outstanding queues.
5. Under **Expenses**, open the job, create two fictional expenses, edit one, and attach a PDF receipt. Refresh and download it to confirm persistence. Remove the other expense and confirm it disappears from the active list. Removed expenses and their receipts are retained for audit.
6. Copy the job finance URL, invoice URL and receipt download link. Sign in as an engineer assigned to the job. Open each copied link and confirm access is denied. **My jobs** and engineering documents should still work for the assigned job.

The local PostgreSQL checks cover the upgrade over Days 1–3, exact decimal balances, payment retry protection, overpayment rejection, queue changes, aging, financial attachment metadata and access rules. Signed-in browser workflows and live file transfers still require the hosted migration and acceptance checks above.

## Day 5

Run [the Day 5 migration](supabase/migrations/202612030005_reports_and_administration.sql) once in the development project's SQL Editor after Day 4. The dashboard and all reports query PostgreSQL under the signed-in account.

For **Administration → Create account**, copy the project's secret API key from **Settings → API Keys** in Supabase into the `SUPABASE_SECRET_KEY` line in your local `.env.local`, then restart the ERP. Keep this value on the server and out of Git and chat. Existing accounts, role changes, and reports work without this key. An account is created privately with an initial password and no invitation email. Share it through your team's approved channel.

### Day 5 acceptance

**Confirmed on 4 December 2026.** The owner verified live dashboards, reports, expense controls, account creation and deactivation. CSV files downloaded but did not open in Excel. Day 6 replaces those downloads with native workbooks.

1. As management, open **Overview**. Compare active jobs, pending reports, and instrument availability with their lists. Compare outstanding payments against Receivables. Record a small payment on an existing fictional invoice, refresh Overview, and confirm the outstanding amount decreases by that payment and the monthly received amount increases. Verify billed revenue does not change.
2. In **Job summary**, select a year containing test work. Verify all 12 months appear and the totals agree with job start and finish dates. In **Payment summary**, confirm billed and received amounts appear in the months of invoice issue and payment, respectively. Compare unpaid balances to Receivables, taking the report's invoice-year filter into account. Awaiting-invoice estimates are separate from billed revenue.
3. In **Job details**, set both invoice dates and a payment status. Open the result's invoice and compare amounts and dates. Export this report and both summaries and open the CSV files in Excel. The detail export should match the filter across all pages.
4. Under **Administration**, create a fictional engineer. Use that account in another browser profile and confirm the ERP starts at **My jobs**. Change the fictional account's role, verify its workspace after refresh, then deactivate it and verify access is removed. The historical profile is retained. As an engineer, open a copied finance, report, or export URL and confirm access is denied.
5. Reopen a prior job and expense. Confirm the expense list opens without a form, **Edit** opens **Save expense** and **Cancel**, and **View Receipts** opens its own upload and download panel. Check Invoices, Pending invoices, and Receivables on a narrow browser window. Check that job editing, tool allocation, report upload and review, and invoice payment still work.

The local SQL checks cover report totals and event dates, year and status filters, zero months, dashboard drill-down data, account authorization, and engineer access. Live authenticated acceptance needs the hosted migration and the browser checks above.

## Day 6

- [Specification and legacy audit](docs/release-audit.md)
- [Vercel account setup and pilot checklist](docs/pilot-release.md)
- [Database and private file backup and recovery](docs/backup-recovery.md)
- [Read-only hosted database access check](supabase/day6_verify_live.sql)

The reports now download `.xlsx` workbooks. Apply the vehicle catalog migration in the development project, then open all three exports in desktop Excel and complete the fictional pilot checklist before adding company records.
