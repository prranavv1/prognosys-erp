# Day 6 specification and legacy audit

Reviewed the build specification and the legacy React page inventory at `d16434b6cbf65376b481037e25f842a33b01000b`. The legacy checkout served as a read-only functional reference.

| Legacy workflow | ERP coverage |
| --- | --- |
| Login, Home, My Profile | Private sign-in and sign-out, management dashboard, assigned engineer jobs, employee profile |
| New Job, Update Job, Current Engagements | Database job numbering, searchable active and all-job views, editing, catalogs and allocation |
| Asset Summary | Instrument inventory, in-use and available locations, assignment and return |
| Job Financials, Job Expenses | Quotes and POs, invoice amounts and GST, partial payments, separate receipt actions and expense history |
| Accounts Receivable, Pending Invoice | Outstanding issued invoices, invoice age and days overdue, editable remarks, unissued jobs with estimated quote values |
| Job Details, Job Summary, Payment Summary | Filtered detail, annual summaries, 12-month charts and native Excel workbooks |
| Add User, Manage Users | Management creates private accounts with an initial password, assigns roles and deactivates profiles while retaining history |
| Additional requirements | Customer and site directories, configurable vehicle catalog, report review, persistent private files, job activity history |

Day 5 live acceptance passed for the dashboard, reports, expense UI and account lifecycle. The owner confirmed CSV downloads worked and Excel did not open them. Day 6 replaces the CSV downloads with native Excel workbooks and adds the missing vehicle catalog. The account provisioning workflow uses direct management creation. Actual Excel import mappings, real reference data and the daily preference for one or multiple invoices remain business decisions for the owner.

The hosted pilot and the isolated recovery rehearsal are tracked in the [pilot checklist](pilot-release.md). Use fictional data until the company owner signs off.

## Verification on 4 December 2026

- The production build and TypeScript passed.
- All six migrations ran in local PostgreSQL. A fictional workflow covered customer/site and job creation, vehicle history, allocation conflict prevention, report approval, invoice and partial payments, receipt metadata, dashboard reconciliation, and engineer access revocation. The local Storage test checked database policies using fictional object metadata.
- All three export handlers produced valid workbooks with fictional records. An independent workbook reader confirmed typed figures, dates, and 12-month summaries. The job detail test exported 501 records over two database pages without interpreting text as a formula.
- The owner confirmed the hosted vehicle migration succeeded. Hosted checks confirmed public registration is disabled and anonymous requests cannot read vehicles, reports, invoice balances or document metadata.
- Desktop Excel opening, the complete two-account workflow on Vercel, and an isolated backup restore remain pilot acceptance checks.
