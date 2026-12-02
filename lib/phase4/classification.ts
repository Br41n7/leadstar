import { isDemoProviderMode } from "../providers";
import type { AIProvider } from "../providers/types";
import { parseJsonObject } from "../phase2/json";

export const REPLY_CLASSIFICATIONS = [
  "interested",
  "not_interested",
  "meeting_requested",
  "needs_more_information",
  "follow_up_later",
  "out_of_office",
  "unsubscribe",
  "other",
] as const;

export type ReplyClassification = (typeof REPLY_CLASSIFICATIONS)[number];

export type InboundReplyContext = {
  subject?: string | null;
  body: string;
  leadName?: string | null;
  companyName?: string | null;
};

export type ReplyClassificationResult = {
  classification: ReplyClassification;
  confidence: number;
  rationale: string | null;
  provider: string;
  model: string;
  isDemo: boolean;
  source: string;
};

type KeywordRule = {
  classification: Exclude<ReplyClassification, "other">;
  patterns: RegExp[];
  confidence: number;
  rationale: string;
};

/**
 * Rules run in this order. Opt-out and out-of-office are checked before
 * "interested" so phrases like "not interested" and "please stop emailing"
 * cannot be misread.
 */
const KEYWORD_RULES: KeywordRule[] = [
  {
    classification: "unsubscribe",
    confidence: 0.95,
    rationale: "The message asks to stop contact or opt out.",
    patterns: [
      /\bunsubscribe\b/i,
      /\bopt[ -]?out\b/i,
      /\bremove (me|us)\b/i,
      /\bstop (emailing|contacting|sending)\b/i,
      /\bdo not (email|contact)\b/i,
      /\bno more emails?\b/i,
      /\bplease stop\b/i,
    ],
  },
  {
    classification: "out_of_office",
    confidence: 0.95,
    rationale: "The message is an automatic away or leave response.",
    patterns: [
      /\bout of (the )?office\b/i,
      /\bautomatic (reply|response)\b/i,
      /\bauto[ -]?reply\b/i,
      /\bon (annual |parental |sick )?leave\b/i,
      /\bvacation\b/i,
      /\bwill be back\b/i,
      /\bcurrently away\b/i,
    ],
  },
  {
    classification: "not_interested",
    confidence: 0.9,
    rationale: "The prospect declined or said the offer is not a fit.",
    patterns: [
      /\bnot interested\b/i,
      /\bno (thanks|thank you)\b/i,
      /\bnot a (good )?fit\b/i,
      /\bnot for us\b/i,
      /\bwe(?:'| a)?re (all )?(set|good)\b/i,
      /\bpass\b/i,
    ],
  },
  {
    classification: "follow_up_later",
    confidence: 0.85,
    rationale: "The prospect asked for contact at a later time.",
    patterns: [
      /\bnot (right )?now\b/i,
      /\bnext (quarter|year|month)\b/i,
      /\bfollow up (later|in)\b/i,
      /\breach out (later|in)\b/i,
      /\bcircle back\b/i,
      /\blater this (year|quarter)\b/i,
    ],
  },
  {
    classification: "meeting_requested",
    confidence: 0.9,
    rationale: "The prospect asked to schedule or offered availability.",
    patterns: [
      /\b(book|schedule|set up|arrange) (a |an )?(call|meeting|demo|chat)\b/i,
      /\b(calendar|calendly)\b/i,
      /\b(meet|speak|talk) (with|to) you\b/i,
      /\bavailable (for|on|next)\b/i,
      /\bwhat times?\b/i,
      /\bopen to a (call|chat|meeting)\b/i,
    ],
  },
  {
    classification: "needs_more_information",
    confidence: 0.85,
    rationale: "The prospect asked for details, pricing, or information.",
    patterns: [
      /\bmore (information|info|details)\b/i,
      /\b(pricing|price|cost|quote)\b/i,
      /\bhow (does|do|much)\b/i,
      /\bwhat (is|are|does)\b/i,
      /\bsend (me|us) (details|info|more)\b/i,
      /\btell me more\b/i,
    ],
  },
  {
    classification: "interested",
    confidence: 0.8,
    rationale: "The prospect expressed positive interest.",
    patterns: [
      /\binterested\b/i,
      /\bsounds (good|great|interesting)\b/i,
      /\bkeen\b/i,
      /\bwould love\b/i,
      /\blet'?s do it\b/i,
      /\byes\b/i,
    ],
  },
];

const VALID_CLASSIFICATIONS = new Set<string>(REPLY_CLASSIFICATIONS);

export function isReplyClassification(
  value: unknown,
): value is ReplyClassification {
  return typeof value === "string" && VALID_CLASSIFICATIONS.has(value);
}

export function clampConfidence(value: unknown): number {
  const numeric = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(numeric)) return 0.5;
  return Math.min(1, Math.max(0, Math.round(numeric * 1000) / 1000));
}

/** Deterministic demo classifier. Never claims a real model analysed the text. */
export function classifyDemoReply(
  context: InboundReplyContext,
): ReplyClassificationResult {
  const text = `${context.subject ?? ""}\n${context.body ?? ""}`.trim();
  for (const rule of KEYWORD_RULES) {
    if (rule.patterns.some((pattern) => pattern.test(text))) {
      return {
        classification: rule.classification,
        confidence: rule.confidence,
        rationale: rule.rationale,
        provider: "demo",
        model: "demo-classifier-v1",
        isDemo: true,
        source: "demo-keywords",
      };
    }
  }
  return {
    classification: "other",
    confidence: 0.3,
    rationale: "No deterministic demo rule matched the message.",
    provider: "demo",
    model: "demo-classifier-v1",
    isDemo: true,
    source: "demo-keywords",
  };
}

const SYSTEM_PROMPT = [
  "You classify a single inbound reply to a B2B sales email.",
  "Choose exactly one label from the supplied list.",
  "Do not infer facts that are not in the message.",
  "Return JSON only with keys: classification, confidence, rationale.",
  "confidence must be a number between 0 and 1.",
].join(" ");

export function buildClassificationPrompt(context: InboundReplyContext): {
  system: string;
  prompt: string;
} {
  return {
    system: SYSTEM_PROMPT,
    prompt: [
      `Allowed labels: ${REPLY_CLASSIFICATIONS.join(", ")}.`,
      `Lead name: ${context.leadName ?? "unknown"}`,
      `Company: ${context.companyName ?? "unknown"}`,
      `Subject: ${context.subject ?? "none"}`,
      `Message: ${String(context.body ?? "").slice(0, 8000)}`,
      "Classify the message. If it is ambiguous, use other with low confidence.",
    ].join("\n"),
  };
}

export function parseClassificationOutput(
  text: string,
): { classification: ReplyClassification; confidence: number; rationale: string | null } {
  const parsed = parseJsonObject(text);
  if (!parsed || !isReplyClassification(parsed.classification)) {
    return {
      classification: "other",
      confidence: 0.2,
      rationale: "The model output did not contain a valid classification.",
    };
  }
  return {
    classification: parsed.classification,
    confidence: clampConfidence(parsed.confidence),
    rationale:
      typeof parsed.rationale === "string"
        ? parsed.rationale.trim().slice(0, 500)
        : null,
  };
}

export async function classifyReply(
  input: InboundReplyContext & {
    ai: AIProvider;
    isDemoAi?: boolean;
    env?: Record<string, string | undefined>;
  },
): Promise<ReplyClassificationResult> {
  const providerName = (input.ai as { provider?: string }).provider ?? "unknown";
  if (
    input.isDemoAi ||
    providerName === "demo" ||
    isDemoProviderMode(input.env ?? process.env)
  ) {
    return classifyDemoReply(input);
  }

  const { system, prompt } = buildClassificationPrompt(input);
  const completion = await input.ai.complete({
    system,
    prompt,
    json: true,
    temperature: 0,
  });
  const parsed = parseClassificationOutput(completion.text);
  return {
    ...parsed,
    provider: completion.provider,
    model: completion.model,
    isDemo: false,
    source: `ai:${completion.provider}`,
  };
}

/** Which inbound labels deserve a suggested reply for a human to review. */
export function shouldDraftReply(classification: ReplyClassification): boolean {
  return (
    classification === "interested" ||
    classification === "meeting_requested" ||
    classification === "needs_more_information" ||
    classification === "follow_up_later" ||
    classification === "not_interested"
  );
}

/** Conservative lead-status update derived from a reply classification. */
export function leadStatusForReply(
  classification: ReplyClassification,
): "interested" | "not_interested" | null {
  if (
    classification === "interested" ||
    classification === "meeting_requested" ||
    classification === "needs_more_information"
  ) {
    return "interested";
  }
  if (classification === "not_interested") return "not_interested";
  return null;
}
