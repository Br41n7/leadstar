export const ORG_ROLES = ["owner", "admin", "manager", "member"] as const;
export type OrgRole = (typeof ORG_ROLES)[number];

export const JOB_STATUSES = [
  "pending",
  "waiting",
  "active",
  "completed",
  "failed",
  "cancelled",
] as const;
export type JobStatus = (typeof JOB_STATUSES)[number];

export const VERIFICATION_STATUSES = [
  "verified",
  "risky",
  "invalid",
  "unknown",
] as const;
export type VerificationStatus = (typeof VERIFICATION_STATUSES)[number];

export type Organization = {
  id: string;
  name: string;
  slug: string;
  created_at: string;
};

export type OrgMembership = {
  org_id: string;
  role: OrgRole;
  status: "active" | "invited" | "removed";
};

export type JobProgress = {
  id: string;
  type: string;
  status: JobStatus;
  progress: number;
  error: string | null;
  created_at: string;
  updated_at: string;
};

export type ProviderUsageRecord = {
  org_id: string | null;
  provider: string;
  operation: string;
  units: number;
  unit: string;
  cost_amount: number;
  currency: string;
  success: boolean;
  metadata?: Record<string, unknown>;
};

export type DemoRecord = {
  is_demo: true;
  demo_source: string;
};
