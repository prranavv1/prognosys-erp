# Prognosys ERP

Read [the agreed build specification](Prognosys_Build_Specification.md) before changing the app. Use the six-day roadmap and its acceptance gates to scope and verify work. Treat unresolved business assumptions in section 11 as open.

- Build in this repository with Next.js App Router, TypeScript, Tailwind CSS, Supabase PostgreSQL, Auth and private Storage. Use versioned migrations and Vercel for the private pilot.
- Use the old final_prog repository as a workflow and terminology reference. Build fresh code and use fictional records. Keep legacy data, credentials, and untracked environment files out of Git.
- Provision accounts privately. Management has operational and financial access. Senior and junior engineers can access assigned jobs. Enforce authorization in PostgreSQL, Storage and server-side entry points.
- Keep work, report, and invoice statuses independent. Store INR as decimal amounts and allocate job numbers atomically using the India business date.
- Use the specification's labels and restrained enterprise visual direction. Keep features usable on smaller screens.
- Explain any required owner actions in plain language. Record which acceptance checks actually ran and which still need a configured environment.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
