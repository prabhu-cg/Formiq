import type { AppConfig } from "@/providers/env";
import { checkRateLimit } from "./rate-limit";

export const MAX_BODY_BYTES = 256 * 1024;

export type GuardResult = { ok: true } | { ok: false; status: number; code: "forbidden" | "rate_limited" | "invalid_request"; message: string; retryAfterSec?: number };

export function clientKey(req: Request): string {
  const fwd = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return fwd || req.headers.get("x-real-ip") || "local";
}

/**
 * Same-origin + custom-header check (blocks cross-site browser use and casual scripted access),
 * then rate limiting. In production the Origin header is mandatory.
 */
export function guardRequest(req: Request, cfg: AppConfig): GuardResult {
  const origin = req.headers.get("origin");
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  if (origin) {
    let originHost = "";
    try {
      originHost = new URL(origin).host;
    } catch {
      /* invalid */
    }
    const allowed = originHost === host || cfg.allowedOrigins.includes(origin);
    if (!allowed) return { ok: false, status: 403, code: "forbidden", message: "Cross-origin requests are not allowed." };
  } else if (cfg.production) {
    return { ok: false, status: 403, code: "forbidden", message: "Missing origin." };
  }
  if (req.headers.get("x-formiq-client") !== "web") {
    return { ok: false, status: 403, code: "forbidden", message: "Unrecognised client." };
  }
  const len = Number(req.headers.get("content-length") ?? 0);
  if (len > MAX_BODY_BYTES) return { ok: false, status: 413 as number, code: "invalid_request", message: "Request is too large." };
  const rl = checkRateLimit(clientKey(req), cfg.rateLimitPerMin);
  if (!rl.ok) return { ok: false, status: 429, code: "rate_limited", message: "Too many requests. Please wait a moment.", retryAfterSec: rl.retryAfterSec };
  return { ok: true };
}
