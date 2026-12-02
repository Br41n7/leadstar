import type {
  CalendarAvailabilityResult,
  CalendarAvailabilityInput,
  CalendarEventInput,
  CalendarEventResult,
  CalendarProvider,
} from "../types";
import { DEMO_PROVIDER, DEMO_SOURCE, stableHash } from "./data";

function requireConfirmation(confirm: boolean, action: string): void {
  if (confirm !== true) {
    throw new Error(
      `Explicit confirmation is required before a demo calendar can ${action}`,
    );
  }
}

/**
 * Demo calendar shows fictional availability and never confirms a booking:
 * `confirmed` is always false because no provider has confirmed the event.
 */
export class DemoCalendarProvider implements CalendarProvider {
  async getAvailability(
    input: CalendarAvailabilityInput,
  ): Promise<CalendarAvailabilityResult> {
    return {
      slots: [
        {
          start: "2020-01-02T10:00:00.000Z",
          end: "2020-01-02T10:30:00.000Z",
          timeZone: input.timeZone ?? "UTC",
          source: DEMO_SOURCE,
          isDemo: true,
        },
        {
          start: "2020-01-02T14:00:00.000Z",
          end: "2020-01-02T14:30:00.000Z",
          timeZone: input.timeZone ?? "UTC",
          source: DEMO_SOURCE,
          isDemo: true,
        },
      ],
      provider: DEMO_PROVIDER,
      isDemo: true,
    };
  }

  async createEvent(input: CalendarEventInput): Promise<CalendarEventResult> {
    requireConfirmation(input.confirm, "create an event");
    return {
      eventId: `demo_event_${stableHash(`${input.orgId}:${input.start}:${input.idempotencyKey ?? ""}`)}`,
      confirmed: false,
      status: "pending",
      provider: DEMO_PROVIDER,
      isDemo: true,
      confirmationRequired: true,
    };
  }

  async rescheduleEvent(input: {
    orgId: string;
    eventId: string;
    confirm: boolean;
    start: string;
    end: string;
    timeZone?: string;
  }): Promise<CalendarEventResult> {
    requireConfirmation(input.confirm, "reschedule an event");
    return {
      eventId: input.eventId,
      confirmed: false,
      status: "pending",
      provider: DEMO_PROVIDER,
      isDemo: true,
      confirmationRequired: true,
    };
  }

  async cancelEvent(input: {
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
    requireConfirmation(input.confirm, "cancel an event");
    return {
      eventId: input.eventId,
      status: "cancelled",
      confirmed: false,
      provider: DEMO_PROVIDER,
      isDemo: true,
    };
  }
}
