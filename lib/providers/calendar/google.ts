import { ProviderNotConfiguredError, ProviderNotImplementedError } from "../errors";
import type {
  CalendarAvailabilityInput,
  CalendarAvailabilityResult,
  CalendarEventInput,
  CalendarEventResult,
  CalendarProvider,
} from "../types";

type GoogleCalendarOptions = {
  clientId?: string;
  clientSecret?: string;
};

/**
 * Google Calendar adapter placeholder. OAuth credentials are server-only.
 * No booking is ever reported as confirmed until a real provider confirms it.
 */
export class GoogleCalendarProvider implements CalendarProvider {
  private readonly clientId: string;
  private readonly clientSecret: string;

  constructor(options: GoogleCalendarOptions = {}) {
    this.clientId = options.clientId ?? process.env.GOOGLE_CLIENT_ID ?? "";
    this.clientSecret = options.clientSecret ?? process.env.GOOGLE_CLIENT_SECRET ?? "";
  }

  private unavailable(capability: string): never {
    if (!this.clientId || !this.clientSecret) {
      throw new ProviderNotConfiguredError(
        "google-calendar",
        `Google Calendar ${capability} requires GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET`,
      );
    }
    throw new ProviderNotImplementedError("google-calendar", capability);
  }

  async getAvailability(
    _input: CalendarAvailabilityInput,
  ): Promise<CalendarAvailabilityResult> {
    return this.unavailable("getAvailability");
  }

  async createEvent(_input: CalendarEventInput): Promise<CalendarEventResult> {
    return this.unavailable("createEvent");
  }

  async rescheduleEvent(_input: {
    orgId: string;
    eventId: string;
    confirm: boolean;
    start: string;
    end: string;
    timeZone?: string;
  }): Promise<CalendarEventResult> {
    return this.unavailable("rescheduleEvent");
  }

  async cancelEvent(_input: {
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
  }> {
    return this.unavailable("cancelEvent");
  }
}
