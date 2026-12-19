import type { AppConfig } from "@/providers/env";
import type { PlanId } from "@/schemas";
import { resolvePlans, type PlanDef } from "./plans";

export const PLAN_HEADER = "x-formiq-plan";

/**
 * Which plan applies to this request. Until accounts and billing exist everyone gets FORMIQ_DEFAULT_PLAN.
 * The header override exists purely so automated tests can exercise both plans; it is ignored unless
 * FORMIQ_ALLOW_PLAN_HEADER=true, which must never be set in production.
 * Replace this one function with a session/subscription lookup when accounts ship.
 */
export function resolvePlanId(req: Request, cfg: AppConfig): PlanId {
  if (cfg.allowPlanHeader) {
    const h = req.headers.get(PLAN_HEADER);
    if (h === "free" || h === "pro") return h;
  }
  return cfg.defaultPlan;
}

export function planFor(req: Request, cfg: AppConfig): PlanDef {
  const { plans } = resolvePlans(cfg.planConfig);
  return plans[resolvePlanId(req, cfg)];
}
