import type {
  EmailVerificationProvider,
  EmailVerificationResult,
} from "../types";
import { DEMO_SOURCE } from "./data";

/**
 * Demo verification never claims a real mailbox was checked. `.example`
 * addresses remain unknown; malformed strings are rejected locally.
 */
export class DemoEmailVerificationProvider implements EmailVerificationProvider {
  async verify(input: { email: string }): Promise<EmailVerificationResult> {
    const email = input.email.trim().toLowerCase();
    const status = /^[^\s@]+@[a-z0-9-]+\.example$/i.test(email)
      ? "unknown"
      : "invalid";
    return {
      status,
      source: DEMO_SOURCE,
      isDemo: true,
      costUnits: 0,
    };
  }
}
