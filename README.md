# QCMS — Quality Control Management System

Internal receiving and QC inspection management for a production workflow: digitized receiving / QC forms, role-based access, QC assignment, dashboards, reports and exports, audit logs, and transactional email.

Built with **Next.js 16 (App Router)**, **React 19**, **TypeScript (strict)**, **Turso / libSQL + Drizzle ORM**, **Better Auth**, **Sendust** (`@sendust/ts`), **TanStack Query + Table**, **React Hook Form + Zod**, **Tailwind CSS v4**, **Radix UI**, **Motion**, **Recharts**, **ExcelJS**, and **jsPDF**.

---

## Requirements

- **Node.js >= 22.23.5** (required by `@sendust/ts`; `package.json` pins `engines.node`).
- npm (or any compatible package manager).

## Getting started

```bash
# 1. Install dependencies
npm install

# 2. Configure environment
cp .env.example .env.local
#   - set BETTER_AUTH_SECRET  (e.g. `openssl rand -base64 32`)
#   - keep TURSO_DATABASE_URL=file:./data/qcms.db for local development
#   - optionally fill SMTP_* / EMAIL_FROM to send real email

# 3. Create the database schema
npm run db:migrate

# 4. Seed the first Super Admin
#    Set SUPER_ADMIN_EMAIL in .env.local. Set SUPER_ADMIN_PASSWORD (>= 10 chars)
#    or leave it blank to have a random password printed once to the terminal.
npm run db:seed

# 5. Start the app
npm run dev
```

Open <http://localhost:3000>. Unauthenticated visitors are redirected to `/login`.

> **Local email with Mailpit:** run `npm run mail:dev` in a second terminal. It downloads Mailpit into `data/mailpit/`, creates a local CA and certificate in `data/mailpit/certs/`, and starts an SMTP server on `127.0.0.1:1025` that requires STARTTLS. The inbox is at <http://127.0.0.1:8025>. Set `SMTP_HOST=127.0.0.1`, `SMTP_PORT=1025`, `SMTP_SECURE=starttls`, any `SMTP_USER` / `SMTP_PASS`, `EMAIL_FROM` (for example `QCMS <no-reply@qcms.local>`), and `SMTP_TLS_ROOT_CERT=./data/mailpit/certs/ca.pem` so Sendust trusts the local CA. Without SMTP configured, emails are **skipped** and the secure link is logged to the server console (`[email] ... Link: ...`).

## Environment variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `TURSO_DATABASE_URL` | yes | `file:./data/qcms.db` locally, or `libsql://<db>-<org>.turso.io` for Turso Cloud. |
| `TURSO_AUTH_TOKEN` | on Turso Cloud | Database token for Turso Cloud. |
| `BETTER_AUTH_SECRET` | yes | Secret for signing sessions (min 16 chars). |
| `BETTER_AUTH_URL` | yes | Base URL Better Auth uses (e.g. `http://localhost:3000`). |
| `NEXT_PUBLIC_APP_URL` | yes | Public URL used in email links. Falls back to `BETTER_AUTH_URL`. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE` | for email | Sendust relay settings. `SMTP_SECURE` is `starttls` (usually 587) or `tls` (usually 465). Plaintext is not supported. |
| `SMTP_USER`, `SMTP_PASS` | for email | SMTP credentials. |
| `SMTP_TLS_ROOT_CERT` | optional | Path to a PEM CA certificate that Sendust trusts in addition to its bundled roots (for example the Mailpit CA at `./data/mailpit/certs/ca.pem`). |
| `EMAIL_FROM` | for email | Sender address, e.g. `QCMS <no-reply@company.com>`. |
| `SUPER_ADMIN_NAME`, `SUPER_ADMIN_EMAIL`, `SUPER_ADMIN_PASSWORD` | seed only | Bootstrap Super Admin for `npm run db:seed`. |

`SMTP_HOST` and `EMAIL_FROM` together decide whether email is "configured". Secrets never reach the browser; the Settings page only shows status and non-secret values.

## Scripts

| Script | Description |
| --- | --- |
| `npm run dev` | Start the development server. |
| `npm run mail:dev` | Start the local Mailpit SMTP inbox (macOS; STARTTLS on `127.0.0.1:1025`, inbox on <http://127.0.0.1:8025>). |
| `npm run build` | Production build. |
| `npm run start` | Serve the production build. |
| `npm run typecheck` | `tsc --noEmit` with strict flags (`strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, no `any`). |
| `npm run lint` | ESLint (flat config). |
| `npm test` | Vitest test suite (isolated temp libSQL database per test file, fake mailer). |
| `npm run test:watch` | Vitest in watch mode. |
| `npm run db:generate` | Generate a Drizzle migration after a schema change. |
| `npm run db:migrate` | Apply pending migrations to the configured database. |
| `npm run db:seed` | Create the first Super Admin. If the Super Admin email already exists and `SUPER_ADMIN_PASSWORD` is set (10+ chars), reset its password and sign out its sessions. |

## Roles and permissions

Authorization is enforced **on the server** for every page, API route, and service call (`src/lib/permissions/index.ts`), not only by hiding UI.

| Capability | SUPER_ADMIN | ADMIN | EMPLOYEE |
| --- | :---: | :---: | :---: |
| Dashboard | yes | yes (admin KPIs, charts, filters) | yes (own records only) |
| View QC records | all | all | own records only (`createdBy` or `qcBy`) |
| Create QC records | yes | yes | yes (`qcBy` forced to self) |
| Choose another employee as QC | yes | yes | no |
| Edit draft / reopened records | yes | yes | own records only |
| Edit submitted records | no (reopen first) | no (reopen first) | no |
| Reopen submitted records | yes (reason required) | yes (reason required) | no |
| Submit records | yes | yes | own records only |
| Reports & exports | all types | all types | scoped `records` export only |
| View record history (audit log) | yes | yes | no |
| Manage users, roles, activation | yes | no | no |
| System settings | yes | no | no |

Additional rules:

- **Inactive accounts** cannot sign in. New sessions are blocked in a Better Auth `databaseHooks.session.create.before` hook; deactivating a user also deletes their sessions immediately, and `getSessionActor` rejects inactive users.
- **Only Super Admin creates users.** You cannot change your own role or deactivate your own account, so the last administrator cannot lock themselves out.
- **Employees cannot assign others.** A service rejects `qcBy !== self`; records the employee may not see return `404` (not `403`) to avoid probing.
- **Privilege escalation**: public sign-up is disabled (`emailAndPassword.disableSignUp`); invitations accept only `ADMIN` or `EMPLOYEE`. Creating another Super Admin means changing an existing account's role.
- **Recorded audit events**: `user.created`, `user.updated`, `user.role_changed`, `user.activated`, `user.deactivated`, `user.credentials_reset_requested`, `qc.created`, `qc.updated`, `qc.submitted`, `qc.reopened`, `inspection_parameters.updated` (entity type `settings`). Audit rows are append-only (the app only inserts).

## QC workflow and business rules

### Identity fields

- `createdBy` — the signed-in user who created the record (for Admins, that is the Admin).
- `qcBy` — the active **EMPLOYEE** responsible for the inspection. Admins select it from active employees; employees always get themselves.

The two fields are independent and never interchangeable. Only active employees with role `EMPLOYEE` can be assigned as QC.

### Sections A–D

1. **A — Receiving information**: receiving date (`YYYY-MM-DD`), supplier / production, product, category, color, size, total received, received by, QC by, created by (derived). Admins manage the category, color, and per-category size lists on the **Product Options** page; employees pick from those dropdowns, and the Size dropdown shows only the sizes of the selected category. The options page has search, CSV import/export, bulk add sizes, copy sizes from another category, and a record count beside each option that is used. Dropdowns list the most-used values first, and a new record starts with the user's last used category, color, and size. The record CSV template uses the current category, color, and size values.
2. **B — Quantity summary**: PASS, REWORK, REJECT. At submission the equation **`PASS + REWORK + REJECT = Total Received`** must hold, with non-negative whole numbers and `Total Received >= 1`.
3. **C — Inspection parameters** (10): Material / Leather, Color, Size / Dimension, Shape / Structure, Stitching / Thread, Hardware / Function, Suede Transfer / Powder, Scratch / Surface, Hair-on / Fur, Mold / Moisture. Each is `OK` or `ISSUE`; every `ISSUE` needs a note at submission. A Super Admin can change the labels and the display order in Settings; the ten keys stay fixed so saved checks keep their meaning.
4. **D — Final decision**: `PASS`, `PARTIAL_PASS`, `HOLD`, `REJECT` plus optional notes.

| Decision | Rule |
| --- | --- |
| `PASS` | `PASS = Total Received`, `REWORK = 0`, `REJECT = 0` |
| `PARTIAL_PASS` | `PASS > 0` and `REWORK + REJECT > 0` |
| `HOLD` | `PASS = 0`, `REJECT = 0`, `REWORK = Total Received`; a hold reason is required in Notes |
| `REJECT` | `PASS = 0` and `REJECT > 0` |

The same rules live in `src/features/qc/rules.ts` and are used by both the form (live hints) and the server (authoritative validation at submit).

### Statuses and transitions

```
DRAFT ──submit──▶ SUBMITTED ──reopen (admin, reason)──▶ REOPENED ──submit──▶ SUBMITTED
```

- `DRAFT` allows incomplete data so employees can save work in progress; all strict checks run at **submit**.
- `SUBMITTED` records are **read-only** for everyone, including administrators, until an administrator reopens them.
- Every transition is recorded in `audit_logs` with actor, old state, new state, and (for reopen) the reason. Updates store old/new snapshots.
- Submitting or reopening sends notifications (email) to the creator and QC employee, excluding the actor and inactive / unverified accounts.

### Receiving numbers

- Format: `RCV-YYYYMMDD-NNNN` (business receiving date, 4-digit daily sequence), generated inside the create transaction from an atomic upsert on `receiving_sequences`. Example: `RCV-20260210-0001`.

## Features

- **Auth**: email/password sign-in, DB sessions (8 h, refreshed hourly), email verification, forgot / reset password (24 h single-use tokens, `mustSetPassword` cleared after the user sets a password), invitation-based onboarding. Better Auth rate limits auth endpoints.
- **Dashboard** (`/dashboard`): admin view with KPI cards (records, total received, PASS, REWORK, REJECT, completion rate), daily activity, monthly trends, quality distribution and per-employee activity charts, plus recent records. Filters: receiving date range, QC employee, supplier, product, category, status, final decision — shared with the list/report queries (`recordFilterConditions`) so totals always match. Employees get a personal dashboard limited to their own records.
- **Receiving / QC records** (`/receiving`): server-side paginated, sorted and filtered table (TanStack Table v9); search by receiving number; create/edit form with live quantity equation and decision hints; detail page with sections A–D, submit dialog listing validation issues, reopen dialog with reason, and admin-only audit history; printable sheet at `/receiving/[id]/print`.
- **Reports** (`/reports`): `records`, `employees`, `suppliers`, `daily` report types with the same filters and totals; summary tiles; issue-notes section; generic table; **Excel** (`.xlsx` via ExcelJS), **PDF** (jsPDF + AutoTable), and printable report at `/reports/print`. The records report is capped at 5000 rows and flags truncation. Exports are served by `/api/reports/export?format=xlsx|pdf` under the caller's permissions (employees only get the scoped records report).
- **Users** (`/users`, Super Admin): server-side table, invite dialog, edit name / role / active, resend invitation / send reset email. Invitations create the account plus a `reset-password:<token>` verification row and email a password-set link; no password is ever shown or stored in plain text.
- **Settings** (`/settings`, Super Admin): read-only system status (app URL, database kind, session and link lifetimes, SMTP status without secrets), an editor for the inspection parameter **labels and display order** (validated, audit-logged, saved through `PUT /api/settings/inspection-parameters`), and the role permission matrix derived from the permission functions. Saved labels and order apply to the QC form, the record view, the print sheet, and issue notes in reports.
- **Email** (`src/lib/email`): Sendust transport with mandatory TLS, connection pooling, timeouts and bounded retries. Templates: invitation, email verification, password reset, QC submitted, QC reopened. Delivery failures never roll back committed business operations. Without SMTP env the mailer returns `skipped` (and logs dev links outside production).
- **UI/UX**: enterprise editorial layout (paper/ink palette, serif display headings, hard borders and offset shadows, accent teal, semantic PASS/REWORK/REJECT colors), collapsible sidebar with mobile sheet, top bar with breadcrumbs and user menu, dialogs/drawers, toasts, reduced-motion support via `MotionConfig reducedMotion="user"` and CSS media query, responsive from mobile to desktop, print styles.

## Architecture

```
src/
  app/
    (auth)/            login, forgot-password, reset-password, verify-email
    (dashboard)/       dashboard, receiving (+ new, [id], [id]/edit), reports, users, settings
    (print)/           printable record sheet, printable report
    api/               auth/[...all], users, employees, receiving, dashboard, reports, reports/export, settings/inspection-parameters
  components/
    ui/                hand-written shadcn-style primitives (Radix + CVA)
    shared/            providers, badges, page header, pagination, empty state, print button
    layout/            app shell (sidebar, top bar, breadcrumbs, user menu)
  features/
    auth/ qc/ users/ dashboard/ reports/ audit/ settings/
      server/          services (transactional business logic, DTOs, filters, stats, exports)
      components/      client views
      rules.ts/constants.ts
  lib/
    auth/              Better Auth server config, client, session helpers
    db/                schema, client, migrator, migrations
    email/             templates, Sendust mailer, send helpers
    permissions/       pure authorization functions
    api/               route helpers (JSON envelope, error mapping, client fetch)
    security/          rate limiter
    env.ts, errors.ts, format.ts, validation schemas in src/schemas
  types/domain.ts      roles, statuses, decisions, parameter keys, Actor
scripts/               migrate.ts, seed-super-admin.ts
tests/                 Vitest suites + fixtures
```

**Request flow**: pages and API routes call `requirePageActor` / `requireApiActor` (Better Auth session → `Actor`), then a feature service (`createQcService({ db })`, `createUserService({ db })`, …) validates input with Zod, checks permissions, and runs transactional writes with audit entries. Service errors are `AppError` (`status`, `code`, optional `details`) and are mapped to consistent JSON responses by `handleApi` / `toErrorResponse`. All API routes use the Node.js runtime.

**Data integrity**: foreign keys with `restrict` on record → user references, `cascade` on child rows; check constraints for status, decision, parameter keys, result values, non-negative quantities; unique receiving numbers; one quantity summary per record and one check per parameter; unique account per provider.

**Rate limiting**: `enforceRateLimit(key, limit, windowMs)` guards user invite / reset, QC create / update / submit / reopen, and report exports. Better Auth applies its own limits to auth endpoints (`/sign-in/email` 8/min, `/request-password-reset` 5/5 min, etc.). The app limiter keeps a fixed-window counter in memory in the current server process. Every request handled by that process shares the counter, and no other process sees it. On a multi-instance deploy (for example, several Vercel functions), each instance has its own counters, so a caller can exceed the stated limit by up to one full window per instance, and a retry can hit an instance with a fresh counter. Move this limiter to a shared store (for example Upstash Redis) when the app runs on more than one instance and the limit must be exact.

**Request body limit**: JSON API routes read the body through `readJsonObject`, which rejects bodies over 256 KB with HTTP 413 `PAYLOAD_TOO_LARGE` before parsing. A declared `Content-Length` over the limit is rejected at once; streamed bodies without that header are cut off as soon as the limit is crossed.

## Testing

```bash
npm test
```

- Each test file gets an isolated temporary libSQL database in the OS temp dir, migrated with the real migrations; the mailer is replaced with a recording fake via `setMailerForTests`.
- Coverage highlights:
  - `tests/permissions.test.ts` — role matrix, ownership, submitted lock, reopen, self-escalation / self-deactivation guards, inactive accounts.
  - `tests/rules.test.ts` — quantity equation, decision rules, `validateForSubmit` (missing checks, ISSUE notes, HOLD reason, totals).
  - `tests/qc-service.test.ts` — employee vs admin creation and QC assignment, sequential receiving numbers, visibility & 404 probing, draft → submit validation, read-only submitted state, audited reopen, notifications, audit trail.
  - `tests/user-service.test.ts` — invites (placeholder password, verification token, email link), duplicates, role changes, deactivation + session revocation, credential resets, filtering, active-employee directory.
  - `tests/dashboard-reports.test.ts` — admin/employee dashboards, every filter, dashboard = report totals, report types, export permissions and scoping, Excel/PDF signatures.
  - `tests/auth.test.ts` — real Better Auth handler: sign-in, wrong password, sign-up disabled, unverified and inactive blocking, session revocation on deactivation, password reset end-to-end.
  - `tests/parameter-service.test.ts` — default inspection parameters, Super Admin rename and reorder, audit entry, no-op saves, validation (duplicate labels, label length, missing/duplicate/unknown keys), database constraints, role checks, and custom labels in report issue notes.
  - `tests/rate-limit.test.ts` — limiter behavior.

## Deployment (Vercel + Turso Cloud)

1. Create a Turso database and token; set `TURSO_DATABASE_URL` (`libsql://…`) and `TURSO_AUTH_TOKEN` in Vercel.
2. Set `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL` and `NEXT_PUBLIC_APP_URL` to the production URL.
3. Configure the Sendust SMTP relay variables (`SMTP_*`, `EMAIL_FROM`). TLS is mandatory.
4. Run `npm run db:migrate` against the production database (for example from CI or locally with production env vars), then `npm run db:seed` once with the initial `SUPER_ADMIN_*` values.
5. Ensure the project uses Node **>= 22.23.5** (set it in the Vercel project settings).

No other infrastructure is needed: no Supabase/Firebase/Appwrite, no object storage.

## Notes and limits

- **Inspection parameters**: the ten keys are fixed because `qc_checks` rows and their `CHECK` constraint use them. Adding or removing a parameter is a code change plus a migration. Labels and display order are stored in the `inspection_parameters` table (defaults and hints live in `src/features/qc/constants.ts`) and edited by a Super Admin on `/settings`. Each saved change writes an `inspection_parameters.updated` audit entry with the old and new lists.
- **Email without SMTP** is skipped rather than failing the operation; in development the secure link is logged to the server console. `@sendust/ts` sends over TLS only. For local testing, `npm run mail:dev` starts Mailpit with a local CA (`data/mailpit/certs/ca.pem`); set `SMTP_TLS_ROOT_CERT` to that file. Mailpit captures mail locally and does not deliver to external inboxes.
- **Rate limits** live in memory on each server instance. With several instances, each one counts separately, so spend limits add up across instances. See the Rate limiting section above.
- Session timestamps are rendered in UTC (`src/lib/format.ts`) to keep server and client markup consistent.
