# Prognosys ERP private pilot

Use fictional jobs, accounts, payments and files during this pilot. Keep the test database separate from the project that will hold company data.

## Before connecting Vercel

1. In GitHub, open `prranavv1/prognosys-erp` and check **Settings → General** for repository visibility. Use a private repository for the pilot. Confirm that Prognosys controls the GitHub, Supabase and Vercel accounts and has a second owner with recovery access.
2. In the development Supabase project's SQL Editor, run `supabase/migrations/202612040006_vehicle_catalog.sql` once after Day 5. In a fresh project, apply all six migrations in filename order. Leave public and anonymous sign-up disabled and keep `job-documents` private.
3. Keep the two fictional test accounts available. Use a management account and an engineer assigned to one fictional job. Check that your Supabase project limits cover the pilot and review the backup options in the [recovery runbook](backup-recovery.md).

## Deploy from GitHub

1. Sign in to [Vercel](https://vercel.com/) with the identity Prognosys intends to use. Create or select the company team. Choose a plan that permits business use. Hobby is limited to personal, non-commercial use. [Vercel plans](https://vercel.com/docs/plans/hobby)
2. In that team, choose **Add New → Project**, connect GitHub, and grant access to `prranavv1/prognosys-erp`. Import that repository. Select the **Next.js** preset, keep the root at the repository root, and use the repository's build script. Use a Vercel-supported Node.js version that meets the package requirement of Node 22 or later.
3. Enter the fictional test project's values in **Environment Variables**. Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. Also set `SUPABASE_SECRET_KEY` as a sensitive server variable if the pilot will test account creation. Copy it directly from your Supabase dashboard. Limit these settings to the intended pilot environments. [Vercel environment variables](https://vercel.com/docs/environment-variables)
4. Deploy. In project **Settings → Deployment Protection**, apply Vercel Authentication to the pilot URL where the team plan supports protection for that environment. Check coverage for the exact URL you will share, including any production or custom domain. Open the URL in a signed-out browser and confirm it gates access as expected before sharing with the pilot team. The ERP still requires a separate Prognosys login. [Deployment Protection](https://vercel.com/docs/deployment-protection)
5. Verify the source commit from the Vercel deployment details. If an environment variable changes, redeploy and verify the new build. Keep preview environments pointed at fictional data.

## Pilot acceptance on the Vercel URL

1. Sign in as management. Create a fictional customer, site and job, select a vehicle from the catalog and assign an engineer and instrument. Search for the job and reopen it.
2. In a separate browser session, sign in as the assigned engineer. Upload a fictional PDF, refresh and download it. Submit the report for review. As management, open and approve it.
3. As management, save the quote and PO, mark site work complete and confirm the job appears as awaiting invoice. Issue an invoice, record two partial payments, verify the outstanding balance and dashboard, and attach and redownload an expense receipt. Refresh and sign in again to confirm persistence.
4. Download all three reports. Open the files in desktop Excel and confirm the job detail export respects the date and status filters. Verify the invoice and quote amounts can be summed as numbers.
5. As the engineer, open copied links to an unassigned job, a finance page, an export and a financial receipt. Expect access denied. Remove the fictional engineer's assignment and confirm the copied engineering file link also stops working. Sign out and confirm workspace and file requests require sign-in.
6. Complete the isolated restore drill in the recovery runbook. Record the deployed URL and commit, test accounts used, checks passed, and any open issues. Decide separately when to load company data.

If a deployment fails acceptance, keep the pilot restricted and revert to the last known-good Vercel deployment. Confirm database compatibility first when the failed release changes the schema. Follow the recovery runbook before restoring data.
