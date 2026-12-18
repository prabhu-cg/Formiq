import { loadConfig, createProvider, ProviderError } from "@/providers";
import { OutputValidationError, runTask } from "@/providers/run";
import type { ApiErrorCode, ApiFailure, ApiSuccess } from "@/schemas";
import { guardRequest, MAX_BODY_BYTES } from "./guard";
import { TASKS } from "./tasks";
import { emitUsage } from "./usage";

function fail(status: number, code: ApiErrorCode, message: string, retryAfterSec?: number): Response {
  const body: ApiFailure = { ok: false, error: { code, message, ...(retryAfterSec ? { retryAfterSec } : {}) } };
  return Response.json(body, {
    status,
    headers: { "cache-control": "no-store", ...(retryAfterSec ? { "retry-after": String(retryAfterSec) } : {}) },
  });
}

/** Handle POST /api/ai/:task. Logs metadata only — never request or response content. */
export async function handleAiRequest(req: Request, taskName: string): Promise<Response> {
  const cfg = loadConfig();
  const guard = guardRequest(req, cfg);
  if (!guard.ok) return fail(guard.status, guard.code, guard.message, guard.retryAfterSec);

  const def = Object.hasOwn(TASKS, taskName) ? TASKS[taskName] : undefined;
  if (!def) return fail(404, "invalid_request", "Unknown task.");

  const provider = createProvider(cfg);
  if (!provider) return fail(503, "not_configured", cfg.problem ?? "AI is not configured on this server.");

  let raw: unknown;
  try {
    const text = await req.text();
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
  const input = def.clean ? def.clean(parsed.data as never) : parsed.data;
  const started = Date.now();
  const base = { task: def.name, provider: provider.name, kind: provider.kind } as const;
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
    await emitUsage({ ...base, ok: true, durationMs: Date.now() - started, attempts: result.attempts, ...result.usage }, cfg.logUsage);
    const body: ApiSuccess<unknown> = { ok: true, data: result.data, meta: { provider: provider.name, kind: provider.kind } };
    return Response.json(body, { headers: { "cache-control": "no-store" } });
  } catch (e) {
    let status = 500;
    let code: ApiErrorCode = "internal";
    let message = "Something went wrong on the server.";
    if (e instanceof OutputValidationError) {
      status = 502;
      code = "invalid_model_output";
      message = "The AI returned a response Formiq could not use. Please try again.";
    } else if (e instanceof ProviderError) {
      if (e.code === "timeout") [status, code, message] = [504, "provider_timeout", e.message];
      else if (e.code === "rate_limited") [status, code, message] = [503, "provider_error", "The AI provider is busy. Please try again shortly."];
      else if (e.code === "auth") [status, code, message] = [502, "provider_error", "The server's AI credentials were rejected. Contact the site owner."];
      else [status, code, message] = [502, "provider_error", e.message];
    }
    await emitUsage({ ...base, ok: false, errorCode: code, durationMs: Date.now() - started, attempts: 1, inputTokens: 0, outputTokens: 0 }, cfg.logUsage);
    return fail(status, code, message);
  }
}
