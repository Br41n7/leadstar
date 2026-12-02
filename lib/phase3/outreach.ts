import { isDemoProviderMode } from "../providers";
import type { AIProvider } from "../providers/types";
import { parseJsonObject } from "../phase2/json";

export const OUTREACH_PURPOSES = ["intro", "follow_up"] as const;
export type OutreachPurpose = (typeof OUTREACH_PURPOSES)[number];

export const OUTREACH_TONES = [
  "professional",
  "friendly",
  "direct",
  "consultative",
] as const;
export type OutreachTone = (typeof OUTREACH_TONES)[number];

export const OUTREACH_CHANNELS = ["email"] as const;
export type OutreachChannel = (typeof OUTREACH_CHANNELS)[number];

export type OutreachLeadContext = {
  fullName: string;
  firstName?: string | null;
  jobTitle?: string | null;
  companyName?: string | null;
  industry?: string | null;
  country?: string | null;
  city?: string | null;
  email?: string | null;
  emailVerified?: boolean;
  /** Only include a research summary when a source was actually retrieved. */
  contextSummary?: string | null;
  isDemo: boolean;
};

export type OutreachBusinessContext = {
  name: string;
  description?: string | null;
  productsServices?: string[];
  valuePropositions?: string[];
};

export type OutreachDraftRequest = {
  lead: OutreachLeadContext;
  business?: OutreachBusinessContext | null;
  channel: OutreachChannel;
  purpose: OutreachPurpose;
  tone: OutreachTone;
  instructions?: string | null;
};

export type OutreachDraft = {
  subject: string;
  body: string;
  provider: string;
  model: string;
  isDemo: boolean;
  source: string;
};

export type RewriteOutreachRequest = OutreachDraftRequest & {
  originalSubject: string;
  originalBody: string;
};

const DEMO_SUBJECT_PREFIX = "Demo draft — ";
const DEMO_NOTICE =
  "SYNTHETIC DEMO DRAFT — generated from stored fields only; no claim is made about a real person or company.";

export function sanitizeSubject(value: unknown): string {
  return String(value ?? "")
    .replace(/[\r\n\t]+/g, " ")
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .replace(/\s{2,}/g, " ")
    .trim()
    .slice(0, 200);
}

export function sanitizeBody(value: unknown): string {
  return String(value ?? "")
    .replace(/\u0000/g, "")
    .replace(/\r\n/g, "\n")
    .trim()
    .slice(0, 20_000);
}

function firstNameOf(lead: OutreachLeadContext): string {
  if (lead.firstName?.trim()) return lead.firstName.trim().slice(0, 80);
  return (lead.fullName.trim().split(/\s+/)[0] || "there").slice(0, 80);
}

function firstValueProp(business: OutreachBusinessContext | null | undefined): string | null {
  const value = business?.valuePropositions?.find((item) => item.trim());
  return value ? value.trim().slice(0, 240) : null;
}

function buildDemoDraft(input: OutreachDraftRequest): OutreachDraft {
  const { lead, business, purpose, tone } = input;
  const firstName = firstNameOf(lead);
  const company = lead.companyName?.trim() || "your team";
  const role = lead.jobTitle?.trim();
  const valueProp = firstValueProp(business);
  const subjectBase =
    purpose === "follow_up"
      ? `Following up with ${company}`
      : `A quick idea for ${company}`;
  const subject = sanitizeSubject(`${DEMO_SUBJECT_PREFIX}${subjectBase}`);

  const lines = [
    DEMO_NOTICE,
    "",
    `Hi ${firstName},`,
    "",
    role
      ? `I saw that you are listed as ${role} at ${company}.`
      : `I am reaching out about ${company}.`,
  ];
  if (business?.name) {
    lines.push(
      `I work with ${business.name}${valueProp ? `, where we focus on: ${valueProp}` : "."}`,
    );
  }
  if (lead.industry?.trim()) {
    lines.push(`Your team's ${lead.industry.trim()} context is the reason for this note.`);
  }
  if (lead.contextSummary?.trim()) {
    lines.push(`Stored context: ${lead.contextSummary.trim().slice(0, 400)}`);
  }
  lines.push(
    "",
    `Would a short ${tone} conversation next week be useful?`,
    "",
    "This is a synthetic demo draft. Edit it and add verified details before any real outreach.",
  );

  return {
    subject,
    body: sanitizeBody(lines.join("\n")),
    provider: "demo",
    model: "demo-outreach-v1",
    isDemo: true,
    source: "demo-synthetic",
  };
}

function buildContext(input: OutreachDraftRequest): Record<string, unknown> {
  return {
    channel: input.channel,
    purpose: input.purpose,
    tone: input.tone,
    instructions: input.instructions?.trim().slice(0, 2000) || null,
    lead: {
      full_name: input.lead.fullName,
      job_title: input.lead.jobTitle ?? null,
      company_name: input.lead.companyName ?? null,
      industry: input.lead.industry ?? null,
      country: input.lead.country ?? null,
      city: input.lead.city ?? null,
      business_email: input.lead.email ?? null,
      email_verified: Boolean(input.lead.emailVerified),
      stored_context: input.lead.contextSummary?.trim().slice(0, 1200) || null,
      is_demo: input.lead.isDemo,
    },
    business: input.business
      ? {
          name: input.business.name,
          description: input.business.description ?? null,
          products_services: input.business.productsServices ?? [],
          value_propositions: input.business.valuePropositions ?? [],
        }
      : null,
  };
}

const SYSTEM_PROMPT = [
  "You are drafting a B2B email for a human salesperson to review.",
  "Use ONLY facts present in the supplied JSON context.",
  "Never invent a person, title, company fact, email address, phone number, metric, customer, or event.",
  "Never claim to have read the prospect's website, social profile, or a document unless the context explicitly contains that source.",
  "Do not invent personal details or imply a prior relationship.",
  "The email is a draft. Do not promise delivery, pricing, discounts, or meetings that were not supplied.",
  "Keep the body plain text, concise, specific, and free of markdown.",
  "Return JSON only with exactly two string keys: subject and body.",
].join(" ");

export function buildOutreachPrompt(input: OutreachDraftRequest): {
  system: string;
  prompt: string;
} {
  return {
    system: SYSTEM_PROMPT,
    prompt: [
      "Write a first-touch or follow-up email from the supplied context.",
      `Context: ${JSON.stringify(buildContext(input))}`,
      "If a fact is missing, omit it instead of guessing.",
    ].join("\n"),
  };
}

export function parseDraftOutput(
  text: string,
): { subject: string; body: string } | null {
  const parsed = parseJsonObject(text);
  if (
    parsed &&
    typeof parsed.subject === "string" &&
    typeof parsed.body === "string"
  ) {
    return {
      subject: sanitizeSubject(parsed.subject),
      body: sanitizeBody(parsed.body),
    };
  }

  const match = text.match(/^\s*subject\s*:\s*(.+)\r?\n([\s\S]+)$/i);
  if (match) {
    return {
      subject: sanitizeSubject(match[1]),
      body: sanitizeBody(match[2]),
    };
  }
  return null;
}

export async function generateOutreachDraft(
  input: OutreachDraftRequest & {
    ai: AIProvider;
    isDemoAi?: boolean;
    env?: Record<string, string | undefined>;
  },
): Promise<OutreachDraft> {
  const providerName = (input.ai as { provider?: string }).provider ?? "unknown";
  if (
    input.isDemoAi ||
    providerName === "demo" ||
    isDemoProviderMode(input.env ?? process.env)
  ) {
    return buildDemoDraft(input);
  }

  const { system, prompt } = buildOutreachPrompt(input);
  const completion = await input.ai.complete({
    system,
    prompt,
    json: true,
    temperature: 0.4,
  });
  const parsed = parseDraftOutput(completion.text);
  if (!parsed || !parsed.subject || !parsed.body) {
    throw new Error("AI provider did not return a usable email draft");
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

export async function rewriteOutreachDraft(
  input: RewriteOutreachRequest & {
    ai: AIProvider;
    isDemoAi?: boolean;
    env?: Record<string, string | undefined>;
  },
): Promise<OutreachDraft> {
  const providerName = (input.ai as { provider?: string }).provider ?? "unknown";
  if (
    input.isDemoAi ||
    providerName === "demo" ||
    isDemoProviderMode(input.env ?? process.env)
  ) {
    return buildDemoDraft({ ...input, purpose: input.purpose });
  }

  const { system, prompt } = buildOutreachPrompt(input);
  const completion = await input.ai.complete({
    system,
    prompt: [
      prompt,
      `Original subject: ${JSON.stringify(input.originalSubject.slice(0, 200))}`,
      `Original body:\n${input.originalBody.slice(0, 8000)}`,
      "Rewrite the original draft using the requested tone and instructions.",
      "Preserve verified facts. Remove any detail the context does not support.",
    ].join("\n"),
    json: true,
    temperature: 0.5,
  });
  const parsed = parseDraftOutput(completion.text);
  if (!parsed || !parsed.subject || !parsed.body) {
    throw new Error("AI provider did not return a usable rewritten draft");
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

const TEMPLATE_TOKEN = /\{\{\s*([a-z_]+)\s*\}\}/gi;

export function renderTemplate(
  template: string,
  values: Record<string, string | null | undefined>,
): string {
  return template.replace(TEMPLATE_TOKEN, (_match, key: string) => {
    const value = values[key.toLowerCase()];
    return value ? String(value) : "";
  });
}

export function appendUnsubscribeFooter(
  body: string,
  unsubscribeUrl: string,
  isDemo: boolean,
): string {
  const trimmed = body.trimEnd();
  if (!unsubscribeUrl || trimmed.includes(unsubscribeUrl)) return trimmed;
  const note = isDemo
    ? "Demo record — this message was not transmitted to a real mailbox."
    : "You are receiving this business email because your address was listed publicly or you opted in. You can opt out at any time.";
  return `${trimmed}\n\n---\n${note}\nUnsubscribe: ${unsubscribeUrl}`;
}
