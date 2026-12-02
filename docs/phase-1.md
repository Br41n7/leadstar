# Phase 1 — Foundation and tenancy

Phase 1 establishes the production-oriented base for Leadstar: authentication, organizations, role-based access, database isolation, the public site, the dashboard shell, provider abstractions, the queue worker, and tests.

## Delivered scope

### Authentication and onboarding

- Email/password registration with full name, organization name, and optional website.
- Supabase email confirmation and password reset flows.
- Session refresh and protected-route handling in `proxy.ts` (Next.js 16 proxy convention).
- Automatic creation of:
  - a `profiles` row;
  - an `organizations` row;
  - an `owner` membership;
  - a zero-balance wallet.
- Organization onboarding fallback for existing users without a workspace.
- Organization switching stored in an HTTP-only cookie.

### Organizations and permissions

| Role | Typical capabilities |
| --- | --- |
| `owner` | Full organization control, billing, members, deletion |
| `admin` | Manage members, invitations, integrations, campaigns |
| `manager` | Manage business profiles, ICPs, leads, campaigns |
| `member` | Read leads, campaigns, inbox, analytics; reply to conversations |

The server-side permission matrix is in `lib/rbac.ts`. Database policies enforce the same boundaries for direct API access.

### Database

The schema was split into four ordered migrations in Phase 1:

1. `0001_core.sql` — profiles, organizations, memberships, invitations, platform admins, settings, notifications, audit logs, helper functions, RLS, sign-up trigger.
2. `0002_business_icp_leads.sql` — business profiles, research, ICPs, segments, companies, contacts, leads, lists, enrichment, verification.
3. `0003_outreach.sql` — templates, campaigns, sequences, campaign leads/emails, delivery events, conversations, notes, status history.
4. `0004_meetings_billing.sql` — calendar connections, meetings, wallets, credit/payment ledgers, subscriptions, integrations, provider usage, jobs, suppression, unsubscribe records.

Phase 2 adds `0005_phase2.sql` for tracked-job inserts; see [phase-2.md](phase-2.md).

`supabase/schema.sql` is generated from these files for clean-project setup.

Key database properties:

- Every tenant table carries `org_id`.
- RLS is enabled on every application table.
- Helper functions: `current_org_ids()`, `has_org_role()`, `can_access_org()`, `shares_org_with()`, `is_platform_admin()`.
- `create_organization()` creates the organization and owner membership atomically.
- `accept_organization_invitation()` requires an authenticated user whose email matches the invitation.
- New organizations receive a wallet through a trigger; existing organizations are backfilled.
- `credit_transactions`, `payment_transactions`, `unsubscribe_records`, and `audit_logs` are append-only.
- Companies and leads carry `is_demo` and `demo_source` fields.

### Public site

Marketing pages: home, features, how it works, pricing, FAQ, about, contact, privacy, and terms. The contact form persists submissions to `audit_logs` through a server-only admin client.

### Dashboard

Read-only Phase 1 dashboard pages:

- overview counts and provider spend from stored records;
- projects / business profiles;
- campaigns;
- leads with demo labels;
- lead lists;
- conversations;
- meetings;
- analytics;
- integrations;
- billing and credit ledger;
- organization settings with team list and invitations;
- notifications.

No dashboard metric is hardcoded and no real prospect data is included.

### Providers and queues

Provider interfaces cover AI, prospect data, enrichment, email verification, email delivery, calendar, and payments. Demo adapters are deterministic. Live adapters are only selected when explicitly configured.

The queue layer supports:

- BullMQ when Redis is configured in production mode;
- an in-memory dev queue otherwise;
- idempotency keys, retries, progress, and a `ping` worker handler;
- explicit `NotImplementedError` handlers for later pipeline stages so jobs fail loudly instead of being dropped.

## API routes

| Route | Purpose |
| --- | --- |
| `GET /api/health` | Configuration health check |
| `POST /api/contact` | Marketing contact submission |
| `GET/POST /api/organizations` | List or create organizations |
| `POST /api/organizations/[orgId]/switch` | Set active organization |
| `GET/POST /api/organizations/[orgId]/invitations` | List or create invitations |
| `GET/PATCH/DELETE /api/organizations/[orgId]/members` | Manage member roles and removal |
| `GET/PATCH /api/profile` | Read or update the current profile |
| `GET /api/jobs/[id]` | Read an org-scoped background job |

## Verification

Automated:

```powershell
npm run typecheck
npm test
npm run build
```

The test suite covers environment helpers, RBAC, validation, HTTP error mapping, demo/live provider behavior, queue retries and progress, and schema contracts (required tables, `org_id`, RLS, dedupe indexes, append-only ledgers, synthetic seed labeling).

Manual smoke test after configuring Supabase:

1. Register a new account.
2. Confirm the email and sign in.
3. Confirm the workspace, owner membership, and wallet were created.
4. Open each dashboard page and confirm it reads from the database.
5. Invite a second account as `manager`.
6. Accept the invitation while signed in as the invited account.
7. Confirm the second account sees the shared workspace and cannot change roles.
8. Confirm an `admin` cannot change or remove an `owner`.
9. Send a contact-form message and confirm it lands in `audit_logs`.
10. Run the worker and enqueue a `ping` job in a non-production environment.

## Known limitations

- No Supabase project or production credentials are committed to this repository.
- Live providers are disabled until their environment keys are configured.
- The dashboard is intentionally read-only in Phase 1; creation flows arrive with their respective phases.
- The in-memory queue is process-local and not durable.
- Paystack checkout, campaign sending, reply automation, and calendar OAuth callbacks are placeholders for later phases.
- Demo seed data is synthetic and must remain labeled as such.
- Build-time rendering does not exercise authenticated database flows; runtime smoke tests require a configured Supabase project.

## Phase 2 entry criteria

- Supabase project configured and migrations applied.
- Auth redirect URLs and SMTP verified.
- At least one owner account and workspace created.
- A Redis instance available for worker testing.
- Provider keys (or explicit demo mode) selected for AI and prospect data.
