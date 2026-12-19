import type { TaskName } from "@/providers/types";

/** Metadata about one AI call. Deliberately contains NO user content. */
export interface UsageEvent {
  task: TaskName;
  provider: string;
  kind: "mock" | "live";
  ok: boolean;
  errorCode?: string;
  durationMs: number;
  attempts: number;
  inputTokens: number;
  outputTokens: number;
  /** Credits charged for this call (0 when not metered). */
  credits?: number;
  plan?: string;
}

type Hook = (e: UsageEvent) => void | Promise<void>;
const hooks: Hook[] = [];

/** Register a usage-tracking hook (billing, quotas, analytics). Errors in hooks are swallowed. */
export function registerUsageHook(h: Hook): () => void {
  hooks.push(h);
  return () => {
    const i = hooks.indexOf(h);
    if (i >= 0) hooks.splice(i, 1);
  };
}

export async function emitUsage(e: UsageEvent, log: boolean): Promise<void> {
  if (log) console.info(`[formiq:usage] ${JSON.stringify(e)}`);
  for (const h of [...hooks]) {
    try {
      await h(e);
    } catch {
      /* hooks must never break requests */
    }
  }
}
