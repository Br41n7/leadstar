import type { AICompletionInput, AICompletionResult, AIProvider, FetchLike } from "../types";
import { ProviderNotConfiguredError } from "../errors";

type OpenAiOptions = {
  apiKey?: string;
  model?: string;
  baseUrl?: string;
  fetchImpl?: FetchLike;
};

type OpenAiResponse = {
  choices?: Array<{ message?: { content?: string | null } }>;
  usage?: { prompt_tokens?: number; completion_tokens?: number };
  model?: string;
};

/** OpenAI chat-completions adapter. Keys are read server-side only. */
export class OpenAiProvider implements AIProvider {
  private readonly apiKey: string;
  private readonly model: string;
  private readonly baseUrl: string;
  private readonly fetchFn: FetchLike;

  constructor(options: OpenAiOptions = {}) {
    this.apiKey = options.apiKey ?? process.env.OPENAI_API_KEY ?? "";
    if (!this.apiKey) {
      throw new ProviderNotConfiguredError(
        "openai",
        "OPENAI_API_KEY is not configured",
      );
    }
    this.model = options.model ?? process.env.LEADSTAR_AI_MODEL ?? "gpt-4o-mini";
    this.baseUrl = (options.baseUrl ?? "https://api.openai.com/v1").replace(/\/+$/, "");
    this.fetchFn = options.fetchImpl ?? globalThis.fetch;
  }

  async complete(input: AICompletionInput): Promise<AICompletionResult> {
    const messages: Array<{ role: "system" | "user"; content: string }> = [];
    if (input.system) messages.push({ role: "system", content: input.system });
    messages.push({ role: "user", content: input.prompt });

    const response = await this.fetchFn(`${this.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: input.model ?? this.model,
        messages,
        temperature: input.temperature,
        response_format: input.json ? { type: "json_object" } : undefined,
      }),
    });

    if (!response.ok) {
      // Never echo request headers or bodies: either could contain a credential.
      throw new Error(`OpenAI request failed with status ${response.status}`);
    }

    const payload = (await response.json()) as OpenAiResponse;
    const text = payload.choices?.[0]?.message?.content ?? "";
    return {
      text,
      usage: {
        inputTokens: payload.usage?.prompt_tokens ?? 0,
        outputTokens: payload.usage?.completion_tokens ?? 0,
      },
      provider: "openai",
      model: payload.model ?? input.model ?? this.model,
    };
  }
}
