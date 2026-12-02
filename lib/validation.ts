import { z } from "zod";

export const websiteSchema = z
  .string()
  .trim()
  .min(3)
  .max(300)
  .refine((value) => /^(https?:\/\/)?[\w.-]+\.[a-z]{2,}/i.test(value), {
    message: "Enter a valid website URL",
  });

export const organizationCreateSchema = z.object({
  name: z.string().trim().min(2).max(120),
  slug: z
    .string()
    .trim()
    .min(2)
    .max(80)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Use lowercase letters, numbers and hyphens"),
});

export const invitationCreateSchema = z.object({
  email: z.email().max(254),
  role: z.enum(["admin", "manager", "member"]),
});

export const contactCreateSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.email().max(254),
  company: z.string().trim().max(200).optional(),
  website: z.string().trim().max(300).optional(),
  message: z.string().trim().min(10).max(5000),
});

export const memberRoleSchema = z.object({
  role: z.enum(["admin", "manager", "member"]),
});

export const profileUpdateSchema = z.object({
  full_name: z.string().trim().min(2).max(120).optional(),
  avatar_url: z
    .url()
    .max(500)
    .refine((value) => /^https?:\/\//i.test(value), {
      message: "Avatar URL must use http or https",
    })
    .nullable()
    .optional(),
});

export const businessProfileCreateSchema = z.object({
  name: z.string().trim().min(2).max(120),
  website: websiteSchema,
  description: z.string().trim().max(4000).optional(),
  productsServices: z
    .array(z.object({ name: z.string().trim().min(1).max(160), description: z.string().trim().max(1000).optional() }))
    .max(50)
    .optional(),
  targetRegions: z.array(z.string().trim().min(1).max(120)).max(50).optional(),
  valuePropositions: z
    .array(z.object({ claim: z.string().trim().min(1).max(400), evidence: z.string().trim().max(1000).optional() }))
    .max(50)
    .optional(),
  businessModel: z.string().trim().max(200).optional(),
});

export const businessProfileUpdateSchema = businessProfileCreateSchema.partial();

export const researchRequestSchema = z.object({
  businessProfileId: z.string().uuid(),
});

export const icpCreateSchema = z.object({
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(4000).optional(),
  businessProfileId: z.string().uuid().nullable().optional(),
  status: z.enum(["draft", "active", "archived"]).default("draft"),
  criteria: z.record(z.string(), z.unknown()),
});

export const icpUpdateSchema = icpCreateSchema.partial();

export const icpGenerateSchema = z.object({
  businessProfileId: z.string().uuid(),
});

export const leadDiscoverySchema = z.object({
  icpProfileId: z.string().uuid().nullable().optional(),
  businessProfileId: z.string().uuid().nullable().optional(),
  listName: z.string().trim().min(2).max(120).optional(),
  keywords: z.array(z.string().trim().min(1).max(100)).max(20).optional(),
  industries: z.array(z.string().trim().min(1).max(100)).max(20).optional(),
  countries: z.array(z.string().trim().min(1).max(100)).max(20).optional(),
  city: z.string().trim().max(120).optional(),
  employeeMin: z.number().int().min(0).max(10_000_000).optional(),
  employeeMax: z.number().int().min(0).max(10_000_000).optional(),
  jobTitles: z.array(z.string().trim().min(1).max(120)).max(20).optional(),
  seniority: z.string().trim().max(80).optional(),
  limit: z.number().int().min(1).max(100).default(25),
});

export const leadIdsSchema = z.object({
  leadIds: z.array(z.string().uuid()).min(1).max(50),
});

export const jobIdSchema = z.string().uuid();

const clockSchema = z
  .string()
  .trim()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use a 24-hour time such as 09:00");

export const campaignCreateSchema = z.object({
  name: z.string().trim().min(2).max(120),
  businessProfileId: z.string().uuid().nullable().optional(),
  icpProfileId: z.string().uuid().nullable().optional(),
  budgetAmount: z.number().min(0).max(100_000_000).default(0),
  dailySendLimit: z.number().int().min(1).max(5_000).default(50),
  sendingWindowStart: clockSchema.default("09:00"),
  sendingWindowEnd: clockSchema.default("17:00"),
  timezone: z.string().trim().min(1).max(100).default("UTC"),
  requiresVerifiedEmail: z.boolean().default(true),
});

export const campaignUpdateSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  status: z
    .enum(["draft", "review", "paused", "active", "completed", "archived"])
    .optional(),
  businessProfileId: z.string().uuid().nullable().optional(),
  icpProfileId: z.string().uuid().nullable().optional(),
  budgetAmount: z.number().min(0).max(100_000_000).optional(),
  dailySendLimit: z.number().int().min(1).max(5_000).optional(),
  sendingWindowStart: clockSchema.optional(),
  sendingWindowEnd: clockSchema.optional(),
  timezone: z.string().trim().min(1).max(100).optional(),
  requiresVerifiedEmail: z.boolean().optional(),
  reviewNotes: z.string().trim().max(4000).nullable().optional(),
});

const campaignSequenceBaseSchema = z.object({
  dayOffset: z.number().int().min(0).max(365),
  channel: z.literal("email").default("email"),
  subject: z.string().trim().min(1).max(200).optional(),
  body: z.string().trim().min(1).max(20_000).optional(),
  templateId: z.string().uuid().nullable().optional(),
  isEnabled: z.boolean().default(true),
});

export const campaignSequenceSchema = campaignSequenceBaseSchema
  .refine((value) => Boolean(value.templateId || value.subject), {
    message: "Add a subject or choose a saved template",
    path: ["subject"],
  })
  .refine((value) => Boolean(value.templateId || value.body), {
    message: "Add a body or choose a saved template",
    path: ["body"],
  });

export const campaignSequenceUpdateSchema = campaignSequenceBaseSchema.partial();

export const campaignLeadsSchema = z.object({
  leadIds: z.array(z.string().uuid()).min(1).max(200),
});

export const campaignApproveSchema = z.object({
  reviewNotes: z.string().trim().max(4000).optional(),
});

export const campaignSendSchema = z.object({
  confirm: z.literal(true),
});

export const emailGenerateSchema = z.object({
  leadId: z.string().uuid(),
  channel: z.literal("email").default("email"),
  purpose: z.enum(["intro", "follow_up"]).default("intro"),
  tone: z.enum(["professional", "friendly", "direct", "consultative"]).default(
    "professional",
  ),
  instructions: z.string().trim().max(2000).optional(),
  campaignId: z.string().uuid().nullable().optional(),
  sequenceId: z.string().uuid().nullable().optional(),
});

export const emailRewriteSchema = z.object({
  tone: z
    .enum(["professional", "friendly", "direct", "consultative"])
    .optional(),
  instructions: z.string().trim().max(2000).optional(),
});

export const emailDraftUpdateSchema = z.object({
  subject: z.string().trim().min(1).max(200).optional(),
  body: z.string().trim().min(1).max(20_000).optional(),
  status: z.enum(["draft", "approved", "rejected", "archived"]).optional(),
});

export const emailTemplateFromDraftSchema = z.object({
  name: z.string().trim().min(2).max(120),
});

export const suppressionCreateSchema = z
  .object({
    email: z.email().max(254).optional(),
    domain: z
      .string()
      .trim()
      .min(3)
      .max(253)
      .regex(
        /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/i,
        "Enter a valid domain",
      )
      .optional(),
    reason: z
      .enum(["manual", "unsubscribe", "bounce", "complaint", "legal"])
      .default("manual"),
  })
  .refine((value) => Boolean(value.email || value.domain), {
    message: "Provide an email address or a domain",
  });

export const unsubscribeQuerySchema = z.object({
  token: z.string().trim().min(10).max(2048),
});

export const inboundSimulateSchema = z
  .object({
    leadId: z.string().uuid().optional(),
    conversationId: z.string().uuid().optional(),
    subject: z.string().trim().max(200).optional(),
    body: z.string().trim().min(1).max(20_000),
  })
  .refine((value) => Boolean(value.leadId || value.conversationId), {
    message: "Choose a conversation or a lead",
    path: ["leadId"],
  });

export const emailInboundWebhookSchema = z.object({
  orgId: z.string().uuid(),
  eventType: z.literal("inbound").default("inbound"),
  from: z.email().max(254),
  to: z.email().max(254).optional(),
  subject: z.string().trim().max(200).optional(),
  text: z.string().trim().min(1).max(50_000),
  provider: z.string().trim().min(1).max(60).optional(),
  providerMessageId: z.string().trim().min(1).max(300).optional(),
});

export const replyDraftCreateSchema = z.object({
  conversationId: z.string().uuid(),
  sourceMessageId: z.string().uuid().nullable().optional(),
  instructions: z.string().trim().max(2000).optional(),
});

export const conversationStatusUpdateSchema = z.object({
  status: z.enum(["open", "snoozed", "closed"]),
});

export const messageClassificationUpdateSchema = z.object({
  classification: z.enum([
    "interested",
    "not_interested",
    "meeting_requested",
    "needs_more_information",
    "follow_up_later",
    "out_of_office",
    "unsubscribe",
    "other",
  ]),
});

export const replyDraftUpdateSchema = z.object({
  subject: z.string().trim().min(1).max(200).optional(),
  body: z.string().trim().min(1).max(20_000).optional(),
  status: z.enum(["draft", "approved", "rejected"]).optional(),
});

export const replyDraftSendSchema = z.object({
  confirm: z.literal(true),
});

export const meetingAvailabilitySchema = z
  .object({
    leadId: z.string().uuid().optional(),
    conversationId: z.string().uuid().optional(),
    from: z.iso.datetime({ offset: true }),
    to: z.iso.datetime({ offset: true }),
    durationMinutes: z.number().int().min(10).max(480).default(30),
    timeZone: z.string().trim().min(1).max(100).optional(),
  })
  .refine((value) => Boolean(value.leadId || value.conversationId), {
    message: "Choose a conversation or a lead",
    path: ["leadId"],
  });

export const meetingCreateSchema = z
  .object({
    leadId: z.string().uuid().optional(),
    conversationId: z.string().uuid().optional(),
    title: z.string().trim().min(2).max(200),
    startsAt: z.iso.datetime({ offset: true }),
    endsAt: z.iso.datetime({ offset: true }),
    timeZone: z.string().trim().min(1).max(100).optional(),
    notes: z.string().trim().max(4000).optional(),
    confirm: z.literal(true),
  })
  .refine((value) => Boolean(value.leadId || value.conversationId), {
    message: "Choose a conversation or a lead",
    path: ["leadId"],
  });

export const meetingCancelSchema = z.object({
  confirm: z.literal(true),
  reason: z.string().trim().max(500).optional(),
});

export type OrganizationCreateInput = z.infer<typeof organizationCreateSchema>;
export type InvitationCreateInput = z.infer<typeof invitationCreateSchema>;
export type ContactCreateInput = z.infer<typeof contactCreateSchema>;
