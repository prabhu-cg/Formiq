import { z } from "zod";
import type { TaskName } from "@/providers/types";

/**
 * Credit weights per AI operation. Deterministic local work (scoring, composing, editing, diffing)
 * never appears here: it is not inference and is never metered.
 */
export const DEFAULT_CREDIT_WEIGHTS: Record<TaskName, number> = {
  analyze: 1, // intent analysis
  questions: 1, // question generation
  blueprint: 3, // blueprint (and section) generation
  refine: 2, // AI refinement of a prompt
  quality: 3, // AI-assisted quality evaluation
};

export const OPERATION_LABELS: Record<TaskName, string> = {
  analyze: "Idea analysis",
  questions: "Question generation",
  blueprint: "Blueprint generation",
  refine: "Prompt refinement",
  quality: "AI quality analysis",
};

const Weights = z.record(z.string(), z.number().min(0).max(1000));

export function resolveWeights(json?: string | null): Record<TaskName, number> {
  if (!json) return DEFAULT_CREDIT_WEIGHTS;
  try {
    const r = Weights.safeParse(JSON.parse(json));
    if (!r.success) return DEFAULT_CREDIT_WEIGHTS;
    return { ...DEFAULT_CREDIT_WEIGHTS, ...Object.fromEntries(Object.entries(r.data).filter(([k]) => k in DEFAULT_CREDIT_WEIGHTS)) } as Record<TaskName, number>;
  } catch {
    return DEFAULT_CREDIT_WEIGHTS;
  }
}
