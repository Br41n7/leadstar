import { ProviderNotConfiguredError, ProviderNotImplementedError } from "../errors";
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

type SesOptions = {
  apiKey?: string;
  region?: string;
};

/**
 * Amazon SES / generic HTTP email adapter.
 *
 * Phase 1 deliberately does not fake delivery. Without credentials every call
 * throws ProviderNotConfiguredError; with credentials the transport is still a
 * later-phase capability and throws ProviderNotImplementedError.
 */
export class SesEmailProvider implements EmailProvider {
  private readonly apiKey: string;
  private readonly region: string;

  constructor(options: SesOptions = {}) {
    this.apiKey =
      options.apiKey ??
      process.env.EMAIL_API_KEY ??
      process.env.AWS_ACCESS_KEY_ID ??
      "";
    this.region = options.region ?? process.env.AWS_REGION ?? "";
  }

  private unavailable(capability: string): never {
    if (!this.apiKey) {
      throw new ProviderNotConfiguredError(
        "ses",
        `SES ${capability} requires EMAIL_API_KEY or AWS_ACCESS_KEY_ID`,
      );
    }
    throw new ProviderNotImplementedError("ses", capability);
  }

  async send(_input: EmailSendInput): Promise<EmailProviderMessage> {
    return this.unavailable("send");
  }

  async schedule(_input: ScheduledEmailSendInput): Promise<EmailProviderMessage> {
    return this.unavailable("schedule");
  }

  async getDeliveryStatus(_input: {
    orgId: string;
    messageId: string;
  }): Promise<EmailDeliveryStatus> {
    return this.unavailable("getDeliveryStatus");
  }

  async getBounceEvents(
    _input: DeliveryEventQuery,
  ): Promise<ProviderPage<EmailDeliveryEvent>> {
    return this.unavailable("getBounceEvents");
  }

  async getComplaintEvents(
    _input: DeliveryEventQuery,
  ): Promise<ProviderPage<EmailDeliveryEvent>> {
    return this.unavailable("getComplaintEvents");
  }
}
