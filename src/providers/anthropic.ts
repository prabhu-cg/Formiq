import { classify } from "./openai-compatible";
import { ProviderError, type AIProvider, type ProviderRequest, type ProviderResponse } from "./types";

interface Options {
  apiKey: string;
  baseUrl: string;
  model: string;
}

/** Anthropic Messages API. Isolated here so no other module knows its wire format. */
export class AnthropicProvider implements AIProvider {
  readonly name = "anthropic";
  readonly kind = "live" as const;
  readonly model: string;
  constructor(private readonly o: Options) {
    this.model = o.model;
  }

  async complete(req: ProviderRequest, signal: AbortSignal): Promise<ProviderResponse> {
    let res: Response;
    try {
      res = await fetch(`${this.o.baseUrl}/v1/messages`, {
        method: "POST",
        signal,
        headers: {
          "content-type": "application/json",
          "x-api-key": this.o.apiKey,
          "anthropic-version": "2023-06-01",
        },
        body: JSON.stringify({
          model: this.o.model,
          max_tokens: req.maxTokens,
          temperature: req.temperature,
          system: req.system,
          messages: [{ role: "user", content: req.user }],
        }),
      });
    } catch (e) {
      if (signal.aborted) throw new ProviderError("timeout", "The AI provider took too long to respond.");
      throw new ProviderError("network", `Could not reach the AI provider (${(e as Error).name}).`);
    }
    if (!res.ok) throw classify(res.status);
    let body: { content?: { type: string; text?: string }[]; usage?: { input_tokens?: number; output_tokens?: number } };
    try {
      body = await res.json();
    } catch {
      throw new ProviderError("bad_response", "The AI provider returned an unreadable response.");
    }
    const text = body.content?.filter((c) => c.type === "text").map((c) => c.text ?? "").join("");
    if (!text) throw new ProviderError("bad_response", "The AI provider returned an empty response.");
    return { text, usage: { inputTokens: body.usage?.input_tokens, outputTokens: body.usage?.output_tokens } };
  }
}
