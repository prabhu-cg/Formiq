import { z } from "zod";

const Raw = z.object({
  AI_PROVIDER: z.enum(["mock", "openai-compatible", "anthropic"]).optional(),
  AI_API_KEY: z.string().min(1).optional(),
  AI_BASE_URL: z.url().optional(),
  AI_MODEL: z.string().min(1).max(120).optional(),
  AI_JSON_MODE: z.enum(["true", "false"]).default("true"),
  AI_TIMEOUT_MS: z.coerce.number().int().min(2000).max(120000).default(45000),
  AI_MAX_RETRIES: z.coerce.number().int().min(0).max(3).default(2),
  RATE_LIMIT_PER_MIN: z.coerce.number().int().min(1).max(600).default(20),
  FORMIQ_ALLOWED_ORIGINS: z.string().optional(),
  FORMIQ_LOG_USAGE: z.enum(["true", "false"]).default("true"),
});

export type ProviderKind = "mock" | "openai-compatible" | "anthropic";

export interface AppConfig {
  provider: ProviderKind | null;
  /** Human-readable reason the provider is unavailable, when provider is null. Never contains secrets. */
  problem?: string;
  apiKey?: string;
  baseUrl?: string;
  model?: string;
  jsonMode: boolean;
  timeoutMs: number;
  maxRetries: number;
  rateLimitPerMin: number;
  allowedOrigins: string[];
  logUsage: boolean;
  production: boolean;
}

/**
 * Validate environment variables. The mock provider is used by default ONLY outside production,
 * so production can never silently serve mock output when AI is misconfigured.
 */
export function loadConfig(env: Record<string, string | undefined> = process.env): AppConfig {
  const production = env.NODE_ENV === "production";
  const parsed = Raw.safeParse(env);
  const base = {
    jsonMode: true,
    timeoutMs: 45000,
    maxRetries: 2,
    rateLimitPerMin: 20,
    allowedOrigins: [] as string[],
    logUsage: true,
    production,
  };
  if (!parsed.success) {
    const fields = [...new Set(parsed.error.issues.map((i) => String(i.path[0])))].join(", ");
    return { ...base, provider: null, problem: `Invalid environment configuration (${fields}).` };
  }
  const e = parsed.data;
  const cfg: AppConfig = {
    ...base,
    jsonMode: e.AI_JSON_MODE === "true",
    timeoutMs: e.AI_TIMEOUT_MS,
    maxRetries: e.AI_MAX_RETRIES,
    rateLimitPerMin: e.RATE_LIMIT_PER_MIN,
    allowedOrigins: (e.FORMIQ_ALLOWED_ORIGINS ?? "").split(",").map((s) => s.trim()).filter(Boolean),
    logUsage: e.FORMIQ_LOG_USAGE === "true",
    provider: null,
  };
  const chosen = e.AI_PROVIDER ?? (production ? undefined : "mock");
  if (!chosen) return { ...cfg, problem: "No AI provider is configured. Set AI_PROVIDER and the matching credentials." };
  if (chosen === "mock") return { ...cfg, provider: "mock" };
  if (!e.AI_API_KEY) return { ...cfg, problem: `AI_PROVIDER=${chosen} requires AI_API_KEY.` };
  if (chosen === "openai-compatible") {
    if (!e.AI_BASE_URL || !e.AI_MODEL) return { ...cfg, problem: "openai-compatible requires AI_BASE_URL and AI_MODEL." };
    return { ...cfg, provider: chosen, apiKey: e.AI_API_KEY, baseUrl: e.AI_BASE_URL.replace(/\/+$/, ""), model: e.AI_MODEL };
  }
  if (!e.AI_MODEL) return { ...cfg, problem: "anthropic requires AI_MODEL." };
  return { ...cfg, provider: "anthropic", apiKey: e.AI_API_KEY, baseUrl: (e.AI_BASE_URL ?? "https://api.anthropic.com").replace(/\/+$/, ""), model: e.AI_MODEL };
}
