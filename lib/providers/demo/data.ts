/**
 * Deterministic, obviously synthetic demo data.
 *
 * All domains use the reserved `.example` TLD and all names are placeholders.
 * None of these records describe a real person, company, or contact point.
 */

import type {
  CompanyRecord,
  ContactRecord,
  DecisionMakerSearchInput,
  ProviderPage,
  CompanySearchInput,
} from "../types";

export const DEMO_SOURCE = "demo-synthetic";
export const DEMO_TIMESTAMP = "2020-01-01T00:00:00.000Z";
export const DEMO_PROVIDER = "demo";

export const demoCompanies: CompanyRecord[] = [
  {
    id: "demo_company_aster",
    name: "Aster Logistics Ltd",
    domain: "aster-logistics.example",
    website: "https://aster-logistics.example",
    industry: "Logistics",
    country: "Neverland",
    city: "Exampleville",
    employeeCount: 42,
    description: "Fictional freight broker used only for deterministic demos.",
    source: DEMO_SOURCE,
    isDemo: true,
  },
  {
    id: "demo_company_beacon",
    name: "Beacon Harbor Supply Co",
    domain: "beacon-harbor.example",
    website: "https://beacon-harbor.example",
    industry: "Wholesale",
    country: "Neverland",
    city: "Sample Bay",
    employeeCount: 85,
    description: "Fictional wholesale supplier used only for deterministic demos.",
    source: DEMO_SOURCE,
    isDemo: true,
  },
  {
    id: "demo_company_cedarloom",
    name: "Cedarloom Analytics Ltd",
    domain: "cedarloom.example",
    website: "https://cedarloom.example",
    industry: "Software",
    country: "Nowhere",
    city: "Exampleville",
    employeeCount: 120,
    description: "Fictional analytics vendor used only for deterministic demos.",
    source: DEMO_SOURCE,
    isDemo: true,
  },
  {
    id: "demo_company_dunewind",
    name: "Dunewind Robotics Inc",
    domain: "dunewind.example",
    website: "https://dunewind.example",
    industry: "Manufacturing",
    country: "Nowhere",
    city: "Mockton",
    employeeCount: 260,
    description: "Fictional robotics maker used only for deterministic demos.",
    source: DEMO_SOURCE,
    isDemo: true,
  },
];

type DemoContactSeed = Omit<
  ContactRecord,
  "source" | "isDemo" | "email" | "linkedInUrl"
>;

const contactSeeds: DemoContactSeed[] = [
  {
    id: "demo_contact_alpha",
    firstName: "Synthetic",
    lastName: "Contact A",
    jobTitle: "Demo Operations Lead",
    seniority: "senior",
    companyId: "demo_company_aster",
    companyName: "Aster Logistics Ltd",
    companyDomain: "aster-logistics.example",
  },
  {
    id: "demo_contact_bravo",
    firstName: "Synthetic",
    lastName: "Contact B",
    jobTitle: "Demo Procurement Manager",
    seniority: "manager",
    companyId: "demo_company_beacon",
    companyName: "Beacon Harbor Supply Co",
    companyDomain: "beacon-harbor.example",
  },
  {
    id: "demo_contact_charlie",
    firstName: "Placeholder",
    lastName: "Person C",
    jobTitle: "Demo Engineering Director",
    seniority: "director",
    companyId: "demo_company_cedarloom",
    companyName: "Cedarloom Analytics Ltd",
    companyDomain: "cedarloom.example",
  },
  {
    id: "demo_contact_delta",
    firstName: "Placeholder",
    lastName: "Person D",
    jobTitle: "Demo Plant Manager",
    seniority: "manager",
    companyId: "demo_company_dunewind",
    companyName: "Dunewind Robotics Inc",
    companyDomain: "dunewind.example",
  },
];

function demoEmailFor(seed: DemoContactSeed): string {
  const localPart = `${seed.firstName}.${seed.lastName}`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ".");
  return `${localPart}@${seed.companyDomain}`;
}

export const demoContacts: ContactRecord[] = contactSeeds.map((seed) => ({
  ...seed,
  email: demoEmailFor(seed),
  linkedInUrl: `https://linkedin.example/in/${seed.id}`,
  source: DEMO_SOURCE,
  isDemo: true,
}));

export function stableHash(value: string): string {
  // FNV-1a: deterministic across processes, unlike Math.random().
  let hash = 0x811c9dc5;
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

export function demoPage<T>(
  items: T[],
  input: { cursor?: string | null; page?: number; limit?: number },
  provider = DEMO_PROVIDER,
): ProviderPage<T> {
  const limit = Math.max(1, Math.min(input.limit ?? 10, 50));
  const cursorOffset = Number.parseInt(input.cursor ?? "", 10);
  const pageOffset =
    Number.isFinite(cursorOffset) && cursorOffset >= 0
      ? cursorOffset
      : Math.max(0, input.page ?? 0) * limit;
  const slice = items.slice(pageOffset, pageOffset + limit);
  const nextOffset = pageOffset + slice.length;
  return {
    items: slice,
    nextCursor:
      nextOffset < items.length && slice.length > 0 ? String(nextOffset) : null,
    total: items.length,
    provider,
    isDemo: true,
  };
}

function includesAny(haystack: string, needles?: string[]): boolean {
  if (!needles || needles.length === 0) return true;
  const lower = haystack.toLowerCase();
  return needles.some((needle) => lower.includes(needle.trim().toLowerCase()));
}

export function findDemoCompanies(
  input: CompanySearchInput,
): ProviderPage<CompanyRecord> {
  const items = demoCompanies.filter((company) => {
    const haystack = [company.name, company.industry, company.description, company.city, company.country]
      .filter(Boolean)
      .join(" ");
    return (
      includesAny(haystack, input.keywords) &&
      includesAny(company.industry ?? "", input.industries) &&
      includesAny(company.country ?? "", input.countries) &&
      (!input.city ||
        (company.city ?? "").toLowerCase().includes(input.city.toLowerCase())) &&
      (input.employeeMin === undefined ||
        (company.employeeCount ?? 0) >= input.employeeMin) &&
      (input.employeeMax === undefined ||
        (company.employeeCount ?? 0) <= input.employeeMax)
    );
  });
  return demoPage(items, input);
}

export function findDemoContacts(
  input: DecisionMakerSearchInput,
): ProviderPage<ContactRecord> {
  const companyById = new Map(demoCompanies.map((company) => [company.id, company]));
  const items = demoContacts.filter((contact) => {
    const company = companyById.get(contact.companyId ?? "");
    const haystack = [contact.jobTitle, contact.firstName, contact.lastName, company?.name]
      .filter(Boolean)
      .join(" ");
    return (
      includesAny(haystack, input.keywords) &&
      includesAny(contact.jobTitle ?? "", input.jobTitles) &&
      includesAny(contact.seniority ?? "", input.seniority ? [input.seniority].flat() : undefined) &&
      includesAny(company?.industry ?? "", input.industries) &&
      includesAny(company?.country ?? "", input.countries) &&
      (!input.city ||
        (company?.city ?? "").toLowerCase().includes(input.city.toLowerCase())) &&
      (!input.companyIds ||
        input.companyIds.length === 0 ||
        input.companyIds.includes(contact.companyId ?? ""))
    );
  });
  return demoPage(items, input);
}
