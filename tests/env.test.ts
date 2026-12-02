import { afterEach, describe, expect, it, vi } from "vitest";

const original = { ...process.env };

afterEach(() => {
  process.env = { ...original };
  vi.resetModules();
});

describe("environment helpers", () => {
  it("requires a variable and throws with its name", async () => {
    const { requireEnv } = await import("@/lib/env");
    delete process.env.TEST_REQUIRED_VALUE;
    expect(() => requireEnv("TEST_REQUIRED_VALUE")).toThrow(
      "Missing required environment variable: TEST_REQUIRED_VALUE",
    );
    process.env.TEST_REQUIRED_VALUE = "present";
    expect(requireEnv("TEST_REQUIRED_VALUE")).toBe("present");
  });

  it("normalizes trailing slashes from URLs", async () => {
    process.env.NEXT_PUBLIC_APP_URL = "https://leadstar.test///";
    const { appUrl } = await import("@/lib/env");
    expect(appUrl).toBe("https://leadstar.test");
  });
});
