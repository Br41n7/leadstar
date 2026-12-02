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

export const jobIdSchema = z.string().uuid();

export type OrganizationCreateInput = z.infer<typeof organizationCreateSchema>;
export type InvitationCreateInput = z.infer<typeof invitationCreateSchema>;
export type ContactCreateInput = z.infer<typeof contactCreateSchema>;
