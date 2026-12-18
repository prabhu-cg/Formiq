import type { AppConfig } from "./env";
import { AnthropicProvider } from "./anthropic";
import { MockProvider } from "./mock";
import { OpenAICompatibleProvider } from "./openai-compatible";
import type { AIProvider } from "./types";

export type { AIProvider } from "./types";
export { ProviderError } from "./types";
export { loadConfig } from "./env";
export type { AppConfig } from "./env";

/** Returns the configured provider, or null when AI is unavailable (never falls back to mock silently). */
export function createProvider(cfg: AppConfig): AIProvider | null {
  switch (cfg.provider) {
    case "mock":
      return new MockProvider();
    case "openai-compatible":
      return new OpenAICompatibleProvider({ apiKey: cfg.apiKey!, baseUrl: cfg.baseUrl!, model: cfg.model!, jsonMode: cfg.jsonMode });
    case "anthropic":
      return new AnthropicProvider({ apiKey: cfg.apiKey!, baseUrl: cfg.baseUrl!, model: cfg.model! });
    default:
      return null;
  }
}
