import { logWarn } from "../../observability";
import { DemoAiProvider } from "../demo/ai";
import type { AICompletionInput, AICompletionResult, AIProvider, FetchLike } from "../types";
import { GeminiProvider } from "./gemini";
import { OpenAiProvider } from "./openai";

type EnvRecord = Record<string, string | undefined>;

export type AiProviderName = "demo" | "openai" | "gemini";

export type AiResolutionOptions = {
  env?: EnvRecord;
  fetchImpl?: FetchLike;
};

type ResolvedProvider = {
  name: AiProviderName;
  provider: AIProvider;
  configured: boolean;
};

function normalizeName(value: string | undefined): AiProviderName {
  const name = (value ?? "").trim().toLowerCase();
  return name === "openai" || name === "gemini" ? name : "demo";
}

function resolveProvider(
  name: AiProviderName,
  env: EnvRecord,
  fetchImpl: FetchLike | undefined,
): ResolvedProvider {
  if (name === "openai" && env.OPENAI_API_KEY) {
    return {
      name,
      provider: new OpenAiProvider({
        apiKey: env.OPENAI_API_KEY,
        model: env.LEADSTAR_AI_MODEL,
        fetchImpl,
      }),
      configured: true,
    };
  }
  if (name === "gemini" && env.GEMINI_API_KEY) {
    return {
      name,
      provider: new GeminiProvider({
        apiKey: env.GEMINI_API_KEY,
        model: env.LEADSTAR_AI_MODEL,
        fetchImpl,
      }),
      configured: true,
    };
  }
  return { name: "demo", provider: new DemoAiProvider(), configured: false };
}

/**
 * Wraps a primary provider with a fallback. Fallback order is exactly:
 * primary first, then configured fallback. Failures are logged without any
 * request payload or credential material.
 */
export class FallbackAiProvider implements AIProvider {
  constructor(
    private readonly primary: ResolvedProvider,
    private readonly fallback: ResolvedProvider,
  ) {}

  async complete(input: AICompletionInput): Promise<AICompletionResult> {
    try {
      return await this.primary.provider.complete(input);
    } catch (error) {
      logWarn("ai_provider_fallback", {
        from: this.primary.name,
        to: this.fallback.name,
        errorType: error instanceof Error ? error.name : typeof error,
      });
      return this.fallback.provider.complete(input);
    }
  }
}

/**
 * Resolves the AI provider from server env. With no configured key this
 * returns the deterministic demo adapter rather than making a network call.
 */
export function getAiProvider(options: AiResolutionOptions = {}): AIProvider {
  const env = options.env ?? process.env;
  const primaryName = normalizeName(env.LEADSTAR_AI_PROVIDER);
  const fallbackName = normalizeName(env.LEADSTAR_AI_FALLBACK_PROVIDER);
  const primary = resolveProvider(primaryName, env, options.fetchImpl);

  if (!primary.configured || primaryName === "demo") {
    return primary.provider;
  }

  // Retrying the same broken provider would be pointless.
  const fallback =
    fallbackName === primaryName
      ? { name: "demo" as const, provider: new DemoAiProvider(), configured: false }
      : resolveProvider(fallbackName, env, options.fetchImpl);

  if (!fallback.configured) return primary.provider;
  return new FallbackAiProvider(primary, fallback);
}

export { GeminiProvider, OpenAiProvider };
