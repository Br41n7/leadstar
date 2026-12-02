# Phase 3 — AI email studio, campaign review, sequences, delivery

Phase 3 adds the first outbound-capable workflow, but keeps the human in control at every step. AI writes draft copy only. A campaign cannot send automatically: an owner or admin must approve it, scheduling only builds delivery rows, and every delivery run requires an explicit confirmation that the worker re-validates against approval, suppression, opt-out, verification, quota, and the sending window.

All demo output is deterministic and clearly labeled. Demo delivery is captured in memory and never transmitted to a real mailbox.

## Delivered scope

### AI email studio

- Generate draft-only outreach for a stored lead through the tracked `email_generation` job.
- Drafts record the lead snapshot, business-profile context, purpose, tone, provider, model, and demo provenance in `email_drafts`.
- Rewrite creates a new draft that points to its parent through `rewritten_from_id`, instead of overwriting history.
- Draft statuses are `draft`, `approved`, `rejected`, and `archived`. Approving copy never authorizes delivery.
- Owners, admins, and managers can edit, approve, reject, archive, delete, and save a draft as a reusable template.
- The prompt forbids inventing people, titles, company facts, emails, phone numbers, metrics, customers, events, prior relationships, or sources. Only stored context is supplied.

### Campaign lifecycle and approval

- Campaign statuses now include `approved`: `draft → review → approved → scheduled → active → completed`, with `paused`, `failed`, and `archived` transitions.
- Approval requires at least one enabled sequence step and at least one enrolled lead, and is restricted to owners and admins (`campaigns:approve`).
- Approval records the reviewer, timestamp, and optional review notes.
- Scheduling is a separate tracked `campaign_scheduling` job. It renders sequence variables from stored lead fields and creates `campaign_emails` rows with dedupe keys; it does not upload or send anything.
- Delivery is a separate tracked `email_delivery` job that an owner or admin must trigger with an explicit `confirm: true` body.
- Pausing and resuming are available while a campaign is scheduled or active.

### Sequences and enrollment

- Add, edit, enable/disable, and remove sequence steps while a campaign is draft or in review.
- Steps can use a saved template or inline subject/body, with `{{first_name}}`, `{{company}}`, `{{job_title}}`, and similar stored fields.
- Enroll or remove leads while a campaign is draft or in review. Enrollment is deduplicated per campaign/lead pair.
- Sequence steps and enrollment freeze once a campaign leaves draft/review; use a new campaign for different targeting.

### Suppression-aware delivery

- Suppression matching checks exact normalized email and domain rows from `suppression_lists`, plus append-only `unsubscribe_records`.
- The worker re-checks suppression immediately before each individual send, not only when the job starts.
- Unsubscribed or suppressed leads are marked `suppressed`; other ineligible rows are marked `cancelled` with a reason.
- The worker claims each row atomically (`status = sending`) so two workers cannot send the same message.
- Delivery stamps `sent_at`, provider, provider message id, demo flag, attempt count, and writes an `email_events` row.
- Daily send limits are counted in the campaign timezone, and jobs outside the configured sending window send nothing.
- A campaign becomes `completed` when no queued/scheduled emails remain.

### Tracking and usage

- Each send, AI generation, and scheduling run writes `provider_usage` and best-effort `audit_logs` entries.
- Implemented Phase 3 job types: `email_generation`, `campaign_scheduling`, `email_delivery`.

### Unsubscribe links

- Delivery appends a signed unsubscribe footer to every message.
- Links are HMAC-SHA256 signed and embed only the organization id and normalized email.
- `GET /api/unsubscribe?token=…` verifies the signature, then uses the service-role client to write an `unsubscribe_records` row and a `suppression_lists` row, mark matching leads `unsubscribed`, and cancel queued emails.
- The operation is idempotent; the append-only unsubscribe record means removing a suppression row does not re-enable the contact.

## Database

Phase 3 adds one migration:

- `0006_phase3.sql` — creates `email_drafts`, adds campaign approval/verification fields, adds delivery bookkeeping and new campaign/campaign-email statuses, adds the due-email index, and tightens suppression write policies to owners/admins/managers.

`supabase/schema.sql` is regenerated from all six migrations.

## API surface

| Method | Route | Permission | Purpose |
| --- | --- | --- | --- |
| `POST` | `/api/campaigns` | `campaigns:manage` | Create a draft campaign |
| `PATCH` | `/api/campaigns/[id]` | `campaigns:manage` | Update settings or move status |
| `DELETE` | `/api/campaigns/[id]` | `campaigns:manage` | Delete a draft/archived campaign |
| `POST` | `/api/campaigns/[id]/sequences` | `campaigns:manage` | Add a sequence step |
| `PATCH` | `/api/campaigns/[id]/sequences/[sequenceId]` | `campaigns:manage` | Edit/toggle a step |
| `DELETE` | `/api/campaigns/[id]/sequences/[sequenceId]` | `campaigns:manage` | Remove a step |
| `POST` | `/api/campaigns/[id]/leads` | `campaigns:manage` | Enroll leads |
| `DELETE` | `/api/campaigns/[id]/leads` | `campaigns:manage` | Remove leads |
| `POST` | `/api/campaigns/[id]/approve` | `campaigns:approve` | Record human approval |
| `POST` | `/api/campaigns/[id]/schedule` | `campaigns:manage` | Queue schedule building |
| `POST` | `/api/campaigns/[id]/send` | `campaigns:approve` | Queue an authorized delivery run |
| `POST` | `/api/emails/generate` | `outreach:generate` | Queue draft generation |
| `POST` | `/api/emails/[id]/rewrite` | `outreach:generate` | Queue a rewrite |
| `PATCH` | `/api/emails/[id]` | `outreach:manage` | Edit or change draft status |
| `DELETE` | `/api/emails/[id]` | `outreach:manage` | Delete a draft/rejected email |
| `POST` | `/api/emails/[id]/template` | `outreach:manage` | Save a draft as a template |
| `POST` | `/api/suppressions` | `suppressions:manage` | Add email/domain suppression |
| `DELETE` | `/api/suppressions/[id]` | `suppressions:manage` | Remove a suppression row |
| `GET` | `/api/unsubscribe?token=…` | public, signed token | Process an opt-out |

Every write route validates Zod input, scopes reads to the active organization, and checks RBAC before mutating. The public unsubscribe route is intentionally the only unauthenticated write path and only accepts a valid signed token.

## Dashboard flows

- **Email Studio:** generate drafts from a lead, optionally linked to a campaign; edit, rewrite, approve/reject copy, save templates, and watch job progress.
- **Campaigns:** create a campaign and see approval state, step counts, enrollment, and daily limits.
- **Campaign detail:** add/toggle/remove sequence steps, enroll leads, approve with reviewer notes, build a schedule, pause/resume, and run an explicitly confirmed delivery.
- **Suppressions:** add or remove email/domain suppressions, and inspect the append-only unsubscribe log.
- Navigation includes the new Email Studio and Suppressions entries.

## Demo vs live behavior

| Area | Demo default | Live behavior |
| --- | --- | --- |
| AI drafts | Deterministic synthetic copy, labeled `demo` | OpenAI or Gemini through the AI provider interface |
| Scheduling | Real `campaign_emails` rows in the database | Same behavior |
| Email delivery | In-memory demo outbox; nothing transmitted | SES adapter is still a fail-loud placeholder in this phase |
| Unsubscribe secret | Deterministic demo secret outside production | `LEADSTAR_UNSUBSCRIBE_SECRET` is required outside demo mode |

The demo email adapter accepts sends, returns a demo message id, and records the outbox **in process memory only**. A `email_delivery` run in demo mode therefore marks rows sent and writes events, but no message leaves the server. Live provider delivery cannot be verified without an implemented provider adapter and credentials.

## Security and data-integrity guardrails

- No automatic sending path exists. Approval, scheduling, and delivery are separate, permissioned actions.
- Only owners and admins can approve a campaign or authorize a delivery run.
- The worker re-evaluates eligibility per message, including suppression, unsubscribe, verification, approval, and status.
- Email rows are claimed atomically before provider calls.
- Unsubscribe tokens are HMAC-signed and contain no secret or free-form user data.
- Suppression writes are restricted to owners/admins/managers by RBAC and RLS; every member can read them.
- `unsubscribe_records`, `audit_logs`, and financial ledgers remain append-only.
- Failure of `provider_usage` or `audit_logs` writes is logged and never blocks delivery.
- No real people, emails, phone numbers, or business statistics are fabricated. Demo drafts and demo leads are labeled.

## Verification

```powershell
npm test
npm run typecheck
npm run build
npx tsx -e "import('./worker/index.ts').then(() => console.log('worker import ok'))"
```

Expected: all Vitest suites pass, including Phase 3 helper/schema tests; TypeScript and the production build are clean; the worker imports with all Phase 3 handlers registered.

Runtime Supabase smoke testing requires project credentials. This workspace has no configured Supabase project, so authenticated end-to-end flows could not be exercised here.

## Known limitations

- No Supabase project environment was available for live auth/database smoke tests.
- The live email adapter is not implemented; only the demo outbox is functional, so real delivery cannot be verified.
- Calendar booking, reply classification, human-approved replies, billing, analytics, and admin operations belong to Phase 4/5.
- Campaign scheduling uses day offsets from the run time; it does not yet honor per-recipient timezone optimization.
- Open/click tracking pixels and provider webhook ingestion are not wired in this phase.
- The in-memory queue is process-local; production must use Redis/BullMQ and the standalone worker.
