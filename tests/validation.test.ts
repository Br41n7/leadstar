import { describe, expect, it } from "vitest";
import {
  contactCreateSchema,
  invitationCreateSchema,
  memberRoleSchema,
  organizationCreateSchema,
  profileUpdateSchema,
  websiteSchema,
} from "@/lib/validation";

describe("validation schemas", () => {
  it("accepts a valid organization and rejects unsafe slugs", () => {
    const parsed = organizationCreateSchema.parse({
      name: "  Northwind Sales  ",
      slug: "northwind-sales",
    });
    expect(parsed).toEqual({ name: "Northwind Sales", slug: "northwind-sales" });

    for (const slug of ["Northwind", "northwind_sales", "northwind--sales", "-northwind"]) {
      expect(organizationCreateSchema.safeParse({ name: "Northwind", slug }).success).toBe(false);
    }
  });

  it("does not allow owner to be assigned through invitation or member updates", () => {
    expect(invitationCreateSchema.safeParse({ email: "member@example.com", role: "owner" }).success).toBe(false);
    expect(memberRoleSchema.safeParse({ role: "owner" }).success).toBe(false);
    expect(invitationCreateSchema.parse({ email: "member@example.com", role: "manager" })).toEqual({
      email: "member@example.com",
      role: "manager",
    });
  });

  it("validates contact submissions and optional company context", () => {
    const parsed = contactCreateSchema.parse({
      name: "  Alex Example  ",
      email: "alex@example.com",
      company: "Example Labs",
      website: "https://example.com",
      message: "  I would like a product walkthrough next week.  ",
    });
    expect(parsed.name).toBe("Alex Example");
    expect(parsed.message).toBe("I would like a product walkthrough next week.");
    expect(parsed.company).toBe("Example Labs");

    expect(
      contactCreateSchema.safeParse({
        name: "Alex",
        email: "not-an-email",
        message: "short",
      }).success,
    ).toBe(false);
  });

  it("normalizes optional profile fields and accepts a null avatar", () => {
    expect(profileUpdateSchema.parse({ full_name: "  Alex Example  " })).toEqual({
      full_name: "Alex Example",
    });
    expect(profileUpdateSchema.parse({ avatar_url: null })).toEqual({ avatar_url: null });
    expect(profileUpdateSchema.safeParse({ avatar_url: "javascript:alert(1)" }).success).toBe(false);
  });

  it("requires a host-like website value", () => {
    expect(websiteSchema.parse("example.com")).toBe("example.com");
    expect(websiteSchema.parse("https://example.com/path")).toBe("https://example.com/path");
    expect(websiteSchema.safeParse("not a website").success).toBe(false);
  });
});
