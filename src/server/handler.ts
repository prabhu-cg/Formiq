import { FEATURE_INFO, planCan, resolvePlans } from "@/entitlements/plans";
import { planFor } from "@/entitlements/server";
import { loadConfig, createProvider, ProviderError } from "@/providers";
import { OutputValidationError, runTask } from "@/providers/run";
import type { ApiErrorCode, ApiFailure, ApiSuccess, UsageInfo } from "@/schemas";
import { ABUSE, checkAbuse, fingerprint } from "@/usage/abuse";
import { resolveWeights } from "@/usage/costs";
import { charge, checkUsage } from "@/usage/meter";
import { recordProviderEvent } from "@/usage/provider-stats";
import { guardRequest, MAX_BODY_BYTES } from "./guard";
import { identityFor } from "./identity";
import { TASKS } from "./tasks";
import { emitUsage, registerUsageHook } from "./usage";

registerUsageHook((e) => recordProviderEvent(e));

interface Extra {
  retryAfterSec?: number;
  feature?: string;
  resetsAt?: string;
}

export function fail(status: number, code: ApiErrorCode, message: string, extra: Extra = {}): Response {
  const body: ApiFailure = { ok: false, error: { code, message, ...extra } };
  return Response.json(body, {
    status,
    headers: { "cache-control": "no-store", ...(extra.retryAfterSec ? { "retry-after": String(extra.retryAfterSec) } : {}) },
  });
}

/** Handle POST /api/ai/:task. Logs metadata only, never request or response content. */
export async function handleAiRequest(req: Request, taskName: string): Promise<Response> {
  const cfg = loadConfig();
  const guard = guardRequest(req, cfg);
  if (!guard.ok) return fail(guard.status, guard.code, guard.message, { retryAfterSec: guard.retryAfterSec });

  const def = Object.hasOwn(TASKS, taskName) ? TASKS[taskName] : undefined;
  if (!def) return fail(404, "invalid_request", "Unknown task.");

  const provider = createProvider(cfg);
  if (!provider) return fail(503, "not_configured", cfg.problem ?? "AI is not configured on this server.");

  let text: string;
  let raw: unknown;
  try {
    text = await req.text();
    if (text.length > MAX_BODY_BYTES) return fail(413, "invalid_request", "Request is too large.");
    raw = JSON.parse(text);
  } catch {
    return fail(400, "invalid_request", "Request body must be valid JSON.");
  }
  const parsed = def.request.safeParse(raw);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return fail(400, "invalid_request", `Invalid request: ${issue.path.join(".") || "body"} — ${issue.message}`);
  }

  /* ---- plan gate: server-side, so it holds even if the UI is bypassed ---- */
  const plan = planFor(req, cfg);
  const needed = def.requires ?? def.gate?.(parsed.data as never) ?? null;
  if (needed && !planCan(plan, needed)) {
    const info = FEATURE_INFO[needed];
    return fail(402, "plan_required", `${info.label} is part of the Pro plan.`, { feature: needed });
  }

  /* ---- abuse and usage allowance ---- */
  const identity = identityFor(req);
  const abuse = checkAbuse(identity, fingerprint(def.name, text), Date.now(), { ...ABUSE, burstMax: cfg.abuse.burstMax, repeatMax: cfg.abuse.repeatMax, cooldownMs: cfg.abuse.cooldownMs });
  if (!abuse.ok) {
    await emitUsage({ task: def.name, provider: provider.name, kind: provider.kind, ok: false, errorCode: `abuse_${abuse.reason}`, durationMs: 0, attempts: 0, inputTokens: 0, outputTokens: 0, plan: plan.id }, cfg.logUsage);
    return fail(429, "abuse_suspected", "That looks like automated or repeated traffic, so this device is paused for a minute. If this is a mistake, wait a moment and try again.", { retryAfterSec: abuse.retryAfterSec });
  }
  const weights = resolveWeights(cfg.creditWeights);
  const decision = await checkUsage({ identity, plan, task: def.name, providerKind: provider.kind, weights, meterMock: cfg.meterMock });
  if (!decision.allowed) {
    return fail(429, "usage_limit", `You've used today's ${decision.allowance} AI credits on the ${plan.label} plan. They reset at ${new Date(decision.resetsAt).toUTCString().slice(17, 22)} UTC.${plan.id === "free" ? " Pro includes a much larger allowance." : ""}`, { resetsAt: decision.resetsAt });
  }

  const input = def.clean ? def.clean(parsed.data as never) : parsed.data;
  const started = Date.now();
  const base = { task: def.name, provider: provider.name, kind: provider.kind, plan: plan.id } as const;
  try {
    const prompts = def.build(input as never);
    const result = await runTask({
      provider,
      task: def.name,
      system: prompts.system,
      user: prompts.user,
      input,
      schema: def.response,
      timeoutMs: cfg.timeoutMs,
      maxRetries: cfg.maxRetries,
      maxTokens: def.maxTokens,
    });
    const final = await charge({ identity }, decision); // charged only after success
    await emitUsage({ ...base, ok: true, durationMs: Date.now() - started, attempts: result.attempts, credits: final.cost, ...result.usage }, cfg.logUsage);
    const usage: UsageInfo = { cost: final.metered ? final.cost : 0, metered: final.metered, plan: plan.id, remaining: final.remaining, allowance: final.allowance };
    const body: ApiSuccess<unknown> = { ok: true, data: result.data, meta: { provider: provider.name, kind: provider.kind, usage } };
    return Response.json(body, { headers: { "cache-control": "no-store" } });
  } catch (e) {
    let status = 500;
    let code: ApiErrorCode = "internal";
    let message = "Something went wrong on the server.";
    if (e instanceof OutputValidationError) {
      status = 502;
      code = "invalid_model_output";
      message = "The AI returned a response Formiq could not use. Please try again. You were not charged.";
    } else if (e instanceof ProviderError) {
      if (e.code === "timeout") [status, code, message] = [504, "provider_timeout", e.message];
      else if (e.code === "rate_limited") [status, code, message] = [503, "provider_error", "The AI provider is busy. Please try again shortly."];
      else if (e.code === "auth") [status, code, message] = [502, "provider_error", "The server's AI credentials were rejected. Contact the site owner."];
      else [status, code, message] = [502, "provider_error", e.message];
    }
    await emitUsage({ ...base, ok: false, errorCode: code, durationMs: Date.now() - started, attempts: 1, inputTokens: 0, outputTokens: 0, credits: 0 }, cfg.logUsage);
    return fail(status, code, message);
  }
}

/** Read-only same-origin check for GET routes called by the app. */
export function guardGet(req: Request): Response | null {
  const cfg = loadConfig();
  if (req.headers.get("x-formiq-client") !== "web") return fail(403, "forbidden", "Unrecognised client.");
  const site = req.headers.get("sec-fetch-site");
  if (cfg.production && site && site !== "same-origin" && site !== "none") return fail(403, "forbidden", "Cross-origin requests are not allowed.");
  return null;
}

export { resolvePlans };
