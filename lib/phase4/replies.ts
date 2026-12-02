import { isDemoProviderMode } from "../providers";
import type { AIProvider } from "../providers/types";
import { parseJsonObject } from "../phase2/json";
import { sanitizeBody, sanitizeSubject } from "../phase3/outreach";
import type { ReplyClassification } from "./classification";

export type ReplyLeadContext = {
  fullName: string;
  firstName?: string | null;
  jobTitle?: string | null;
  companyName?: string | null;
  industry?: string | null;
  isDemo: boolean;
};

export type ReplyBusinessContext = {
  name: string;
  description?: string | null;
  valuePropositions?: string[];
};

export type ReplyDraftRequest = {
  classification: ReplyClassification;
  inboundSubject?: string | null;
  inboundBody: string;
  lead: ReplyLeadContext;
  business?: ReplyBusinessContext | null;
  instructions?: string | null;
};

export type ReplyDraft = {
  subject: string;
  body: string;
  provider: string;
  model: string;
  isDemo: boolean;
  source: string;
};

const DEMO_NOTICE =
  "SYNTHETIC DEMO DRAFT — review before sending; no claim is made about a real person or company.";

export function replySubject(inboundSubject?: string | null): string {
  const base = sanitizeSubject(inboundSubject ?? "");
  const withoutPrefix = base.replace(/^(re|fwd)\s*:\s*/gi, "").trim();
  if (!withoutPrefix) return "Re: your message";
  return sanitizeSubject(`Re: ${withoutPrefix}`);
}

function firstNameOf(lead: ReplyLeadContext): string {
  if (lead.firstName?.trim()) return lead.firstName.trim().slice(0, 80);
  return (lead.fullName.trim().split(/\s+/)[0] || "there").slice(0, 80);
}

function demoReplyBody(input: ReplyDraftRequest, firstName: string): string {
  const signature = "\n\nBest,\n[Your name]";

  let core: string;
  switch (input.classification) {
    case "interested":
      core = [
        `Hi ${firstName},`,
        "",
        "Thanks for the positive reply. I am glad this looks relevant.",
        "Would a short call be useful? Share a couple of times that work for you, and I will confirm one.",
      ].join("\n");
      break;
    case "meeting_requested":
      core = [
        `Hi ${firstName},`,
        "",
        "Happy to find a time. Please share two or three windows that work for you, along with your time zone, and I will confirm one.",
      ].join("\n");
      break;
    case "needs_more_information":
      core = [
        `Hi ${firstName},`,
        "",
        "Thanks for asking. Let me know which details would be most useful, and I will send them over.",
        "If it helps, I can also answer specific questions by email first.",
      ].join("\n");
      break;
    case "follow_up_later":
      core = [
        `Hi ${firstName},`,
        "",
        "Understood. I will follow up later.",
        "If a specific month or quarter works better, let me know and I will use that timing.",
      ].join("\n");
      break;
    case "not_interested":
      core = [
        `Hi ${firstName},`,
        "",
        "Thanks for the quick reply. I will close the loop on my side and will not keep following up.",
        "If anything changes, you are welcome to reach out.",
      ].join("\n");
      break;
    default:
      core = [
        `Hi ${firstName},`,
        "",
        "Thanks for your message. I have shared it with the team and will follow up if there is anything useful to add.",
      ].join("\n");
  }

  return sanitizeBody(`${DEMO_NOTICE}\n\n${core}${signature}`);
}

function buildDemoReply(input: ReplyDraftRequest): ReplyDraft {
  return {
    subject: replySubject(input.inboundSubject),
    body: demoReplyBody(input, firstNameOf(input.lead)),
    provider: "demo",
    model: "demo-reply-v1",
    isDemo: true,
    source: "demo-synthetic",
  };
}

function buildContext(input: ReplyDraftRequest): Record<string, unknown> {
  return {
    classification: input.classification,
    instructions: input.instructions?.trim().slice(0, 2000) || null,
    inbound: {
      subject: input.inboundSubject ?? null,
      body: String(input.inboundBody ?? "").slice(0, 8000),
    },
    lead: {
      full_name: input.lead.fullName,
      job_title: input.lead.jobTitle ?? null,
      company_name: input.lead.companyName ?? null,
      industry: input.lead.industry ?? null,
      is_demo: input.lead.isDemo,
    },
    business: input.business
      ? {
          name: input.business.name,
          description: input.business.description ?? null,
          value_propositions: input.business.valuePropositions ?? [],
        }
      : null,
  };
}

const SYSTEM_PROMPT = [
  "You are drafting a reply for a human salesperson to review before sending.",
  "Use ONLY facts present in the supplied JSON context and the inbound message.",
  "Never invent a person, title, company fact, email address, phone number, metric, customer, event, price, or availability.",
  "Do not promise a meeting time that was not supplied. Ask the prospect for their availability instead.",
  "Do not claim the sender read a website or document unless the context explicitly contains that source.",
  "Keep the body plain text, concise, and free of markdown.",
  "Return JSON only with exactly two string keys: subject and body.",
].join(" ");

export function buildReplyPrompt(input: ReplyDraftRequest): {
  system: string;
  prompt: string;
} {
  return {
    system: SYSTEM_PROMPT,
    prompt: [
      "Write a reply to the inbound message using the classification and context.",
      `Context: ${JSON.stringify(buildContext(input))}`,
      "If a fact is missing, omit it instead of guessing.",
    ].join("\n"),
  };
}

export function parseReplyOutput(
  text: string,
): { subject: string; body: string } | null {
  const parsed = parseJsonObject(text);
  if (
    parsed &&
    typeof parsed.subject === "string" &&
    typeof parsed.body === "string"
  ) {
    const subject = sanitizeSubject(parsed.subject);
    const body = sanitizeBody(parsed.body);
    if (subject && body) return { subject, body };
  }

  const match = text.match(/^\s*subject\s*:\s*(.+)\r?\n([\s\S]+)$/i);
  if (match) {
    const subject = sanitizeSubject(match[1]);
    const body = sanitizeBody(match[2]);
    if (subject && body) return { subject, body };
  }
  return null;
}

export async function generateReplyDraft(
  input: ReplyDraftRequest & {
    ai: AIProvider;
    isDemoAi?: boolean;
    env?: Record<string, string | undefined>;
  },
): Promise<ReplyDraft> {
  const providerName = (input.ai as { provider?: string }).provider ?? "unknown";
  if (
    input.isDemoAi ||
    providerName === "demo" ||
    isDemoProviderMode(input.env ?? process.env)
  ) {
    return buildDemoReply(input);
  }

  const { system, prompt } = buildReplyPrompt(input);
  const completion = await input.ai.complete({
    system,
    prompt,
    json: true,
    temperature: 0.4,
  });
  const parsed = parseReplyOutput(completion.text);
  if (!parsed) {
    throw new Error("AI provider did not return a usable reply draft");
  }

  return {
    subject: parsed.subject,
    body: parsed.body,
    provider: completion.provider,
    model: completion.model,
    isDemo: false,
    source: `ai:${completion.provider}`,
  };
}
