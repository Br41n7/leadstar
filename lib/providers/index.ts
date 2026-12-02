import { getAiProvider, type AiResolutionOptions } from "./ai";
import { GoogleCalendarProvider } from "./calendar/google";
import { demoProviders } from "./demo";
import { ProviderNotConfiguredError, ProviderNotImplementedError } from "./errors";
import { SesEmailProvider } from "./email/ses";
import { PaystackProvider } from "./payments/paystack";
import type { FetchLike, ProviderFor, ProviderKind } from "./types";

export { ProviderNotConfiguredError, ProviderNotImplementedError } from "./errors";
export { getAiProvider } from "./ai";
export * from "./types";

type EnvRecord = Record<string, string | undefined>;

export type GetProviderOptions = AiResolutionOptions & {
  env?: EnvRecord;
  fetchImpl?: FetchLike;
};

/** Demo mode is opt-in via LEADSTAR_DEMO_MODE and on by default outside production. */
export function isDemoProviderMode(env: EnvRecord = process.env): boolean {
  return (
    (env.LEADSTAR_DEMO_MODE ?? "").trim().toLowerCase() === "true" ||
    env.NODE_ENV !== "production"
  );
}

function useDemoProvider(
  env: EnvRecord,
  providerFlag: string,
  keyName: string,
): boolean {
  const flag = (env[providerFlag] ?? "").trim().toLowerCase();
  return flag === "demo" || isDemoProviderMode(env) || !env[keyName];
}

/**
 * Server-only provider registry. Real credentials never leave this module;
 * adapters receive them explicitly and never expose them through results.
 */
export function getProvider<K extends ProviderKind>(
  kind: K,
  options: GetProviderOptions = {},
): ProviderFor<K> {
  const env = options.env ?? process.env;

  switch (kind) {
    case "ai":
      if (isDemoProviderMode(env)) return demoProviders.ai as ProviderFor<K>;
      return getAiProvider(options) as ProviderFor<K>;

    case "prospectData":
      if (
        useDemoProvider(env, "PROSPECT_DATA_PROVIDER", "PROSPECT_DATA_API_KEY")
      ) {
        return demoProviders.prospectData as ProviderFor<K>;
      }
      throw new ProviderNotImplementedError(
        env.PROSPECT_DATA_PROVIDER ?? "prospect-data",
        "searchCompanies/searchDecisionMakers",
      );

    case "enrichment":
      if (useDemoProvider(env, "ENRICHMENT_PROVIDER", "ENRICHMENT_API_KEY")) {
        return demoProviders.enrichment as ProviderFor<K>;
      }
      throw new ProviderNotImplementedError(
        env.ENRICHMENT_PROVIDER ?? "enrichment",
        "findEmail/enrichCompany",
      );

    case "emailVerification":
      if (
        useDemoProvider(
          env,
          "EMAIL_VERIFICATION_PROVIDER",
          "EMAIL_VERIFICATION_API_KEY",
        )
      ) {
        return demoProviders.emailVerification as ProviderFor<K>;
      }
      throw new ProviderNotImplementedError(
        env.EMAIL_VERIFICATION_PROVIDER ?? "email-verification",
        "verify",
      );

    case "email":
      if (useDemoProvider(env, "EMAIL_PROVIDER", "EMAIL_API_KEY")) {
        return demoProviders.email as ProviderFor<K>;
      }
      return new SesEmailProvider() as unknown as ProviderFor<K>;

    case "calendar":
      if (
        useDemoProvider(env, "CALENDAR_PROVIDER", "GOOGLE_CLIENT_ID") ||
        (env.CALENDAR_PROVIDER ?? "demo").trim().toLowerCase() === "demo"
      ) {
        return demoProviders.calendar as ProviderFor<K>;
      }
      return new GoogleCalendarProvider() as unknown as ProviderFor<K>;

    case "payment": {
      const flag = (env.PAYMENT_PROVIDER ?? "").trim().toLowerCase();
      if (flag === "demo" || isDemoProviderMode(env)) {
        return demoProviders.payment as ProviderFor<K>;
      }
      if (!env.PAYSTACK_SECRET_KEY) {
        throw new ProviderNotConfiguredError(
          "paystack",
          "PAYSTACK_SECRET_KEY is not configured",
        );
      }
      return new PaystackProvider({
        secretKey: env.PAYSTACK_SECRET_KEY,
        webhookSecret: env.PAYSTACK_WEBHOOK_SECRET,
        fetchImpl: options.fetchImpl,
      }) as unknown as ProviderFor<K>;
    }

    default: {
      const exhaustive: never = kind;
      throw new ProviderNotConfiguredError(String(exhaustive), "Unknown provider kind");
    }
  }
}
