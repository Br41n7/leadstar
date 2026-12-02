# Phase 2 — Business onboarding, research, ICPs, lead discovery, enrichment, verification

Phase 2 turns a workspace into a working prospect-research pipeline: a business profile anchors every AI prompt, website research is stored with provenance, ICP criteria are structured and reviewable, and lead discovery/enrichment/verification run through durable tracked jobs.

All demo output is deterministic and clearly labeled. No real people, emails, phone numbers, or business statistics are generated.

## Delivered scope

### Business profiles

- Create a project from the dashboard with name, website, description, business model, target regions, products/services, and value propositions.
- Projects are org-scoped and visible to every member of the workspace.
- Owners, admins, and managers can create and manage projects; owners and admins can delete them. Members have read access through their workspace.
- Project detail shows the stored context, research history, and linked ICP drafts.
- Deleting a profile cascades to its research and detaches linked ICPs (database behavior).

### Website research

- `website_research` is a tracked background job.
- The worker creates a `business_research` row (`analyzing`), fetches or derives research, then stores the summary, title, extracted metadata, and final status.
- Live mode fetches HTML with a 10-second timeout and a 500 KB cap, extracts visible text, and asks the configured AI provider for a strict JSON summary.
- The fetch layer rejects loopback, private, link-local, and reserved hosts before requesting them (`lib/phase2/network.ts`). DNS rebinding still requires network-level egress controls.
- Demo mode never fetches the website. It creates a synthetic summary from user-provided profile fields and marks `extracted.mode = "demo-synthetic"`.

### ICP builder

- Create an ICP manually with structured JSON criteria, or generate a draft from a project.
- Generation merges the business profile with completed research excerpts.
- Every generated ICP records its provider/demo source, and demo generation is labeled `is_demo = true` with `demo_source = "demo-synthetic"`.
- Generated customer segments are stored in `customer_segments`.
- Criteria keys understood by discovery include `keywords`, `firmographics.industries`, `firmographics.regions`/`countries`, `job_titles`, `seniority`, and employee ranges.

### Lead discovery

- `lead_discovery` is a tracked background job.
- Filters combine explicit form values, ICP criteria, and the project's target regions.
- The configured prospect-data provider is called through the adapter interface. With no live keys, the deterministic demo provider returns fictional `.example` companies and contacts.
- Companies, contacts, and leads are upserted with dedupe keys and org scoping. Leads keep source URLs, fit score, and a `research_summary` explaining the score basis.
- Optional lead-list names create or reuse a `lead_lists` row and add `lead_list_items`.
- Fit score is a transparent heuristic (industry, location, headcount, title/seniority, email presence), not a provider claim.

### Enrichment and verification

- `contact_enrichment` jobs find an email for a lead through the enrichment adapter.
- `email_verification` jobs verify the stored business email through the verification adapter.
- Results are appended to `enrichment_jobs` / `email_verifications`, and the lead/contact verification status is updated.
- Live enrichment fails if a provider returns a reserved `.example`/`.test`/`.invalid` address.
- Demo enrichment never invents a real mailbox; demo verification keeps `.example` addresses as `unknown`.

### Job tracking and progress

- API routes create the durable `background_jobs` row first, then enqueue with the row id as the queue idempotency key.
- Workers update status, progress, attempts, result, and error through a shared helper (`worker/job-status.ts`).
- Implemented job types: `website_research`, `icp_generation`, `lead_discovery`, `contact_enrichment`, `email_verification` (plus Phase 1 `ping`).
- Every other known job type still fails loudly with `NotImplementedError`.
- The dashboard polls `/api/jobs/[id]` and refreshes the page when jobs finish.

## Database

Phase 2 adds one migration:

- `0005_phase2.sql` — allows authenticated owners/admins/managers to insert `background_jobs` for their own organization. Worker updates continue to use the service-role client.

Existing Phase 1 tables carry the Phase 2 data: `business_profiles`, `business_research`, `icp_profiles`, `customer_segments`, `companies`, `contacts`, `leads`, `lead_lists`, `lead_list_items`, `enrichment_jobs`, `email_verifications`, `provider_usage`, and `background_jobs`.

`supabase/schema.sql` is regenerated from all five migrations.

## API surface

| Method | Route | Permission | Purpose |
| --- | --- | --- | --- |
| `GET` | `/api/business-profiles` | `org:read` | List org projects |
| `POST` | `/api/business-profiles` | `profile:create` | Create a project |
| `DELETE` | `/api/business-profiles?id=` | `profile:delete` | Delete a project |
| `POST` | `/api/business-profiles/[id]/research` | `profile:update` | Queue website research |
| `GET` | `/api/icps` | `org:read` | List ICPs |
| `POST` | `/api/icps` | `icp:manage` | Create an ICP manually |
| `POST` | `/api/icps/generate` | `icp:manage` | Queue ICP generation |
| `POST` | `/api/leads/discover` | `leads:manage` | Queue lead discovery |
| `POST` | `/api/leads/enrich` | `leads:manage` | Queue enrichment for up to 50 leads |
| `POST` | `/api/leads/verify` | `leads:manage` | Queue verification for up to 50 leads |
| `GET` | `/api/jobs/[id]` | org member | Poll a tracked job |

Every route validates UUIDs/filters with Zod, scopes reads to the active organization, and checks RBAC before writing.

## Dashboard flows

- **Projects:** create a profile and open its detail page for research and ICP actions.
- **ICP Builder:** generate from a project or compose structured criteria manually; see saved criteria summaries.
- **Discover:** choose a project/ICP or enter filters, name a lead list, and watch job progress.
- **Leads:** select leads and queue enrichment or verification; demo records are labeled.
- **Lead Lists:** see lists created by discovery with lead counts.
- **Jobs:** inspect recent tracked jobs, progress, and errors.
- **Overview:** counts projects, ICPs, running jobs, and existing pipeline metrics from stored data only.

## Demo vs live behavior

| Area | Demo default | Live behavior |
| --- | --- | --- |
| Website research | Synthetic summary from profile fields, no fetch | Public HTML fetch + AI summary |
| ICP generation | Deterministic draft criteria and segments | AI JSON draft validated by the worker |
| Prospect data | Four fictional `.example` companies/contacts | Adapter interface; live adapters are not enabled until keys and an adapter are supplied |
| Enrichment | Returns only an existing synthetic `.example` email | Provider lookup; reserved demo addresses are rejected |
| Verification | `.example` stays `unknown`, malformed stays `invalid` | Provider status persisted with provenance |

Demo companies use the fictional locations Neverland and Nowhere. When a project's target regions are real, demo discovery may return no companies; use a keyword/industry filter or leave the project/ICP unselected to see synthetic records.

The in-memory queue is process-local. When `REDIS_URL` is configured (and `LEADSTAR_DEMO_MODE` is not `true`), the app and worker use Redis/BullMQ. Without Redis, the API registers Phase 2 handlers and pumps the in-memory queue in-process so `npm run dev` works without a separate worker. Production must use Redis/BullMQ and the standalone worker.

## Security and data-integrity guardrails

- All reads and writes are scoped to the active organization; RLS independently enforces membership.
- RBAC is checked server-side; the UI only hides actions as a convenience.
- Job creation is durable and idempotent; double clicks reuse the existing job.
- Audit entries are best-effort and never roll back a user action.
- Provider usage is recorded per job with units, cost, success, and metadata.
- Live research URLs are restricted to public HTTP(S) hosts.
- No campaign sending, outreach automation, or billing changes are introduced in Phase 2.

## Verification

```powershell
npm test
npm run typecheck
npm run build
npx tsx -e "import('./worker/index.ts').then(() => console.log('worker import ok'))"
```

Expected: all Vitest suites pass, including Phase 2 helper/validation tests and the five-migration schema contract; TypeScript and the production build are clean.

Runtime Supabase smoke testing requires project credentials. This workspace currently has no configured Supabase project, so authenticated end-to-end flows could not be exercised here.

## Known limitations

- No Supabase project environment was available for live auth/database smoke tests.
- Live prospect-data, enrichment, and verification adapters require provider keys and a concrete adapter implementation; absent keys, the app intentionally falls back to demo adapters.
- `competitor_discovery` and later outreach jobs remain explicit `NotImplementedError` handlers.
- DNS rebinding protection depends on the deployment's egress policy; the application blocks literal private and reserved targets only.
- Lead lists have a summary view, not a dedicated list-detail editor.
