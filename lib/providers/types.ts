/**
 * Server-only provider contracts for Leadstar.
 *
 * Every adapter must preserve provenance (`source`, `provider`, `isDemo`) so
 * callers can distinguish synthetic demo records from real provider data.
 * Nothing in this module is safe to import from client code: keys are read Only
 * by the server-side adapters, never passed through these interfaces.
 */

export type FetchLike = typeof globalThis.fetch;

export type ProviderPage<T> = {
  items: T[];
  nextCursor: string | null;
  total: number;
  provider: string;
  isDemo: boolean;
};

export type AICompletionInput = {
  system?: string;
  prompt: string;
  model?: string;
  temperature?: number;
  json?: boolean;
};

export type AICompletionResult = {
  text: string;
  usage: { inputTokens: number; outputTokens: number };
  provider: string;
  model: string;
};

/** Text generation. Implementations must not invent facts about prospects. */
export interface AIProvider {
  complete(input: AICompletionInput): Promise<AICompletionResult>;
}

export type CompanySearchInput = {
  orgId: string;
  keywords?: string[];
  industries?: string[];
  countries?: string[];
  city?: string;
  employeeMin?: number;
  employeeMax?: number;
  jobTitles?: string[];
  seniority?: string | string[];
  page?: number;
  cursor?: string | null;
  limit?: number;
};

export type CompanyRecord = {
  id: string;
  name: string;
  domain: string;
  website?: string;
  industry?: string;
  country?: string;
  city?: string;
  employeeCount?: number;
  description?: string;
  /** Identifies the upstream provider or dataset that produced the record. */
  source: string;
  isDemo: boolean;
};

export type DecisionMakerSearchInput = CompanySearchInput & {
  companyIds?: string[];
};

export type ContactRecord = {
  id: string;
  firstName: string;
  lastName: string;
  jobTitle?: string;
  seniority?: string;
  companyId?: string;
  companyName?: string;
  companyDomain?: string;
  email?: string | null;
  linkedInUrl?: string;
  source: string;
  isDemo: boolean;
};

export interface ProspectDataProvider {
  searchCompanies(input: CompanySearchInput): Promise<ProviderPage<CompanyRecord>>;
  searchDecisionMakers(
    input: DecisionMakerSearchInput,
  ): Promise<ProviderPage<ContactRecord>>;
}

export type EmailEnrichmentResult = {
  email: string | null;
  source: string;
  isDemo: boolean;
  costUnits: number;
};

export type CompanyEnrichmentResult = {
  company: Partial<CompanyRecord>;
  source: string;
  isDemo: boolean;
  costUnits: number;
};

export interface EnrichmentProvider {
  findEmail(input: {
    orgId: string;
    contact: ContactRecord;
  }): Promise<EmailEnrichmentResult>;
  enrichCompany(input: {
    orgId: string;
    company: CompanyRecord;
  }): Promise<CompanyEnrichmentResult>;
}

export type EmailVerificationStatus =
  | "verified"
  | "risky"
  | "invalid"
  | "unknown";

export type EmailVerificationResult = {
  status: EmailVerificationStatus;
  source: string;
  isDemo: boolean;
  costUnits: number;
};

export interface EmailVerificationProvider {
  verify(input: { email: string }): Promise<EmailVerificationResult>;
}

export type EmailSendInput = {
  orgId: string;
  to: string;
  subject: string;
  text?: string;
  html?: string;
  from?: string;
  replyTo?: string;
  idempotencyKey?: string;
  metadata?: Record<string, string>;
};

export type ScheduledEmailSendInput = EmailSendInput & {
  /** ISO-8601 timestamp; scheduling is a provider request, not a promise of delivery. */
  scheduledAt: string;
};

/**
 * A provider message id is only an acknowledgement from the provider. It is
 * never a guarantee that a message reached a mailbox or the inbox.
 */
export type EmailProviderMessage = {
  messageId: string;
  status: "queued" | "scheduled" | "sent" | "unknown";
  provider: string;
  isDemo: boolean;
  scheduledAt?: string | null;
};

export type EmailDeliveryStatus = {
  messageId: string;
  status:
    | "queued"
    | "scheduled"
    | "sent"
    | "delivered"
    | "bounced"
    | "complained"
    | "failed"
    | "unknown";
  provider: string;
  isDemo: boolean;
  occurredAt?: string | null;
};

export type EmailDeliveryEvent = {
  id: string;
  messageId: string;
  email: string;
  reason: string | null;
  occurredAt: string;
  source: string;
  provider: string;
  isDemo: boolean;
};

export type DeliveryEventQuery = {
  orgId: string;
  messageId?: string;
  since?: string;
  cursor?: string | null;
  limit?: number;
};

export interface EmailProvider {
  send(input: EmailSendInput): Promise<EmailProviderMessage>;
  schedule(input: ScheduledEmailSendInput): Promise<EmailProviderMessage>;
  getDeliveryStatus(input: {
    orgId: string;
    messageId: string;
  }): Promise<EmailDeliveryStatus>;
  getBounceEvents(input: DeliveryEventQuery): Promise<ProviderPage<EmailDeliveryEvent>>;
  getComplaintEvents(
    input: DeliveryEventQuery,
  ): Promise<ProviderPage<EmailDeliveryEvent>>;
}

export type CalendarAvailabilityInput = {
  orgId: string;
  participants: string[];
  from: string;
  to: string;
  durationMinutes?: number;
  timeZone?: string;
};

export type CalendarSlot = {
  start: string;
  end: string;
  timeZone: string;
  source: string;
  isDemo: boolean;
};

export type CalendarAvailabilityResult = {
  slots: CalendarSlot[];
  provider: string;
  isDemo: boolean;
};

export type CalendarEventInput = {
  orgId: string;
  /** Explicit confirmation intent. Without it no booking is attempted. */
  confirm: boolean;
  title: string;
  start: string;
  end: string;
  timeZone?: string;
  participants: string[];
  idempotencyKey?: string;
};

export type CalendarEventResult = {
  eventId: string;
  /**
   * `confirmed` is true only when the provider itself confirmed the booking.
   * Demo providers always return false.
   */
  confirmed: boolean;
  status: "pending" | "confirmed";
  provider: string;
  isDemo: boolean;
  confirmationRequired: boolean;
};

export interface CalendarProvider {
  getAvailability(
    input: CalendarAvailabilityInput,
  ): Promise<CalendarAvailabilityResult>;
  createEvent(input: CalendarEventInput): Promise<CalendarEventResult>;
  rescheduleEvent(input: {
    orgId: string;
    eventId: string;
    confirm: boolean;
    start: string;
    end: string;
    timeZone?: string;
  }): Promise<CalendarEventResult>;
  cancelEvent(input: {
    orgId: string;
    eventId: string;
    confirm: boolean;
    reason?: string;
  }): Promise<{
    eventId: string;
    status: "cancelled";
    confirmed: boolean;
    provider: string;
    isDemo: boolean;
  }>;
}

export type PaymentInitializeInput = {
  orgId: string;
  email: string;
  amount: number;
  currency: string;
  reference: string;
  callbackUrl?: string;
  metadata?: Record<string, string>;
};

export type PaymentInitializeResult = {
  authorizationUrl: string;
  reference: string;
  accessCode: string | null;
  provider: string;
  isDemo: boolean;
};

export type PaymentStatus = "success" | "pending" | "failed" | "reversed";

export type PaymentVerificationResult = {
  reference: string;
  status: PaymentStatus;
  amount: number;
  currency: string;
  paidAt: string | null;
  provider: string;
  isDemo: boolean;
};

export type PaymentWebhookResult = PaymentVerificationResult & {
  event: string;
  verified: true;
};

export interface PaymentProvider {
  initialize(input: PaymentInitializeInput): Promise<PaymentInitializeResult>;
  verify(input: { orgId: string; reference: string }): Promise<PaymentVerificationResult>;
  /** Must reject invalid signatures before exposing any event payload. */
  verifyWebhook(
    rawBody: string | Buffer,
    signature: string | string[] | undefined,
  ): Promise<PaymentWebhookResult>;
}

export type ProviderKind =
  | "ai"
  | "prospectData"
  | "enrichment"
  | "emailVerification"
  | "email"
  | "calendar"
  | "payment";

export interface ProviderMap {
  ai: AIProvider;
  prospectData: ProspectDataProvider;
  enrichment: EnrichmentProvider;
  emailVerification: EmailVerificationProvider;
  email: EmailProvider;
  calendar: CalendarProvider;
  payment: PaymentProvider;
}

export type ProviderFor<K extends ProviderKind> = ProviderMap[K];
