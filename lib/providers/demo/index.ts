export { DemoAiProvider } from "./ai";
export { DemoCalendarProvider } from "./calendar";
export {
  DEMO_PROVIDER,
  DEMO_SOURCE,
  demoCompanies,
  demoContacts,
  demoPage,
} from "./data";
export {
  DemoEnrichmentProvider,
  demoEnrichmentId,
} from "./enrichment";
export {
  DemoEmailProvider,
  demoEmailOutbox,
  resetDemoOutbox,
} from "./email";
export { DemoEmailVerificationProvider } from "./email-verification";
export { DemoPaymentProvider } from "./payment";
export { DemoProspectDataProvider } from "./prospect-data";

import { DemoAiProvider } from "./ai";
import { DemoCalendarProvider } from "./calendar";
import { DemoEmailProvider } from "./email";
import { DemoEmailVerificationProvider } from "./email-verification";
import { DemoPaymentProvider } from "./payment";
import { DemoEnrichmentProvider } from "./enrichment";
import { DemoProspectDataProvider } from "./prospect-data";
import type { ProviderMap } from "../types";

/** All demo adapters, kept behind server-side flags by the registry. */
export const demoProviders: ProviderMap = {
  ai: new DemoAiProvider(),
  prospectData: new DemoProspectDataProvider(),
  enrichment: new DemoEnrichmentProvider(),
  emailVerification: new DemoEmailVerificationProvider(),
  email: new DemoEmailProvider(),
  calendar: new DemoCalendarProvider(),
  payment: new DemoPaymentProvider(),
};
