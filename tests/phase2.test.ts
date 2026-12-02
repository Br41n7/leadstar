import { describe, expect, it, vi } from "vitest";
import { extractJobIds } from "@/lib/api-client";
import { hashJobPayload } from "@/lib/jobs/tracking";
import { DemoAiProvider } from "@/lib/providers/demo/ai";
import {
  buildCompanySearchInput,
  criteriaToFilters,
  isSyntheticEmail,
  scoreLead,
} from "@/lib/phase2/discovery";
import { generateIcpDraft } from "@/lib/phase2/icp";
import { parseJsonObject, asStringArray } from "@/lib/phase2/json";
import { assertPublicWebsiteUrl } from "@/lib/phase2/network";
import { extractVisibleText, researchWebsite } from "@/lib/phase2/research";

const demoProfile = {
  id: "11111111-1111-4111-8111-111111111111",
  name: "Example Logistics",
  website: "https://example.com",
  description: "Fictional logistics software company used in a demo.",
  products_services: [{ name: "Route planning" }, { name: "Dispatch automation" }],
  target_regions: ["United States", "Canada"],
  value_propositions: [{ claim: "Reduce manual dispatch work" }],
};

describe("Phase 2 research helpers", () => {
  it("parses model JSON without trusting surrounding prose", () => {
    expect(parseJsonObject('Here is the result: {"summary":"ok","topics":["a"]}')).toEqual({
      summary: "ok",
      topics: ["a"],
    });
    expect(parseJsonObject("not json")).toBeNull();
    expect(asStringArray(["a", 4, " b "])).toEqual(["a", "b"]);
  });

  it("rejects private and reserved research targets", () => {
    for (const url of [
      "http://localhost",
      "http://127.0.0.1",
      "http://10.0.0.4",
      "http://192.168.1.2",
      "https://something.example",
    ]) {
      expect(() => assertPublicWebsiteUrl(url), url).toThrow();
    }
    expect(assertPublicWebsiteUrl("example.com").toString()).toBe("https://example.com/");
    expect(assertPublicWebsiteUrl("https://example.com/path").pathname).toBe("/path");
  });

  it("extracts visible text and strips scripts", () => {
    const text = extractVisibleText(
      "<html><head><title>X</title><script>secret()</script></head><body><h1>Hello</h1><p>World &amp; team</p></body></html>",
    );
    expect(text).toBe("Hello World & team");
    expect(text).not.toContain("secret");
  });

  it("creates demo research without fetching a website", async () => {
    const fetchImpl = vi.fn(async () => {
      throw new Error("fetch should not be called in demo mode");
    });
    const outcome = await researchWebsite({
      profile: demoProfile,
      ai: new DemoAiProvider(),
      fetchImpl: fetchImpl as unknown as typeof fetch,
      isDemoAi: true,
    });

    expect(fetchImpl).not.toHaveBeenCalled();
    expect(outcome.isDemo).toBe(true);
    expect(outcome.provider).toBe("demo");
    expect(outcome.summary).toContain("Synthetic");
    expect(outcome.extracted.mode).toBe("demo-synthetic");
  });
});

describe("Phase 2 ICP and discovery helpers", () => {
  it("generates deterministic demo ICP criteria from profile fields only", async () => {
    const draft = await generateIcpDraft({
      profile: demoProfile,
      research: [],
      ai: new DemoAiProvider(),
      isDemoAi: true,
    });

    expect(draft.isDemo).toBe(true);
    expect(draft.name).toContain("Demo ICP");
    expect(draft.criteria.mode).toBe("demo-synthetic");
    expect(draft.criteria.keywords).toEqual(["Route planning", "Dispatch automation"]);
    expect(draft.segments).toHaveLength(2);
    expect(draft.segments[0]?.name).toContain("United States");
  });

  it("merges ICP criteria with profile regions and deduplicates filters", () => {
    const filters = criteriaToFilters({
      keywords: ["freight", "dispatch"],
      firmographics: {
        industries: ["Logistics"],
        regions: ["United States"],
        employee_min: 20,
        employee_max: 500,
      },
      job_titles: ["Operations Director"],
      seniority: "director",
    });
    const input = buildCompanySearchInput({
      orgId: "org-1",
      filters: { ...filters, countries: ["United States", "Canada"] },
      icpCriteria: { keywords: ["dispatch", "routing"], firmographics: { regions: ["Canada"] } },
      profileRegions: ["Canada", "Mexico"],
    });

    expect(input.industries).toEqual(["Logistics"]);
    expect(input.keywords).toEqual(["freight", "dispatch", "routing"]);
    expect(input.countries).toEqual(["United States", "Canada", "Mexico"]);
    expect(input.employeeMin).toBe(20);
    expect(input.jobTitles).toEqual(["Operations Director"]);
    expect(input.limit).toBe(25);
  });

  it("scores fit deterministically and recognizes reserved demo emails", () => {
    const filters = buildCompanySearchInput({
      orgId: "org-1",
      filters: {
        industries: ["Logistics"],
        countries: ["United States"],
        jobTitles: ["Operations Director"],
        seniority: "director",
      },
    });
    const score = scoreLead({
      contact: {
        id: "c1",
        firstName: "Demo",
        lastName: "Person",
        jobTitle: "Operations Director",
        seniority: "director",
        email: "demo.person@aster-logistics.example",
        source: "demo-synthetic",
        isDemo: true,
      },
      company: {
        id: "co1",
        name: "Aster Logistics",
        domain: "aster-logistics.example",
        industry: "Logistics",
        country: "United States",
        employeeCount: 42,
        source: "demo-synthetic",
        isDemo: true,
      },
      filters,
    });
    expect(score).toBe(100);
    expect(scoreLead({
      contact: { id: "c2", firstName: "A", lastName: "B", source: "x", isDemo: false },
      company: null,
      filters,
    })).toBe(10);
    expect(isSyntheticEmail("demo@aster-logistics.example")).toBe(true);
    expect(isSyntheticEmail("real@company.com")).toBe(false);
  });

  it("extracts single and bulk job ids from API responses", () => {
    expect(extractJobIds({ jobId: "job-1" })).toEqual(["job-1"]);
    expect(extractJobIds({ jobs: [{ jobId: "a" }, { jobId: "b" }, { nope: true }] })).toEqual([
      "a",
      "b",
    ]);
    expect(extractJobIds({})).toEqual([]);
  });

  it("builds deterministic payload hashes for idempotency keys", () => {
    expect(hashJobPayload({ keywords: ["freight"], limit: 25 })).toBe(
      hashJobPayload({ keywords: ["freight"], limit: 25 }),
    );
    expect(hashJobPayload({ keywords: ["freight"] })).not.toBe(
      hashJobPayload({ keywords: ["routing"] }),
    );
  });
});
