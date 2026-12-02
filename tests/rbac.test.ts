import { describe, expect, it } from "vitest";
import { hasPermission, PERMISSIONS } from "@/lib/rbac";
import { ORG_ROLES } from "@/lib/types";

describe("organization permissions", () => {
  it("grants owners every defined permission", () => {
    for (const permission of Object.keys(PERMISSIONS)) {
      expect(hasPermission("owner", permission as keyof typeof PERMISSIONS)).toBe(true);
    }
  });

  it("does not let members manage organization settings or billing", () => {
    expect(hasPermission("member", "org:update")).toBe(false);
    expect(hasPermission("member", "billing:read")).toBe(false);
    expect(hasPermission("member", "campaigns:approve")).toBe(false);
  });

  it("lets members read core workspace data", () => {
    expect(hasPermission("member", "leads:read")).toBe(true);
    expect(hasPermission("member", "inbox:read")).toBe(true);
    expect(hasPermission("member", "analytics:read")).toBe(true);
  });

  it("limits classification corrections to managers and above", () => {
    expect(hasPermission("member", "inbox:reply")).toBe(true);
    expect(hasPermission("member", "inbox:classify")).toBe(false);
    expect(hasPermission("manager", "inbox:classify")).toBe(true);
    expect(hasPermission("admin", "inbox:classify")).toBe(true);
  });

  it("only allows owners to delete an organization", () => {
    for (const role of ORG_ROLES) {
      expect(hasPermission(role, "org:delete")).toBe(role === "owner");
    }
  });
});
