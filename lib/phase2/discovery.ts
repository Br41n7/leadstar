import type {
  CompanyRecord,
  CompanySearchInput,
  ContactRecord,
} from "../providers/types";
import { asNumber, asObject, asStringArray } from "./json";

export type DiscoveryFilters = {
  keywords?: string[] | null;
  industries?: string[] | null;
  countries?: string[] | null;
  city?: string | null;
  employeeMin?: number | null;
  employeeMax?: number | null;
  jobTitles?: string[] | null;
  seniority?: string | null;
  limit?: number | null;
};

function uniqueStrings(values: string[]): string[] {
  return [...new Set(values.map((value) => value.trim()).filter(Boolean))];
}

export function criteriaToFilters(criteria: unknown): DiscoveryFilters {
  const root = asObject(criteria);
  const firmographics = asObject(root.firmographics);
  const company = asObject(root.company);

  const employeeMin =
    asNumber(root.employee_min) ??
    asNumber(firmographics.employee_min) ??
    asNumber(company.employee_min);
  const employeeMax =
    asNumber(root.employee_max) ??
    asNumber(firmographics.employee_max) ??
    asNumber(company.employee_max);

  return {
    keywords: uniqueStrings([
      ...asStringArray(root.keywords),
      ...asStringArray(root.signals),
    ]),
    industries: uniqueStrings([
      ...asStringArray(root.industries),
      ...asStringArray(firmographics.industries),
      ...asStringArray(company.industries),
    ]),
    countries: uniqueStrings([
      ...asStringArray(root.countries),
      ...asStringArray(root.regions),
      ...asStringArray(firmographics.countries),
      ...asStringArray(firmographics.regions),
      ...asStringArray(company.countries),
      ...asStringArray(company.regions),
    ]),
    city:
      typeof root.city === "string"
        ? root.city
        : typeof firmographics.city === "string"
          ? firmographics.city
          : null,
    employeeMin,
    employeeMax,
    jobTitles: uniqueStrings([
      ...asStringArray(root.job_titles),
      ...asStringArray(root.jobTitles),
    ]),
    seniority:
      typeof root.seniority === "string"
        ? root.seniority
        : typeof company.seniority === "string"
          ? company.seniority
          : null,
  };
}

function mergeFilters(
  primary: string[] | null | undefined,
  secondary: string[] | null | undefined,
) {
  return uniqueStrings([...(primary ?? []), ...(secondary ?? [])]);
}

export function buildCompanySearchInput(input: {
  orgId: string;
  filters: DiscoveryFilters;
  icpCriteria?: unknown;
  profileRegions?: unknown;
}): CompanySearchInput {
  const icpFilters = criteriaToFilters(input.icpCriteria);
  const profileRegions = asStringArray(input.profileRegions);
  const filters = input.filters;

  return {
    orgId: input.orgId,
    keywords: mergeFilters(filters.keywords ?? undefined, icpFilters.keywords),
    industries: mergeFilters(filters.industries ?? undefined, icpFilters.industries),
    countries: mergeFilters(
      filters.countries ?? undefined,
      mergeFilters(icpFilters.countries, profileRegions),
    ),
    city: filters.city ?? icpFilters.city ?? undefined,
    employeeMin: filters.employeeMin ?? icpFilters.employeeMin ?? undefined,
    employeeMax: filters.employeeMax ?? icpFilters.employeeMax ?? undefined,
    jobTitles: mergeFilters(filters.jobTitles ?? undefined, icpFilters.jobTitles),
    seniority: filters.seniority ?? icpFilters.seniority ?? undefined,
    limit: Math.max(1, Math.min(filters.limit ?? 25, 100)),
  };
}

function matchesAny(haystack: string, needles: string[]): boolean {
  if (needles.length === 0) return false;
  const value = haystack.toLowerCase();
  return needles.some((needle) => value.includes(needle.trim().toLowerCase()));
}

/** Heuristic fit only. It is not a claim from a data provider. */
export function scoreLead(input: {
  contact: ContactRecord;
  company: CompanyRecord | null;
  filters: CompanySearchInput;
}): number {
  const { contact, company, filters } = input;
  let score = 10;

  const industryText = [company?.industry, company?.description].filter(Boolean).join(" ");
  if (matchesAny(industryText, filters.industries ?? [])) score += 25;

  const locationText = [company?.country, company?.city].filter(Boolean).join(" ");
  if (matchesAny(locationText, filters.countries ?? [])) score += 15;
  if (filters.city && matchesAny(locationText, [filters.city])) score += 10;

  const employees = company?.employeeCount;
  if (
    typeof employees === "number" &&
    (filters.employeeMin === undefined || employees >= filters.employeeMin) &&
    (filters.employeeMax === undefined || employees <= filters.employeeMax)
  ) {
    score += 15;
  }

  const titleText = [contact.jobTitle, contact.seniority].filter(Boolean).join(" ");
  if (matchesAny(titleText, filters.jobTitles ?? [])) score += 15;
  const seniorities = Array.isArray(filters.seniority)
    ? filters.seniority
    : filters.seniority
      ? [filters.seniority]
      : [];
  if (matchesAny(titleText, seniorities)) score += 10;

  if (contact.email) score += 10;

  return Math.max(0, Math.min(100, score));
}

export function isSyntheticEmail(email: string | null | undefined): boolean {
  return Boolean(email && /@[a-z0-9.-]+\.(example|test|invalid)$/i.test(email));
}
