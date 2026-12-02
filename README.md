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
