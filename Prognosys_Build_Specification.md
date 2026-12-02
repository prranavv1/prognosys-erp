# Prognosys | Internal operations management
## Version 1 build specification
Prepared 2 December 2026

Reference: [final_prog](https://github.com/prranavv1/final_prog), main commit d16434b6cbf65376b481037e25f842a33b01000b. Requirements come from the original implementation and discussions with Pranav. Real Excel templates are unavailable; example records must be fictional.

### 1. Goal and users

Replace Excel-based operational tracking with a private web application for one company. Management (3–5 users) can access all operational and financial records. Field engineers have limited access to their assigned work and can upload documents and report progress. The release target is six days, subject to acceptance checks and account provisioning.

### 2. Job lifecycle

Customer request → quotation → purchase order → job creation → personnel and instrument assignment → site execution → report preparation → management review → invoice → payment → closure.

Job work status, report status and invoice status must be independent. A job can be operationally complete while payment remains outstanding.

### 3. Feature coverage and old-to-new navigation

| Original page or menu | New application capability |
|---|---|
| Login, logout | Private authentication and secure session handling |
| Home | Management dashboard; engineer landing page with assigned jobs |
| New Job | Guided job creation with automatically generated number |
| Update Job | Search by job number, edit details, allocate resources, upload reports and supporting documents |
| Current Engagements | Search by job number, customer, site; counts, job/report status, lead engineer, edit/open actions; active and all-job views |
| Job Details | Job financial report with invoice date range and payment-status filtering |
| Asset Summary | In-use instruments and available inventory with asset location and related job |
| Job Financials | Look up job, load/save invoice, payments, supporting documents |
| Job Expenses | Multiple expense records per job, create/edit/delete, receipt upload and document access |
| Accounts Receivable | Invoice aging, unsettled balances, 30/60-day counts, editable remarks and refresh |
| Pending Invoices | Jobs awaiting invoicing plus partially paid/unpaid invoices with distinct labels, quote, outstanding amount, elapsed days and remarks |
| Job Summary | Year filter, totals, completion rate, monthly starts/completions/progress, status distribution |
| Payment Summary | Year filter, payment totals, monthly financial chart and payment distribution |
| Add User / Manage Users | Real user directory, create/invite accounts, edit roles, deactivate users |
| My Profile | Signed-in employee information |
| New supporting capability | Customer/site directory, engineer directory, instrument catalog, job document history, dashboard and Excel-compatible exports |

Primary navigation: Overview, Jobs, Customers, People, Instruments, Finance (Invoices, Expenses, Receivables, Pending invoices), Reports (Job details, Job summary, Payment summary), Administration. Engineers see My jobs, Documents and Profile.

### 4. Full field inventory

| Record | Fields / legacy labels to preserve |
|---|---|
| Customer | Customer ID, customer name |
| Site | Customer, site/location, state, country |
| Job | Internal ID, unique Job Number, customer, product/service, site, state, country, plant type, start date, finish date, report finish date, transport mode, vehicle details, driver accompanied, lead engineer, supporting engineers (multiple), assets carried (multiple), planned tests (multiple), machine & activity details, current job status, job report status, report prepared by, report reviewed by, quote amount (INR), remarks, job report file, supporting documents/images |
| Quote / purchase order | Job, quote amount, optional quote reference/date/document, PO reference/date/document |
| User / engineer | ID, employee name, username, email, role, account status; password managed by authentication provider; profile |
| Instrument | Asset number, asset type, available location, assignment to job, client/site, job start date, lead engineer, job status |
| Invoice | Internal ID, job link, invoice number, invoice date, net amount, GST amount, gross amount, payment due date, payment date, payment status, remarks, invoice document, supporting documents |
| Payment | Invoice, date, amount, optional reference/remarks; supports multiple receipts and exact balance |
| Expense | Expense ID, job link, type, amount, date, payment status, submitted-by engineer, receipt/document |
| Document | Job and optional invoice/expense, category, original file name, storage path, MIME type, file size, uploaded by, timestamp |
| Audit event | Actor, operation, entity, timestamp, summary |

Job financials and expense forms should automatically display the related job number, customer, start/finish dates, site, state, country, product/service, job status and report status. These derive from the job and do not require duplicate data entry.

### 5. Original dropdown values and configurable reference data

- Product/service: Product, Service.
- Plant type: Hydroelectric, Thermal, Nuclear, Wind, Solar, Others.
- Transport: By Air, Prognosys Vehicle, Public Transport - Bus, Public Transport - Train, Own Transportation, Other.
- Vehicle: Mahindra Xylo, Innova, Swift; management can maintain additional vehicles. Driver accompanied: Yes/No.
- Initial geography options: Telangana, Andhra Pradesh, Karnataka, Tamil Nadu, Maharashtra, Gujarat, Rajasthan; India, United Arab Emirates, Singapore, Qatar, Saudi Arabia. Permit other locations.
- Work status: To Be Executed, In Progress, Site Executed, Reporting, Cancelled / On Hold, Job Completed.
- Report status: Job To Be Executed, Job Completed, Reporting Not Started, Reporting In Progress, Report In Review, Report Completed, Job Cancelled / On Hold.
- Planned tests: Insulation Resistance Test, Polarization Index Test, Tan Delta / Dissipation Factor, Partial Discharge Measurement, Infrared Thermography, Vibration Analysis, Functional / Operational Test, Others.
- Asset types: Camera, Laptop, Testing Kit, Tool Box. Create individual inventory records with unique asset numbers.
- Expense type: Travel, Accommodation, Food, Misc.
- Expense payment status: Not Paid, In Process, Payment Done.
- Invoice payment status: Not Paid (Awaiting Payment), Partially Paid, Paid (Payment Done).
- Original account roles: Admin, Senior Engineer, Junior Engineer. Proposed permissions: Admin = management; Senior/Junior Engineer = assigned-job access only. Management can configure actual engineer names.
- Demo engineer names and records will be fictional; replace them with the actual directory before launch.

### 6. Database and business rules

Use PostgreSQL with tables for profiles, customers, sites, jobs, yearly job counters, job_engineers, assets, job_assets, test_types, job_tests, invoices, payments, expenses, documents and audit_events. Use typed foreign keys and unique constraints, a single canonical representation of statuses, and numeric decimal currency fields.

- Job number uses YYYY followed by a three-digit minimum sequence, e.g. 2026001. Allocate atomically so two simultaneous creates cannot collide. Use India business date.
- Customer/site and employee/instrument master records are managed once and referenced everywhere.
- A single primary lead engineer per job; multiple supporting engineers and instruments. Prevent duplicate selections and flag conflicting instrument assignments; release instruments when returned.
- Gross amount = net + GST. GST amount entered from the actual invoice. Total received = sum of payment entries. Outstanding = gross minus received. Prevent overpayment in normal workflows.
- Pending invoicing: jobs with completed site work and no invoice. Include original pending-invoice view of unpaid/partially paid invoices with a distinct status. Receivables = outstanding issued invoices. Invoice age from invoice date; overdue from due date. For yet-to-invoice rows show days since site/job finish and quote amount as estimated value.
- Job reporting: monthly starts, completions and progress; explicitly label whether cohort or event date is used. Year selection includes all relevant years, and 12 months appear even with zero activity.
- Payment reporting: actual receipts by payment date, balances outstanding on invoices, billed revenue by invoice date, and separate yet-to-invoice estimate. Preserve the original Received, In Progress, Pending and Total Revenue metrics with clear definitions.
- Job detail report columns: job number, invoice number, client, site, job finish date, invoice date, invoice/quote amount, due date, payment date, invoice status.
- Asset summary columns: asset number/type, assigned job number, client, site, start date, lead engineer, job status; available assets show location.
- Receivables columns: job/invoice number, client/site, gross amount, actual balance, job finish, invoice date, due date, invoice age, remarks. Pending invoices: job, client/site, quote, job finish, report finish status, pending amount, days, remarks.
- Keep user and engineering records referenced by history when deactivating accounts. Validate required fields and dates at the server and show clear error messages.
- Document uploads must be stored persistently and connected to the correct job, invoice or expense. Users must be authorized to download them.

### 7. Proposed technology

Next.js (TypeScript) for interface and server logic, Tailwind CSS for styling, PostgreSQL via Supabase, Supabase Auth and private Storage, GitHub for version history, Vercel for deployment. Use one repository and versioned database migrations. Verify service plan suitability, account ownership, and production limits when provisioning. Use test data during development.

Database access must enforce management and assigned-engineer permissions even if someone directly visits a URL. Financial amounts, quotes, expenses, receipts and financial documents are restricted to management. Engineering uploads are scoped to assigned jobs; management approves report status and can access all records. No public registration. Use server-side validation and audit meaningful edits. Store service credentials in environment variables. Keep legacy credentials/configuration and data dumps out of the new repository.

### 8. Visual direction

Premium, restrained enterprise design drawing general inspiration from Linear, Vercel and Stripe. Create a distinct Prognosys interface using its own logo, neutral white/soft-gray surfaces, dark slate text, subtle borders, a restrained blue/indigo accent, clear status colors, clean typography, consistent spacing and simple line icons. Desktop-first, usable tablet/mobile layouts. 

Dashboard shows active jobs, pending reports, outstanding payments, revenue/expenses, upcoming jobs and instrument availability. Use concise KPI cards and charts, a searchable table, drill-down links and actionable queues. Job detail page has Overview, Team & instruments, Reports & files, Finance and Activity tabs (permitted tabs only). Forms grouped by task, clear defaults and validation. All views include loading, empty, success and error states.

### 9. Six-day implementation schedule and acceptance gates

| Day | Build | Verification |
|---|---|---|
| 1 | Repository/project foundation, relational migrations, authentication and navigation | Login, role policies and persistent database verified |
| 2 | Customer/site directory, job creation/update/current engagements | Create two jobs, search, reopen and edit; unique numbering |
| 3 | Engineers, instrument inventory, allocation, reports and files | Assignment constraints; authorized upload/download survives reload |
| 4 | Quotation/PO fields, invoices, partial payments, expenses and queues | Amounts reconcile; receipt uploads; permissions tested |
| 5 | Dashboard, all reports, user management, Excel-compatible export and refinement | Metrics derived from records; engineer views exclude finance |
| 6 | End-to-end acceptance, defects, backups/export, deploy private pilot | Management and field engineer test accounts complete workflow |

### 10. Release acceptance scenario

Create a fictional customer and site, create a job, book engineers and instruments, execute it, upload and review a report, enter quote/invoice and an expense receipt, record two partial payments, verify receivables and dashboard balances, then close the job. Refresh and sign in again to confirm persistence. A field engineer can access assigned jobs and engineering documents but cannot access another employee's job or financial data by URL or direct request. Validate every page in section 3. Before real records are introduced, review permissions, recovery/backup arrangements and import mapping with management.

### 11. Assumptions awaiting business validation

- Exact historical Excel columns, real engineer and instrument lists, customer data and desired accounting exports are not yet available.
- The original system supported one invoice per job. The proposed database supports multiple invoices to avoid future structural changes; confirm if needed in daily workflow.
- Invoice/PO references and actual partial payment values supplement the original project.
- The original hard-coded asset/user pages, ambiguous status mappings, incomplete uploads and inaccurate partial payment totals require complete working replacements.
- Exact production accounts and hosting will be provisioned during development. Six days is a target for a tested pilot, with production go-live based on acceptance.
