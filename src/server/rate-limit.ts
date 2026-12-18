/**
 * In-memory sliding-window limiter. Per-instance only: on serverless each instance has its own
 * window, so treat this as a safety net and add Vercel Firewall rate limiting for hard guarantees.
 */
const windows = new Map<string, number[]>();
const WINDOW_MS = 60_000;

export function checkRateLimit(key: string, limit: number, now = Date.now()): { ok: true } | { ok: false; retryAfterSec: number } {
  const hits = (windows.get(key) ?? []).filter((t) => now - t < WINDOW_MS);
  if (hits.length >= limit) {
    windows.set(key, hits);
    return { ok: false, retryAfterSec: Math.max(1, Math.ceil((WINDOW_MS - (now - hits[0])) / 1000)) };
  }
  hits.push(now);
  windows.set(key, hits);
  if (windows.size > 5000) for (const [k, v] of windows) if (v.every((t) => now - t >= WINDOW_MS)) windows.delete(k);
  return { ok: true };
}

export function resetRateLimits(): void {
  windows.clear();
}
