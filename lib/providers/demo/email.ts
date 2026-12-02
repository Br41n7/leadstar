import type {
  DeliveryEventQuery,
  EmailDeliveryEvent,
  EmailDeliveryStatus,
  EmailProvider,
  EmailProviderMessage,
  EmailSendInput,
  ProviderPage,
  ScheduledEmailSendInput,
} from "../types";
import { DEMO_PROVIDER, DEMO_SOURCE, DEMO_TIMESTAMP } from "./data";

export type DemoOutboxMessage = {
  id: string;
  orgId: string;
  to: string;
  from: string;
  subject: string;
  text?: string;
  html?: string;
  scheduledAt: string | null;
  status: "queued" | "scheduled";
  createdAt: string;
  provider: typeof DEMO_PROVIDER;
  isDemo: true;
};

/**
 * In-memory demo outbox. Nothing is actually transmitted. Exported for tests
 * and local inspection only; never expose it from a server action or route.
 */
export const demoEmailOutbox: DemoOutboxMessage[] = [];

let sequence = 0;

/** Clears the outbox and resets id sequencing for deterministic tests. */
export function resetDemoOutbox(): void {
  demoEmailOutbox.length = 0;
  sequence = 0;
}

function nextMessageId(): string {
  sequence += 1;
  return `demo_msg_${String(sequence).padStart(6, "0")}`;
}

function emptyPage<T>(input: DeliveryEventQuery): ProviderPage<T> {
  return {
    items: [],
    nextCursor: null,
    total: 0,
    provider: DEMO_PROVIDER,
    isDemo: true,
  };
}

/**
 * Demo email adapter: records messages in `demoEmailOutbox` and never claims
 * inbox placement or real delivery.
 */
export class DemoEmailProvider implements EmailProvider {
  async send(input: EmailSendInput): Promise<EmailProviderMessage> {
    const message: DemoOutboxMessage = {
      id: nextMessageId(),
      orgId: input.orgId,
      to: input.to,
      from: input.from ?? "demo-sender@example.com",
      subject: input.subject,
      text: input.text,
      html: input.html,
      scheduledAt: null,
      status: "queued",
      createdAt: DEMO_TIMESTAMP,
      provider: DEMO_PROVIDER,
      isDemo: true,
    };
    demoEmailOutbox.push(message);
    return {
      messageId: message.id,
      status: "queued",
      provider: DEMO_PROVIDER,
      isDemo: true,
      scheduledAt: null,
    };
  }

  async schedule(input: ScheduledEmailSendInput): Promise<EmailProviderMessage> {
    const message: DemoOutboxMessage = {
      id: nextMessageId(),
      orgId: input.orgId,
      to: input.to,
      from: input.from ?? "demo-sender@example.com",
      subject: input.subject,
      text: input.text,
      html: input.html,
      scheduledAt: input.scheduledAt,
      status: "scheduled",
      createdAt: DEMO_TIMESTAMP,
      provider: DEMO_PROVIDER,
      isDemo: true,
    };
    demoEmailOutbox.push(message);
    return {
      messageId: message.id,
      status: "scheduled",
      provider: DEMO_PROVIDER,
      isDemo: true,
      scheduledAt: input.scheduledAt,
    };
  }

  async getDeliveryStatus(input: {
    orgId: string;
    messageId: string;
  }): Promise<EmailDeliveryStatus> {
    const found = demoEmailOutbox.find(
      (message) => message.id === input.messageId && message.orgId === input.orgId,
    );
    return {
      messageId: input.messageId,
      status: found?.status ?? "unknown",
      provider: DEMO_PROVIDER,
      isDemo: true,
      occurredAt: found?.createdAt ?? null,
    };
  }

  async getBounceEvents(
    input: DeliveryEventQuery,
  ): Promise<ProviderPage<EmailDeliveryEvent>> {
    return emptyPage<EmailDeliveryEvent>(input);
  }

  async getComplaintEvents(
    input: DeliveryEventQuery,
  ): Promise<ProviderPage<EmailDeliveryEvent>> {
    return emptyPage<EmailDeliveryEvent>(input);
  }
}
