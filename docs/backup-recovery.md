# Database and document recovery

A recoverable backup contains PostgreSQL and a matching copy of the private files. Supabase database backups contain Storage metadata, while the file bytes live in Storage. Recover both from the same capture window. [Supabase database backups](https://supabase.com/docs/guides/platform/backups)

## Take a backup

1. Record the Supabase project reference, UTC capture time, latest applied migration, app commit, and operator in a private backup log. Choose a short window when test users are signed out and mutations are paused so the database and file copies match.
2. Open **Database → Backups** in Supabase and record the latest restorable snapshot. If your plan lacks a suitable download or you want a portable copy, follow the current CLI guide to save the roles, schema and data dumps. Follow its sections on Auth, Storage policies and migration history. Use a direct or session-pooler connection from the dashboard and keep the connection password out of the backup log and terminal history. [Supabase CLI backup and restore](https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore)
3. Copy the actual objects from the private `job-documents` bucket using the Supabase Storage dashboard for a small pilot or the official S3-compatible bulk-copy workflow. Preserve the full bucket-relative object paths, file sizes and MIME types. Download one known file from the ERP and compare its SHA-256 hash with the corresponding backup object. [Supabase Storage downloads](https://supabase.com/docs/guides/storage/management/download-objects)
4. Store the database dump and object copies in one timestamped, encrypted backup set outside Git. Limit access to the designated owners and keep an independent copy. Include a manifest with counts, paths and hashes for the objects and checksums for the database files.
5. Have the owners agree on retention, backup frequency, maximum acceptable data loss and recovery time before using company data. Time a recovery rehearsal against those targets.

## Rehearse recovery in an isolated test project

1. Create a separate recovery project with no production traffic. Record its project reference before any import. Leave public and anonymous signup disabled. Use separate credentials and a separate local app environment or restricted Vercel preview.
2. Use the selected Supabase backup restore workflow for that target. For a logical restore, follow the official ordering for roles, schema and data so existing Auth IDs and profile relationships are preserved. Restore application schema, grants and private Storage policies using the backup and versioned migrations as appropriate. Check which migration versions the restored schema already contains before applying any files.
3. Restore the object bytes to the private bucket with the original paths. Use the Storage API or S3-compatible tooling to write bytes. Validate that the resulting metadata and the app's document records resolve to the files. Do not copy files into a public bucket.
4. Check counts of customers, jobs, invoices, payments, expenses, profiles and finalized documents against the backup log. Compare at least one invoice balance and one dashboard total. Open an engineering PDF and a finance receipt and compare the restored file hashes to the manifest.
5. Sign in with fictional manager and engineer accounts. Confirm private download, assignment isolation, finance denial, and one new job number advancing past the restored sequence. Record the recovered timestamp, elapsed time, remaining discrepancies, and owner sign-off.

## Recover an incident

Restrict access and pause writes. Preserve the affected project's database and files first. Pick the newest coherent backup that predates the incident, restore to an isolated target, and repeat the checks above. Obtain company owner approval before switching the app to the recovered project. Change the environment variables, redeploy, verify both roles on the new deployment, and document the recovery window. Keep the affected project isolated until the owners decide how to retain it.
