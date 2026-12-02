import type {
  CompanySearchInput,
  DecisionMakerSearchInput,
  ProspectDataProvider,
} from "../types";
import { findDemoCompanies, findDemoContacts } from "./data";

/** Deterministic, fully synthetic prospect search. No real records are returned. */
export class DemoProspectDataProvider implements ProspectDataProvider {
  async searchCompanies(input: CompanySearchInput) {
    return findDemoCompanies(input);
  }

  async searchDecisionMakers(input: DecisionMakerSearchInput) {
    return findDemoContacts(input);
  }
}
