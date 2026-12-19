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
  /** Plan applied to every visitor until accounts and billing identify them. */
  FORMIQ_DEFAULT_PLAN: z.enum(["free", "pro"]).default("free"),
  /** JSON override of plan features and limits (see src/entitlements/plans.ts). */
  FORMIQ_PLAN_CONFIG: z.string().max(4000).optional(),
  /** JSON override of credit weights per AI operation. */
  FORMIQ_CREDIT_WEIGHTS: z.string().max(1000).optional(),
  /** Meter the mock provider as if it were paid inference. For testing limits only. */
  FORMIQ_METER_MOCK: z.enum(["true", "false"]).default("false"),
  /** Honour the x-formiq-plan header. FOR AUTOMATED TESTS ONLY. Never enable in production. */
  FORMIQ_ALLOW_PLAN_HEADER: z.enum(["true", "false"]).default("false"),
  /** Bearer token for GET /api/admin/usage. Unset disables the endpoint. */
  FORMIQ_ADMIN_TOKEN: z.string().min(16).optional(),
  /** Abuse detection thresholds (per caller, per instance). Raise them if many people share one network address. */
  FORMIQ_ABUSE_BURST_MAX: z.coerce.number().int().min(3).max(10000).default(20),
  FORMIQ_ABUSE_REPEAT_MAX: z.coerce.number().int().min(2).max(10000).default(8),
  FORMIQ_ABUSE_COOLDOWN_SEC: z.coerce.number().int().min(5).max(3600).default(60),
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
  defaultPlan: "free" | "pro";
  planConfig?: string;
  creditWeights?: string;
  meterMock: boolean;
  allowPlanHeader: boolean;
  adminToken?: string;
  abuse: { burstMax: number; repeatMax: number; cooldownMs: number };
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
    defaultPlan: "free" as const,
    meterMock: false,
    allowPlanHeader: false,
    abuse: { burstMax: 20, repeatMax: 8, cooldownMs: 60_000 },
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
    defaultPlan: e.FORMIQ_DEFAULT_PLAN,
    planConfig: e.FORMIQ_PLAN_CONFIG,
    creditWeights: e.FORMIQ_CREDIT_WEIGHTS,
    meterMock: e.FORMIQ_METER_MOCK === "true",
    allowPlanHeader: e.FORMIQ_ALLOW_PLAN_HEADER === "true",
    adminToken: e.FORMIQ_ADMIN_TOKEN,
    abuse: { burstMax: e.FORMIQ_ABUSE_BURST_MAX, repeatMax: e.FORMIQ_ABUSE_REPEAT_MAX, cooldownMs: e.FORMIQ_ABUSE_COOLDOWN_SEC * 1000 },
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
