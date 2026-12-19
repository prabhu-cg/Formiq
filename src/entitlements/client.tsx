"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { planHeaders } from "@/utils/ai-client";
import { DEFAULT_PLANS, planCan, type Feature, type PlanDef, type PlanLimits } from "./plans";
import type { PlanId } from "@/schemas";

interface Ctx {
  plan: PlanDef;
  plans: PlanDef[];
  loading: boolean;
  can: (f: Feature) => boolean;
  limit: <K extends keyof PlanLimits>(k: K) => PlanLimits[K];
  refresh: () => Promise<void>;
}

const FREE = DEFAULT_PLANS.free;
const EntitlementsContext = createContext<Ctx>({ plan: FREE, plans: Object.values(DEFAULT_PLANS), loading: false, can: () => false, limit: (k) => FREE.limits[k], refresh: async () => {} });

/**
 * The visitor's plan, as reported by the server. If the request fails the app FAILS CLOSED to Free, so a network
 * error can never unlock a paid feature. (Server routes enforce the same plan independently for AI features.)
 */
export function EntitlementsProvider({ children }: { children: ReactNode }) {
  const [plan, setPlan] = useState<PlanDef>(FREE);
  const [plans, setPlans] = useState<PlanDef[]>(Object.values(DEFAULT_PLANS));
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const r = await fetch("/api/entitlements", { cache: "no-store", headers: { "x-formiq-client": "web", ...planHeaders() } });
      const j = await r.json();
      if (j?.ok && j.plan?.id) {
        setPlan(j.plan as PlanDef);
        if (Array.isArray(j.plans)) setPlans(j.plans as PlanDef[]);
      }
    } catch {
      setPlan(FREE);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(refresh);
  }, [refresh]);

  const value = useMemo<Ctx>(() => ({ plan, plans, loading, can: (f) => planCan(plan, f), limit: (k) => plan.limits[k], refresh }), [plan, plans, loading, refresh]);
  return <EntitlementsContext.Provider value={value}>{children}</EntitlementsContext.Provider>;
}

export const useEntitlements = () => useContext(EntitlementsContext);
export type { PlanId };
