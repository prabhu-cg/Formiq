import type { ZodType } from "zod";
import type { ApiErrorCode, ApiMeta, ApiResult } from "@/schemas";

export class AiError extends Error {
  constructor(
    public readonly code: ApiErrorCode | "network" | "timeout" | "bad_response",
    message: string,
    public readonly retryAfterSec?: number,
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
      default:
        return this.message;
    }
  }
}

const CLIENT_TIMEOUT_MS = 75_000;

/** POST to a server-side AI route and validate the response with Zod. Never talks to a model directly. */
export async function callAi<T>(task: string, body: unknown, schema: ZodType<T>, signal?: AbortSignal): Promise<{ data: T; meta: ApiMeta }> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), CLIENT_TIMEOUT_MS);
  signal?.addEventListener("abort", () => ctrl.abort(), { once: true });
  let res: Response;
  try {
    res = await fetch(`/api/ai/${task}`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-formiq-client": "web" },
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
  if (!json.ok) throw new AiError(json.error.code, json.error.message, json.error.retryAfterSec);
  const parsed = schema.safeParse(json.data);
  if (!parsed.success) throw new AiError("bad_response", "The server's response was not in the expected format.");
  return { data: parsed.data, meta: json.meta };
}
