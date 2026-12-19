import type { ZodType } from "zod";
import type { ApiErrorCode, ApiMeta, ApiResult } from "@/schemas";
import { recordUsage } from "@/storage/library";

export class AiError extends Error {
  constructor(
    public readonly code: ApiErrorCode | "network" | "timeout" | "bad_response",
    message: string,
    public readonly retryAfterSec?: number,
    public readonly feature?: string,
    public readonly resetsAt?: string,
  ) {
    super(message);
    this.name = "AiError";
  }
  /** Safe to show to the user as-is. */
  get userMessage(): string {
    switch (this.code) {
      case "network":
        return "Couldn't reach the server. Check your connection and try again.";
      case "timeout":
        return "That took too long. Please try again.";
      case "not_configured":
        return "AI isn't set up on this server yet. Ask the site owner to configure a provider.";
      case "rate_limited":
        return `You're going a little fast. Try again in ${this.retryAfterSec ?? 30} seconds.`;
      case "usage_limit":
        return this.message;
      case "plan_required":
        return this.message;
      case "abuse_suspected":
        return this.message;
      default:
        return this.message;
    }
  }
}

const CLIENT_TIMEOUT_MS = 75_000;

/** POST to a server-side AI route and validate the response with Zod. Never talks to a model directly. */
/** Test-only plan override. The server ignores the header unless FORMIQ_ALLOW_PLAN_HEADER=true, which is never set in production. */
export function planHeaders(): Record<string, string> {
  try {
    const o = typeof localStorage !== "undefined" ? localStorage.getItem("formiq-plan-override") : null;
    return o === "free" || o === "pro" ? { "x-formiq-plan": o } : {};
  } catch {
    return {};
  }
}

export async function callAi<T>(task: string, body: unknown, schema: ZodType<T>, signal?: AbortSignal): Promise<{ data: T; meta: ApiMeta }> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), CLIENT_TIMEOUT_MS);
  signal?.addEventListener("abort", () => ctrl.abort(), { once: true });
  let res: Response;
  try {
    res = await fetch(`/api/ai/${task}`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-formiq-client": "web", ...planHeaders() },
      body: JSON.stringify(body),
      signal: ctrl.signal,
    });
  } catch {
    throw new AiError(ctrl.signal.aborted && !signal?.aborted ? "timeout" : "network", "Request failed.");
  } finally {
    clearTimeout(timer);
  }
  let json: ApiResult<unknown>;
  try {
    json = (await res.json()) as ApiResult<unknown>;
  } catch {
    throw new AiError("bad_response", "The server sent an unreadable response.");
  }
  if (!json.ok) throw new AiError(json.error.code, json.error.message, json.error.retryAfterSec, json.error.feature, json.error.resetsAt);
  const parsed = schema.safeParse(json.data);
  if (!parsed.success) throw new AiError("bad_response", "The server's response was not in the expected format.");
  // Keep a local, text-free record for the usage dashboard (best effort; never blocks the result).
  if (typeof window !== "undefined") {
    void recordUsage({ task, credits: json.meta.usage?.cost ?? 0, provider: json.meta.provider, providerKind: json.meta.kind, metered: json.meta.usage?.metered ?? false, ok: true }).catch(() => {});
  }
  return { data: parsed.data, meta: json.meta };
}
