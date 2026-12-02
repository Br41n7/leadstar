import { isDemoProviderMode } from "../providers";
import type { AIProvider } from "../providers/types";
import { asObject, asStringArray, parseJsonObject } from "./json";
import type { ResearchOutcome } from "./research";
import { researchExcerpt } from "./research";

export type IcpProfileInput = {
  id: string;
  name: string;
  description: string | null;
  products_services: unknown;
  target_regions: unknown;
  value_propositions: unknown;
};

export type IcpSegmentDraft = {
  name: string;
  description: string | null;
  criteria: Record<string, unknown>;
};

export type IcpDraft = {
  name: string;
  description: string;
  criteria: Record<string, unknown>;
  segments: IcpSegmentDraft[];
  isDemo: boolean;
  source: string;
  provider: string;
};

const SYSTEM_PROMPT = [
  "You help a B2B sales team express an ideal customer profile.",
  "Use only facts in the supplied business profile and research excerpts.",
  "Do not invent company names, people, emails, phone numbers, revenue, or statistics.",
  "Return JSON only with keys: name, description, criteria, segments.",
  "criteria should contain keywords, firmographics.industries, firmographics.regions, job_titles, and seniority when known.",
  "segments should be an array of {name, description, criteria} objects.",
].join(" ");

function demoIcp(profile: IcpProfileInput, research: ResearchOutcome[]): IcpDraft {
  const products = asStringArray(
    (Array.isArray(profile.products_services)
      ? profile.products_services
      : []
    ).map((item) =>
      typeof item === "object" && item !== null && "name" in item
        ? String((item as { name: unknown }).name ?? "")
        : "",
    ),
  ).slice(0, 12);
  const regions = asStringArray(profile.target_regions).slice(0, 12);
  const valueProps = asStringArray(
    (Array.isArray(profile.value_propositions)
      ? profile.value_propositions
      : []
    ).map((item) =>
      typeof item === "object" && item !== null && "claim" in item
        ? String((item as { claim: unknown }).claim ?? "")
        : "",
    ),
  ).slice(0, 12);

  const criteria: Record<string, unknown> = {
    mode: "demo-synthetic",
    keywords: products.slice(0, 8),
    firmographics: {
      industries: [],
      regions,
      employee_min: null,
      employee_max: null,
    },
    job_titles: [],
    seniority: null,
    value_propositions: valueProps,
    evidence: [
      "Derived only from user-provided business profile fields and clearly labeled demo research.",
    ],
    generated_from: {
      business_profile_id: profile.id,
      research_count: research.length,
    },
  };

  return {
    name: `${profile.name} — Demo ICP`,
    description:
      "Synthetic draft ICP created from the business profile only. Review and edit before using it for discovery.",
    criteria,
    segments: (regions.length ? regions : ["Demo segment"]).map((region) => ({
      name: `Demo segment — ${region}`,
      description: "Synthetic segment derived from a user-provided target region.",
      criteria: { mode: "demo-synthetic", firmographics: { regions: [region] } },
    })),
    isDemo: true,
    source: "demo-synthetic",
    provider: "demo",
  };
}

export async function generateIcpDraft(input: {
  profile: IcpProfileInput;
  research: ResearchOutcome[];
  ai: AIProvider;
  env?: Record<string, string | undefined>;
  isDemoAi?: boolean;
}): Promise<IcpDraft> {
  const { profile, research, ai } = input;
  if (
    input.isDemoAi ||
    (ai as { provider?: string }).provider === "demo" ||
    isDemoProviderMode(input.env ?? process.env)
  ) {
    return demoIcp(profile, research);
  }

  const completion = await ai.complete({
    system: SYSTEM_PROMPT,
    prompt: [
      `Business profile: ${JSON.stringify({
        name: profile.name,
        description: profile.description,
        products_services: profile.products_services,
        target_regions: profile.target_regions,
        value_propositions: profile.value_propositions,
      })}`,
      `Research excerpts: ${JSON.stringify(research.map(researchExcerpt).slice(0, 10))}`,
    ].join("\n"),
    json: true,
    temperature: 0.2,
  });

  if (completion.provider === "demo") {
    return demoIcp(profile, research);
  }
  const parsed = parseJsonObject(completion.text);
  if (!parsed) {
    throw new Error("AI provider did not return a usable ICP draft");
  }
  const criteria = asObject(parsed.criteria);
  const segments = Array.isArray(parsed.segments)
    ? parsed.segments
        .map((item) => asObject(item))
        .filter((item) => typeof item.name === "string" && item.name.trim())
        .slice(0, 10)
        .map((item) => ({
          name: String(item.name).trim().slice(0, 120),
          description:
            typeof item.description === "string" ? item.description.slice(0, 4000) : null,
          criteria: asObject(item.criteria),
        }))
    : [];

  return {
    name:
      typeof parsed.name === "string" && parsed.name.trim()
        ? parsed.name.trim().slice(0, 120)
        : `${profile.name} — ICP draft`,
    description:
      typeof parsed.description === "string" ? parsed.description.slice(0, 4000) : "",
    criteria: { ...criteria, provider: completion.provider, model: completion.model },
    segments,
    isDemo: false,
    source: `ai:${completion.provider}`,
    provider: completion.provider,
  };
}
