import type {
  CompanyEnrichmentResult,
  ContactRecord,
  EmailEnrichmentResult,
  EnrichmentProvider,
} from "../types";
import { DEMO_SOURCE, demoCompanies, stableHash } from "./data";

/**
 * Demo enrichment never guesses a real address. It only returns the address
 * already attached to a synthetic demo contact, if it uses a `.example` domain.
 */
export class DemoEnrichmentProvider implements EnrichmentProvider {
  async findEmail(input: {
    orgId: string;
    contact: ContactRecord;
  }): Promise<EmailEnrichmentResult> {
    const email = input.contact.email ?? null;
    const isSynthetic = Boolean(email && /@[a-z0-9-]+\.example$/i.test(email));
    return {
      email: isSynthetic ? email : null,
      source: DEMO_SOURCE,
      isDemo: true,
      costUnits: 0,
    };
  }

  async enrichCompany(input: {
    orgId: string;
    company: { id?: string; domain?: string; name?: string };
  }): Promise<CompanyEnrichmentResult> {
    const match = demoCompanies.find(
      (company) =>
        company.id === input.company.id ||
        company.domain.toLowerCase() === (input.company.domain ?? "").toLowerCase(),
    );
    if (!match) {
      return {
        company: {},
        source: DEMO_SOURCE,
        isDemo: true,
        costUnits: 0,
      };
    }
    return {
      company: {
        id: match.id,
        name: match.name,
        domain: match.domain,
        industry: match.industry,
        employeeCount: match.employeeCount,
        source: DEMO_SOURCE,
        isDemo: true,
      },
      source: DEMO_SOURCE,
      isDemo: true,
      costUnits: 0,
    };
  }
}

/** Exposed so demo adapters can derive deterministic ids without randomness. */
export function demoEnrichmentId(value: string): string {
  return `demo_enrich_${stableHash(value)}`;
}
