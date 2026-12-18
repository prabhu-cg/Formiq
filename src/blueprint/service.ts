import type { IntentAnalysis, QaPair, SectionKey } from "@/schemas";
import { BlueprintSchema } from "@/schemas";
import { callAi } from "@/utils/ai-client";

export const generateBlueprint = (description: string, intent: IntentAnalysis, qa: QaPair[], section?: SectionKey, signal?: AbortSignal) =>
  callAi("blueprint", { description, intent, qa, ...(section ? { section } : {}) }, BlueprintSchema, signal);
