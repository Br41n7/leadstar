import type { OrgRole } from "@/lib/types";

export const PERMISSIONS = {
  "org:read": ["owner", "admin", "manager", "member"],
  "org:update": ["owner", "admin"],
  "org:delete": ["owner"],
  "org:invite": ["owner", "admin"],
  "org:members": ["owner", "admin"],
  "billing:read": ["owner", "admin"],
  "billing:manage": ["owner"],
  "profile:create": ["owner", "admin", "manager"],
  "profile:update": ["owner", "admin", "manager"],
  "profile:delete": ["owner", "admin"],
  "icp:manage": ["owner", "admin", "manager"],
  "leads:read": ["owner", "admin", "manager", "member"],
  "leads:manage": ["owner", "admin", "manager"],
  "campaigns:read": ["owner", "admin", "manager", "member"],
  "campaigns:manage": ["owner", "admin", "manager"],
  "campaigns:approve": ["owner", "admin"],
  "outreach:read": ["owner", "admin", "manager", "member"],
  "outreach:generate": ["owner", "admin", "manager"],
  "outreach:manage": ["owner", "admin", "manager"],
  "suppressions:manage": ["owner", "admin", "manager"],
  "inbox:read": ["owner", "admin", "manager", "member"],
  "inbox:reply": ["owner", "admin", "manager", "member"],
  "inbox:classify": ["owner", "admin", "manager"],
  "meetings:manage": ["owner", "admin", "manager", "member"],
  "analytics:read": ["owner", "admin", "manager", "member"],
  "integrations:manage": ["owner", "admin"],
  "audit:read": ["owner", "admin"],
} as const satisfies Record<string, readonly OrgRole[]>;

export type Permission = keyof typeof PERMISSIONS;

export function hasPermission(role: OrgRole, permission: Permission): boolean {
  return (PERMISSIONS[permission] as readonly OrgRole[]).includes(role);
}
