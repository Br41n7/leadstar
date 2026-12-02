import type { AICompletionInput, AICompletionResult, AIProvider, FetchLike } from "../types";
import { ProviderNotConfiguredError } from "../errors";

type GeminiOptions = {
  apiKey?: string;
  model?: string;
  baseUrl?: string;
  fetchImpl?: FetchLike;
};

type GeminiResponse = {
  candidates?: Array<{
    content?: { parts?: Array<{ text?: string }> };
  }>;
  usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number };
  modelVersion?: string;
};

/** Google Gemini adapter. Keys are read server-side only and never logged. */
export class GeminiProvider implements AIProvider {
  private readonly apiKey: string;
  private readonly model: string;
  private readonly baseUrl: string;
  private readonly fetchFn: FetchLike;

  constructor(options: GeminiOptions = {}) {
    this.apiKey = options.apiKey ?? process.env.GEMINI_API_KEY ?? "";
    if (!this.apiKey) {
      throw new ProviderNotConfiguredError(
        "gemini",
        "GEMINI_API_KEY is not configured",
      );
    }
    this.model = options.model ?? process.env.LEADSTAR_AI_MODEL ?? "gemini-2.0-flash";
    this.baseUrl = (options.baseUrl ?? "https://generativelanguage.googleapis.com/v1beta").replace(/\/+$/, "");
    this.fetchFn = options.fetchImpl ?? globalThis.fetch;
  }

  async complete(input: AICompletionInput): Promise<AICompletionResult> {
    const model = input.model ?? this.model;
    const generationConfig: Record<string, unknown> = {};
    if (input.temperature !== undefined) generationConfig.temperature = input.temperature;
    if (input.json) generationConfig.responseMimeType = "application/json";

    const body: Record<string, unknown> = {
      contents: [{ role: "user", parts: [{ text: input.prompt }] }],
      generationConfig,
    };
    if (input.system) {
      body.systemInstruction = { parts: [{ text: input.system }] };
    }

    const url = `${this.baseUrl}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(this.apiKey)}`;
    const response = await this.fetchFn(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      // Do not include the URL: it carries the API key as a query parameter.
      throw new Error(`Gemini request failed with status ${response.status}`);
    }

    const payload = (await response.json()) as GeminiResponse;
    const text = (payload.candidates?.[0]?.content?.parts ?? [])
      .map((part) => part.text ?? "")
      .join("");
    return {
      text,
      usage: {
        inputTokens: payload.usageMetadata?.promptTokenCount ?? 0,
        outputTokens: payload.usageMetadata?.candidatesTokenCount ?? 0,
      },
      provider: "gemini",
      model: payload.modelVersion ?? model,
    };
  }
}
