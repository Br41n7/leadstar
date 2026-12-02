import { isDemoProviderMode } from "../providers";
import type { AIProvider } from "../providers/types";
import { asObject, asStringArray, parseJsonObject } from "./json";
import { assertPublicWebsiteUrl } from "./network";

export type ResearchProfileInput = {
  id: string;
  name: string;
  website: string | null;
  description: string | null;
  products_services: unknown;
  target_regions: unknown;
  value_propositions: unknown;
};

export type ResearchOutcome = {
  title: string | null;
  summary: string;
  extracted: Record<string, unknown>;
  sourceUrl: string | null;
  isDemo: boolean;
  provider: string;
};

const SYSTEM_PROMPT = [
  "You extract facts from website text for a B2B sales workspace.",
  "Use only information explicitly present in the supplied text and profile fields.",
  "Never invent people, emails, phone numbers, customer counts, revenue, or statistics.",
  'Return JSON only: {"title": string|null, "summary": string, "topics": string[], "signals": string[]}.',
].join(" ");

function decodeEntities(value: string): string {
  return value
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'");
}

export function extractVisibleText(html: string): string {
  return decodeEntities(
    html
      .replace(/<head[\s\S]*?<\/head>/gi, " ")
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim(),
  ).slice(0, 20_000);
}

function extractTitle(html: string): string | null {
  const match = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  return match ? decodeEntities(match[1] ?? "").trim().slice(0, 300) || null : null;
}

function demoOutcome(profile: ResearchProfileInput): ResearchOutcome {
  return {
    title: `${profile.name} — demo profile context`,
    summary: `Synthetic research summary for ${profile.name}. No website was fetched. This record was derived only from the business profile supplied by the user and must not be presented as external research.`,
    extracted: {
      mode: "demo-synthetic",
      website: profile.website,
      products_services: profile.products_services,
      target_regions: profile.target_regions,
      value_propositions: profile.value_propositions,
      note: "No external page was fetched; all values come from user-provided profile fields.",
    },
    sourceUrl: profile.website,
    isDemo: true,
    provider: "demo",
  };
}

export async function researchWebsite(input: {
  profile: ResearchProfileInput;
  ai: AIProvider;
  fetchImpl?: typeof globalThis.fetch;
  env?: Record<string, string | undefined>;
  isDemoAi?: boolean;
}): Promise<ResearchOutcome> {
  const { profile, ai } = input;
  if (!profile.website) {
    throw new Error("Business profile has no website to research");
  }
  if (
    input.isDemoAi ||
    (ai as { provider?: string }).provider === "demo" ||
    isDemoProviderMode(input.env ?? process.env)
  ) {
    return demoOutcome(profile);
  }

  const url = assertPublicWebsiteUrl(profile.website);
  const fetchImpl = input.fetchImpl ?? globalThis.fetch;
  const response = await fetchImpl(url.toString(), {
    redirect: "follow",
    signal: AbortSignal.timeout(10_000),
    headers: { "user-agent": "LeadstarResearch/1.0 (+business-profile-research)" },
  });
  if (!response.ok) {
    throw new Error(`Website returned HTTP ${response.status}`);
  }
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().includes("html")) {
    throw new Error("Website did not return an HTML page");
  }

  const html = (await response.text()).slice(0, 500_000);
  const visibleText = extractVisibleText(html);
  if (!visibleText) {
    throw new Error("Website contained no readable text");
  }

  const prompt = [
    `Business profile name: ${profile.name}`,
    `User-provided description: ${profile.description || "none"}`,
    `User-provided products/services: ${JSON.stringify(profile.products_services ?? [])}`,
    `User-provided value propositions: ${JSON.stringify(profile.value_propositions ?? [])}`,
    `Website final URL: ${response.url || url.toString()}`,
    `Website title: ${extractTitle(html) || "none"}`,
    `Visible website text: ${visibleText.slice(0, 12_000)}`,
  ].join("\n");

  const completion = await ai.complete({
    system: SYSTEM_PROMPT,
    prompt,
    json: true,
    temperature: 0,
  });
  const parsed = parseJsonObject(completion.text) ?? {};

  return {
    title: typeof parsed.title === "string" ? parsed.title.slice(0, 300) : extractTitle(html),
    summary:
      typeof parsed.summary === "string" && parsed.summary.trim()
        ? parsed.summary.trim().slice(0, 4000)
        : "Website text was retrieved, but no reliable summary was produced.",
    extracted: {
      mode: "live-website",
      topics: asStringArray(parsed.topics).slice(0, 30),
      signals: asStringArray(parsed.signals).slice(0, 30),
      model: completion.model,
      provider: completion.provider,
      usage: completion.usage,
    },
    sourceUrl: response.url || url.toString(),
    isDemo: false,
    provider: completion.provider,
  };
}

export function researchExcerpt(outcome: ResearchOutcome): Record<string, unknown> {
  return {
    title: outcome.title,
    summary: outcome.summary,
    topics: asStringArray(asObject(outcome.extracted).topics),
    signals: asStringArray(asObject(outcome.extracted).signals),
    isDemo: outcome.isDemo,
    sourceUrl: outcome.sourceUrl,
  };
}
