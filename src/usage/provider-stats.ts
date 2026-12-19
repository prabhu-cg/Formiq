import type { UsageEvent as ServerUsageEvent } from "@/server/usage";

/** Aggregated provider usage for operators (served at /api/admin/usage behind FORMIQ_ADMIN_TOKEN). Metadata only. */
interface Row { calls: number; errors: number; totalMs: number; inputTokens: number; outputTokens: number; credits: number }
const rows = new Map<string, Row>();

export function recordProviderEvent(e: ServerUsageEvent & { credits?: number }) {
  const k = `${e.provider}|${e.kind}|${e.task}`;
  const r = rows.get(k) ?? { calls: 0, errors: 0, totalMs: 0, inputTokens: 0, outputTokens: 0, credits: 0 };
  r.calls++;
  if (!e.ok) r.errors++;
  r.totalMs += e.durationMs;
  r.inputTokens += e.inputTokens;
  r.outputTokens += e.outputTokens;
  r.credits += e.credits ?? 0;
  rows.set(k, r);
}

export function providerStats() {
  return [...rows.entries()].map(([k, r]) => {
    const [provider, kind, task] = k.split("|");
    return { provider, kind, task, calls: r.calls, errors: r.errors, errorRate: r.calls ? r.errors / r.calls : 0, avgMs: r.calls ? Math.round(r.totalMs / r.calls) : 0, inputTokens: r.inputTokens, outputTokens: r.outputTokens, credits: r.credits };
  });
}

export const resetProviderStats = () => rows.clear();
