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

export type OrganizationCreateInput = z.infer<typeof organizationCreateSchema>;
export type InvitationCreateInput = z.infer<typeof invitationCreateSchema>;
export type ContactCreateInput = z.infer<typeof contactCreateSchema>;
