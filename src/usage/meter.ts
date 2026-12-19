import type { PlanDef } from "@/entitlements/plans";
import type { TaskName } from "@/providers/types";
import { getUsageStore, usageWindow } from "./store";

export interface MeterDecision {
  allowed: boolean;
  /** Credits this operation costs. 0 when not metered. */
  cost: number;
  metered: boolean;
  remaining: number | null;
  allowance: number | null;
  resetsAt: string;
  window: string;
}

export interface MeterInput {
  identity: string;
  plan: PlanDef;
  task: TaskName;
  providerKind: "mock" | "live";
  weights: Record<TaskName, number>;
  /** Meter the mock provider too (used to test limits without paid inference). */
  meterMock: boolean;
  now?: Date;
}

/** Decide whether an AI operation may start. Nothing is charged here; call `charge` after it succeeds. */
export async function checkUsage(i: MeterInput): Promise<MeterDecision> {
  const { key, resetsAt } = usageWindow(i.now);
  const metered = i.providerKind === "live" || i.meterMock;
  const cost = metered ? i.weights[i.task] : 0;
  const allowance = i.plan.limits.dailyCredits;
  if (allowance === null) return { allowed: true, cost, metered, remaining: null, allowance: null, resetsAt, window: key };
  const used = await getUsageStore().used(i.identity, key);
  const remaining = Math.max(0, allowance - used);
  return { allowed: cost <= remaining, cost, metered, remaining, allowance, resetsAt, window: key };
}

/** Record the cost of a completed operation. Failed operations are never charged. */
export async function charge(i: Pick<MeterInput, "identity">, d: MeterDecision): Promise<MeterDecision> {
  if (!d.metered || d.cost === 0) return d;
  const used = await getUsageStore().add(i.identity, d.window, d.cost);
  return { ...d, remaining: d.allowance === null ? null : Math.max(0, d.allowance - used) };
}

export async function usageSnapshot(identity: string, plan: PlanDef, now?: Date) {
  const { key, resetsAt } = usageWindow(now);
  const used = await getUsageStore().used(identity, key);
  const allowance = plan.limits.dailyCredits;
  return { used, allowance, remaining: allowance === null ? null : Math.max(0, allowance - used), resetsAt, window: key };
}
