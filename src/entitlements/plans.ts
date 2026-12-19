import { z } from "zod";
import type { PlanId } from "@/schemas";

/**
 * Centralised plans and entitlements. UI components and API routes ask "can this plan do X?"
 * here; no component hard-codes what Free or Pro includes. Limits are overridable at runtime with
 * the FORMIQ_PLAN_CONFIG environment variable (see resolvePlans).
 */

export const FEATURES = [
  "discovery_thorough", // Thorough question depth
  "discovery_custom", // Custom discovery (pick topics, cap, minimum impact)
  "blueprint_advanced", // priorities, dependencies, grouping, conflicts, comparison, completeness
  "quality_ai", // AI-assisted quality layer
  "variations", // multiple prompt variations from one blueprint
  "model_advanced", // coding-assistant and website-builder profiles, comprehensive style
  "history_extended", // longer version history (limit is separate)
  "context_profiles", // advanced reusable context
  "templates_premium", // premium curated templates
] as const;
export type Feature = (typeof FEATURES)[number];

export const FEATURE_INFO: Record<Feature, { label: string; blurb: string }> = {
  discovery_thorough: { label: "Thorough discovery", blurb: "Deeper questions that surface assumptions and edge cases." },
  discovery_custom: { label: "Custom discovery", blurb: "Choose which topics to cover, how many questions, and the minimum impact." },
  blueprint_advanced: { label: "Advanced blueprint tools", blurb: "Priorities, dependencies, grouping, conflict resolution, comparison and a completeness report." },
  quality_ai: { label: "AI-assisted quality check", blurb: "A second, separate reading of clarity and relevance by an AI model." },
  variations: { label: "Prompt variations", blurb: "Concise, detailed, technical, creative and execution-focused versions, compared side by side." },
  model_advanced: { label: "Advanced model adaptation", blurb: "Coding-assistant and website-builder profiles, and the comprehensive style." },
  history_extended: { label: "Extended version history", blurb: "Keep many more prompt versions." },
  context_profiles: { label: "Reusable context", blurb: "Save audience, tone and constraints once and apply them to any project." },
  templates_premium: { label: "Premium templates", blurb: "Richer starter blueprints for every category." },
};

export interface PlanLimits {
  /** AI credits per UTC day. null means unlimited. */
  dailyCredits: number | null;
  /** Prompt versions kept per project before the user must free space. */
  versionHistory: number;
  blueprintTemplates: number;
  savedContexts: number;
  /** Approved-blueprint snapshots kept per project for comparison. */
  blueprintSnapshots: number;
}

export interface PlanDef {
  id: PlanId;
  label: string;
  features: Feature[];
  limits: PlanLimits;
}

export const DEFAULT_PLANS: Record<PlanId, PlanDef> = {
  free: {
    id: "free",
    label: "Free",
    features: [],
    limits: { dailyCredits: 25, versionHistory: 10, blueprintTemplates: 3, savedContexts: 0, blueprintSnapshots: 5 },
  },
  pro: {
    id: "pro",
    label: "Pro",
    features: [...FEATURES],
    limits: { dailyCredits: 300, versionHistory: 100, blueprintTemplates: 100, savedContexts: 20, blueprintSnapshots: 30 },
  },
};

const LimitsOverride = z
  .object({
    dailyCredits: z.number().int().min(0).max(1_000_000).nullable(),
    versionHistory: z.number().int().min(1).max(1000),
    blueprintTemplates: z.number().int().min(0).max(1000),
    savedContexts: z.number().int().min(0).max(1000),
    blueprintSnapshots: z.number().int().min(1).max(100),
  })
  .partial();
export const PlanConfigSchema = z
  .object({
    free: z.object({ features: z.array(z.enum(FEATURES)).optional(), limits: LimitsOverride.optional() }).partial(),
    pro: z.object({ features: z.array(z.enum(FEATURES)).optional(), limits: LimitsOverride.optional() }).partial(),
  })
  .partial();

/** Merge an optional JSON override (from FORMIQ_PLAN_CONFIG) onto the defaults. Invalid config falls back to defaults. */
export function resolvePlans(json?: string | null): { plans: Record<PlanId, PlanDef>; problem?: string } {
  if (!json) return { plans: DEFAULT_PLANS };
  try {
    const parsed = PlanConfigSchema.safeParse(JSON.parse(json));
    if (!parsed.success) return { plans: DEFAULT_PLANS, problem: "FORMIQ_PLAN_CONFIG does not match the expected shape; defaults are in use." };
    const out = structuredClone(DEFAULT_PLANS);
    for (const id of ["free", "pro"] as const) {
      const o = parsed.data[id];
      if (!o) continue;
      if (o.features) out[id].features = [...new Set(o.features)];
      if (o.limits) out[id].limits = { ...out[id].limits, ...o.limits } as PlanLimits;
    }
    return { plans: out };
  } catch {
    return { plans: DEFAULT_PLANS, problem: "FORMIQ_PLAN_CONFIG is not valid JSON; defaults are in use." };
  }
}

export const planCan = (plan: PlanDef, feature: Feature): boolean => plan.features.includes(feature);

/** The cheapest plan that includes a feature, for "Available on Pro" messages. */
export function planFor(feature: Feature, plans: Record<PlanId, PlanDef> = DEFAULT_PLANS): PlanId | null {
  return (["free", "pro"] as const).find((id) => planCan(plans[id], feature)) ?? null;
}
