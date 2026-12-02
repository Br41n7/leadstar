# Leadstar

AI-powered B2B lead generation and sales automation platform.

Leadstar helps businesses research their market, build ideal customer profiles, discover and verify qualified prospects, generate personalized outreach, run approved email campaigns, manage replies, book meetings, and measure results — with organization-level isolation and a durable background worker.

> **Status: Phase 4 complete.** This repository is standalone and separate from the TrendingEvent project. Campaign delivery and replies are approval-gated and demo-only until a live email adapter is implemented. Demo calendar bookings stay `proposed` because the demo provider never confirms them. Invoicing and advanced analytics belong to Phase 5.

## What is included in Phase 1

- Next.js 16 App Router application with React 19, TypeScript, Tailwind CSS 4, and shadcn-style UI primitives.
- Supabase Auth: email/password sign-up, email confirmation, sign-in, password reset, and session refresh through Next.js `proxy.ts`.
- Multi-tenant organizations created automatically on sign-up, with an atomic owner membership and wallet.
- Role-based access control: `owner`, `admin`, `manager`, `member`.
- Invitations with expiring, SHA-256-hashed tokens and invitee email matching.
- Postgres schema with row-level security, org-scoped indexes, append-only financial/audit ledgers, and synthetic demo-data labeling.
- Marketing site: home, features, how it works, pricing, FAQ, about, contact, privacy, and terms.
- Authenticated dashboard shell with overview, projects, campaigns, leads, lead lists, inbox, meetings, analytics, integrations, billing, settings, and notifications.
- Provider interfaces with deterministic demo adapters plus optional OpenAI, Gemini, SES, Google Calendar, and Paystack adapters.
- Background queue abstraction with BullMQ/Redis in production and an in-memory dev queue; explicit `ping` worker handler and fail-loud placeholders for later jobs.
- Vitest coverage for environment helpers, RBAC, validation, HTTP helpers, providers, queue behavior, and database schema contracts.

## What is included in Phase 2

- Business profiles ("projects") with website, description, business model, products/services, target regions, and value propositions.
- Website research through a tracked `website_research` job, with public-Host SSRF guards, HTML extraction, strict AI JSON summarization, provenance, and labeled demo output.
- ICP builder: manual structured criteria or AI-generated drafts from a project and its completed research, with stored customer segments.
- Lead discovery through a tracked `lead_discovery` job: filter merging from forms, ICP criteria, and project regions; deterministic demo providers; company/contact/lead dedupe; heuristic fit scoring; optional lead lists.
- Contact enrichment and email verification through tracked jobs, persisted with provenance, provider usage, and status updates on leads/contacts.
- Durable job orchestration: create `background_jobs` first, enqueue with the DB job id, and update progress/result/error from the worker.
- Dashboard flows for projects, project research, ICPs, discovery, lead bulk actions, lead lists, and a job monitor.

See [docs/phase-2.md](docs/phase-2.md) for the detailed Phase 2 scope, API surface, demo/live behavior, and limitations.

## What is included in Phase 3

- AI email studio: draft-only generation and rewrite through the tracked `email_generation` job, with a lead snapshot, business-profile context, provider/model provenance, and explicit demo labeling.
- Draft review states (`draft`, `approved`, `rejected`, `archived`), reusable templates from drafts, and full edit history through rewrite lineage.
- Campaign lifecycle with an `approved` state, owner/admin approval records, reviewer notes, and guarded transitions.
- Sequence steps with template variables, deduplicated lead enrollment, and freeze rules once a campaign leaves draft/review.
- Tracked `campaign_scheduling` (builds delivery rows only) and `email_delivery` (explicitly authorized run) jobs.
- Delivery guardrails: approval, suppression, unsubscribe, verification, daily quota, sending window, and atomic per-message claiming.
- HMAC-signed unsubscribe links with a public, idempotent opt-out route and append-only unsubscribe records.
- Dashboard Email Studio, campaign detail/review/approval/sequence/enrollment, and Suppressions pages.

See [docs/phase-3.md](docs/phase-3.md) for the detailed Phase 3 scope, API surface, demo/live behavior, and limitations.

## What is included in Phase 4

- Inbound reply ingestion through a normalized, HMAC-SHA256-signed webhook plus a demo-only simulation route restricted to demo leads.
- Deterministic demo classification and optional AI classification across `interested`, `not_interested`, `meeting_requested`, `needs_more_information`, `follow_up_later`, `out_of_office`, `unsubscribe`, and `other`, with confidence, source, and timestamp.
- Conservative lead-status updates and mandatory suppression/opt-out processing when a reply asks to stop contact.
- Suggested reply drafts in `reply_drafts`, generated only for review. A draft must be edited or accepted, explicitly approved, and then sent with an explicit `confirm: true`; the generated draft is never sent automatically.
- Suppression, unsubscribe, and lead-status checks immediately before a reply is sent, with an atomic `approved → sending → sent` claim.
- Meeting availability lookup and booking with explicit confirmation. A meeting is only `confirmed` when the calendar provider confirms it; demo bookings remain `proposed`.
- Signed webhook and demo simulation tests, classification/drafting tests, meeting-rule tests, and schema contract tests.
- Rebuilt Inbox and Meetings dashboards with classification correction, draft review, booking, and cancellation.

See [docs/phase-4.md](docs/phase-4.md) for the detailed Phase 4 scope, API surface, demo/live behavior, and limitations.

## Stack

| Layer | Technology |
| --- | --- |
| App | Next.js 16 App Router, React 19, TypeScript |
| UI | Tailwind CSS 4, shadcn/ui-style primitives, Lucide, Recharts |
| Auth | Supabase Auth with `@supabase/ssr` |
| Database | Supabase Postgres with RLS |
| Queue | Redis + BullMQ (in-memory queue for local/demo mode) |
| AI | OpenAI and Gemini behind a provider interface; deterministic demo fallback |
| Email | SES adapter behind an interface; demo outbox by default |
| Calendar | Google Calendar adapter behind an interface |
| Billing | Paystack adapter and immutable credit ledger |
| Tests | Vitest |

## Quick start

### 1. Requirements

- Node.js **20.9+**
- A Supabase project
- Redis only if you want to run the production-style BullMQ worker locally

### 2. Install

```powershell
npm install
Copy-Item .env.example .env.local
```

Fill in at least:

```dotenv
NEXT_PUBLIC_APP_URL=http://localhost:3000
NEXT_PUBLIC_SITE_URL=http://localhost:3000
NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=<anon-key>
SUPABASE_SERVICE_ROLE_KEY=<service-role-key>
```

Never expose `SUPABASE_SERVICE_ROLE_KEY`, provider API keys, or `PAYSTACK_SECRET_KEY` to the browser. Only `NEXT_PUBLIC_*` values are public.

### 3. Apply the database schema

The canonical migrations live in `supabase/migrations/` and must be applied in filename order.

**Option A — Supabase CLI (recommended)**

```powershell
npx supabase init
npx supabase link --project-ref <project-ref>
npx supabase db push
```

**Option B — SQL editor on a brand-new project**

Run `supabase/schema.sql` once. It is the concatenation of all numbered migrations and is intended only for a clean database. For an existing database, apply the numbered migration files in order instead.

### 4. Configure Supabase Auth

In the Supabase dashboard:

1. Set **Site URL** to `NEXT_PUBLIC_APP_URL`.
2. Add redirect URLs:
   - `http://localhost:3000/auth/confirm`
   - `http://localhost:3000/reset-password`
   - Your production equivalents.
3. Configure SMTP before using real accounts. Supabase's built-in email service is rate-limited and is not a production email provider.
4. Keep email confirmation enabled for production.

The sign-up trigger creates a profile, organization, owner membership, and wallet automatically. Registration also stores the organization name from the form.

### 5. Optional synthetic demo data

Create an account first, then run `scripts/seed-demo.sql` in the Supabase SQL editor. Every seeded company, contact, and lead is fictional:

- domains use the reserved `.example` TLD;
- names are explicit demo placeholders;
- `is_demo = true` and `demo_source = 'synthetic-seed'` are set.

Never present seeded records as real prospects.

### 6. Run

```powershell
npm run dev
```

Open `http://localhost:3000`. Public marketing pages work without Supabase credentials; authenticated routes require them.

### 7. Background worker

For a Redis-backed local worker, set `REDIS_URL`; BullMQ is selected whenever Redis is configured and `LEADSTAR_DEMO_MODE` is not `true`:

```powershell
$env:REDIS_URL="redis://localhost:6379"
npm run worker
```

Without `REDIS_URL`, local development uses the in-memory queue, which is process-local and not durable. In that mode Phase 2 and Phase 3 handlers are registered in the web process and the queue is pumped after enqueueing, so `npm run dev` can complete jobs without a separate worker. Do not use the in-memory queue in production.

For production, run the standalone worker with Redis. Implemented job types are `website_research`, `icp_generation`, `lead_discovery`, `contact_enrichment`, `email_verification`, `email_generation`, `campaign_scheduling`, `email_delivery`, `reply_classification`, and `reply_processing` (plus `ping`); later-stage job types fail loudly with `NotImplementedError`.

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the Next.js development server |
| `npm run build` | Create a production build |
| `npm run start` | Start the production build |
| `npm run typecheck` | Run TypeScript without emitting files |
| `npm test` | Run the Vitest suite once |
| `npm run test:watch` | Run Vitest in watch mode |
| `npm run worker` | Start the background job worker |

## Provider modes

Provider selection is server-side and explicit. With no provider keys, the app uses deterministic demo adapters. Demo mode is enabled by `LEADSTAR_DEMO_MODE=true` and by default outside production.

| Capability | Demo default | Live adapter |
| --- | --- | --- |
| AI | Deterministic synthetic output | OpenAI or Gemini |
| Prospect data | Fictional `.example` records | Keyed adapter interface |
| Enrichment | Deterministic demo result | Keyed adapter interface |
| Email verification | Deterministic status | Keyed adapter interface |
| Email delivery | Captured demo outbox | Amazon SES |
| Calendar | Demo booking | Google Calendar |
| Payments | Demo signature flow | Paystack |

No campaign or reply can send automatically. Campaign approval, reply approval, and every send are separate, permissioned, explicitly confirmed actions. The worker re-checks approval, suppression, opt-out, verification, quota, and the sending window before each campaign message, and the reply route re-checks approval, suppression, and opt-out before each reply. Demo delivery is captured in memory only; the live SES adapter remains a fail-loud placeholder.

Inbound replies reach the app through `POST /api/webhooks/email`, which requires `EMAIL_WEBHOOK_SECRET` and a valid `x-leadstar-signature` HMAC-SHA256 header over the raw body. The demo simulator at `POST /api/inbox/simulate` only works in demo provider mode and only for leads marked `is_demo`. Demo calendar availability is fictional and fixed in time; demo bookings are stored as `proposed` because the provider never confirms them.

## Security posture

- **Tenant isolation:** every tenant table has `org_id` and RLS policies based on active organization membership.
- **Role enforcement:** server routes use a shared RBAC matrix; database policies independently restrict sensitive writes.
- **Owner protection:** admins cannot change or remove owner memberships through the API or RLS.
- **Invitation safety:** only a SHA-256 digest is stored; invite acceptance requires the authenticated user's email to match.
- **Atomic organization creation:** a `SECURITY DEFINER` RPC creates the organization and owner membership together, so users cannot self-grant roles through separate inserts.
- **Append-only ledgers:** credit transactions, payment transactions, unsubscribe records, and audit logs reject updates and deletes at the database level.
- **No hardcoded business data:** dashboard metrics are computed from stored records. Only clearly labeled synthetic demo data is seeded.
- **Security headers:** nosniff, frame denial, referrer policy, permissions policy, and cross-origin opener policy are set in `next.config.ts`.

## Project structure

```text
app/                  App Router pages, auth callbacks, API routes
components/           Dashboard, auth, marketing, and UI primitives
lib/                  Auth, RBAC, env, HTTP, validation, providers, queue
supabase/migrations/  Ordered Postgres migrations
supabase/schema.sql   Combined schema for a clean project
scripts/              Synthetic demo seed and operational scripts
tests/                Vitest unit and contract tests
worker/               Background worker entrypoint
proxy.ts              Next.js 16 session refresh and route protection
```

## Deployment

### Web app

Deploy the repository to Vercel. Set all server-side secrets in Vercel and configure `NEXT_PUBLIC_APP_URL` to the production origin. Run the database migrations before the first production deployment.

### Worker

Run `npm run worker` as a separate long-lived process on Railway, Render, Fly.io, or a container platform. It needs:

- `REDIS_URL`
- `NEXT_PUBLIC_SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`
- `LEADSTAR_DEMO_MODE=false`
- provider credentials when live adapters are enabled

Do not deploy the in-memory queue as a production worker.

## Roadmap

- **Phase 1 — foundation and tenancy:** complete.
- **Phase 2 — business onboarding, research, ICPs, lead discovery, enrichment, verification:** complete.
- **Phase 3 — AI email studio, campaign review/approval, sequences, delivery:** complete (demo delivery adapter; no live email sending yet).
- **Phase 4 — reply classification, human-approved responses, meeting booking:** complete (demo calendar/provider behavior; no live email reply delivery yet).
- **Phase 5 — credit wallet, Paystack billing, analytics, admin operations, hardening.**

See [docs/phase-1.md](docs/phase-1.md) for Phase 1 scope, [docs/phase-2.md](docs/phase-2.md) for Phase 2 scope, [docs/phase-3.md](docs/phase-3.md) for Phase 3 scope, and [docs/phase-4.md](docs/phase-4.md) for Phase 4 scope, verification, and known limitations.
