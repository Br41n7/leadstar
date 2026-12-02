import type { AICompletionInput, AICompletionResult, AIProvider } from "../types";
import { DEMO_PROVIDER, DEMO_SOURCE } from "./data";

const STOP_WORDS = new Set([
  "about",
  "after",
  "based",
  "brief",
  "company",
  "companies",
  "create",
  "draft",
  "from",
  "generate",
  "help",
  "into",
  "make",
  "only",
  "output",
  "please",
  "prospect",
  "prospects",
  "that",
  "this",
  "with",
  "write",
  "your",
]);

function extractKeywords(prompt: string): string[] {
  const tokens = prompt.toLowerCase().match(/[a-z][a-z0-9-]{2,}/g) ?? [];
  const seen = new Set<string>();
  const keywords: string[] = [];
  for (const token of tokens) {
    if (!STOP_WORDS.has(token) && !seen.has(token)) {
      seen.add(token);
      keywords.push(token);
      if (keywords.length === 8) break;
    }
  }
  return keywords;
}

function demoText(input: AICompletionInput, keywords: string[]): string {
  if (input.json || /\bjson\b/i.test(input.prompt)) {
    return JSON.stringify({
      mode: "demo-synthetic",
      source: DEMO_SOURCE,
      notice:
        "Deterministic demo output. No facts about real prospects are asserted.",
      keywords,
      icp: {
        companyAttributes: ["[add observed attribute]"],
        buyerRoles: ["[add observed role]"],
        evidenceRequired: true,
      },
    });
  }

  if (/outreach|email|sequence|subject line/i.test(input.prompt)) {
    return [
      "DEMO SYNTHETIC DRAFT - no facts about real prospects.",
      `Subject: [Observed signal] - [Company]`,
      `Hello [Role], this draft is a placeholder for ${keywords.join(", ") || "[topic]"}.`,
      "Add verified research before sending. Demo output is never a claim about a person or company.",
    ].join("\n");
  }

  return [
    "DEMO SYNTHETIC RESPONSE - this output asserts no facts about real prospects.",
    `Keywords detected: ${keywords.join(", ") || "none"}.`,
    "Supply verified inputs and a real provider key for production output.",
  ].join("\n");
}

/**
 * Deterministic demo AI adapter. It echoes only prompt keywords and placeholders;
 * it never fabricates details about people, companies, or events.
 */
export class DemoAiProvider implements AIProvider {
  readonly provider = DEMO_PROVIDER;
  readonly model = "demo-deterministic-v1";

  async complete(input: AICompletionInput): Promise<AICompletionResult> {
    const keywords = extractKeywords(input.prompt);
    const text = demoText(input, keywords);
    const inputTokens = Math.max(
      1,
      Math.ceil(((input.system ?? "") + input.prompt).length / 4),
    );
    const outputTokens = Math.max(1, Math.ceil(text.length / 4));
    return {
      text,
      usage: { inputTokens, outputTokens },
      provider: this.provider,
      model: this.model,
    };
  }
}
