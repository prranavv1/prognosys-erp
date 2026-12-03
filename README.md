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
