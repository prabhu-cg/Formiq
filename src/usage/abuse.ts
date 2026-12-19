/**
 * Lightweight abuse detection for the AI routes. In-memory and per instance (like the rate limiter):
 * it is a safety net, not a replacement for Vercel Firewall rules. It records metadata only, never request text.
 */
interface Track { times: number[]; hashes: Map<string, number[]>; blockedUntil: number }
const tracks = new Map<string, Track>();

export interface AbuseLimits { burstWindowMs: number; burstMax: number; repeatWindowMs: number; repeatMax: number; cooldownMs: number }
/** Defaults. They are deliberately generous: a person clicking through Formiq never gets near them. */
export const ABUSE: AbuseLimits = { burstWindowMs: 10_000, burstMax: 20, repeatWindowMs: 60_000, repeatMax: 8, cooldownMs: 60_000 };

export type AbuseVerdict = { ok: true } | { ok: false; reason: "burst" | "repeat" | "cooldown"; retryAfterSec: number };

export function checkAbuse(identity: string, fingerprint: string, now = Date.now(), limits: AbuseLimits = ABUSE): AbuseVerdict {
  let t = tracks.get(identity);
  if (!t) tracks.set(identity, (t = { times: [], hashes: new Map(), blockedUntil: 0 }));
  const ABUSE = limits;
  if (t.blockedUntil > now) return { ok: false, reason: "cooldown", retryAfterSec: Math.ceil((t.blockedUntil - now) / 1000) };
  t.times = t.times.filter((x) => now - x < ABUSE.burstWindowMs);
  t.times.push(now);
  const seen = (t.hashes.get(fingerprint) ?? []).filter((x) => now - x < ABUSE.repeatWindowMs);
  seen.push(now);
  t.hashes.set(fingerprint, seen);
  if (t.hashes.size > 50) t.hashes.clear();
  if (t.times.length > ABUSE.burstMax) return block(t, now, "burst", ABUSE.cooldownMs);
  if (seen.length > ABUSE.repeatMax) return block(t, now, "repeat", ABUSE.cooldownMs);
  if (tracks.size > 5000) for (const [k, v] of tracks) if (v.blockedUntil < now && v.times.every((x) => now - x > ABUSE.burstWindowMs)) tracks.delete(k);
  return { ok: true };
}

function block(t: Track, now: number, reason: "burst" | "repeat", cooldownMs: number): AbuseVerdict {
  t.blockedUntil = now + cooldownMs;
  return { ok: false, reason, retryAfterSec: Math.ceil(cooldownMs / 1000) };
}

/** Cheap, non-cryptographic fingerprint so identical payloads can be spotted without storing them. */
export function fingerprint(task: string, body: string): string {
  let h = 5381;
  for (let i = 0; i < body.length; i++) h = ((h << 5) + h + body.charCodeAt(i)) | 0;
  return `${task}:${body.length}:${h}`;
}

export const resetAbuse = () => tracks.clear();
