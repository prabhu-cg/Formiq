import { ProviderError, type AIProvider, type ProviderRequest, type ProviderResponse } from "./types";

interface Options {
  apiKey: string;
  baseUrl: string;
  model: string;
  jsonMode: boolean;
}

/** Any OpenAI-style /chat/completions endpoint: OpenAI, Vercel AI Gateway, OpenRouter, Azure, local servers. */
export class OpenAICompatibleProvider implements AIProvider {
  readonly name = "openai-compatible";
  readonly kind = "live" as const;
  readonly model: string;
  constructor(private readonly o: Options) {
    this.model = o.model;
  }

  async complete(req: ProviderRequest, signal: AbortSignal): Promise<ProviderResponse> {
    let res: Response;
    try {
      res = await fetch(`${this.o.baseUrl}/chat/completions`, {
        method: "POST",
        signal,
        headers: { "content-type": "application/json", authorization: `Bearer ${this.o.apiKey}` },
        body: JSON.stringify({
          model: this.o.model,
          temperature: req.temperature,
          max_tokens: req.maxTokens,
          messages: [
            { role: "system", content: req.system },
            { role: "user", content: req.user },
          ],
          ...(this.o.jsonMode ? { response_format: { type: "json_object" } } : {}),
        }),
      });
    } catch (e) {
      if (signal.aborted) throw new ProviderError("timeout", "The AI provider took too long to respond.");
      throw new ProviderError("network", `Could not reach the AI provider (${(e as Error).name}).`);
    }
    if (!res.ok) throw classify(res.status);
    let body: { choices?: { message?: { content?: string } }[]; usage?: { prompt_tokens?: number; completion_tokens?: number } };
    try {
      body = await res.json();
    } catch {
      throw new ProviderError("bad_response", "The AI provider returned an unreadable response.");
    }
    const text = body.choices?.[0]?.message?.content;
    if (!text) throw new ProviderError("bad_response", "The AI provider returned an empty response.");
    return { text, usage: { inputTokens: body.usage?.prompt_tokens, outputTokens: body.usage?.completion_tokens } };
  }
}

export function classify(status: number): ProviderError {
  if (status === 401 || status === 403) return new ProviderError("auth", "The AI provider rejected the server credentials.", status);
  if (status === 429) return new ProviderError("rate_limited", "The AI provider is rate limiting requests.", status);
  return new ProviderError("upstream", `The AI provider returned an error (${status}).`, status);
}
