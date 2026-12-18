import type { Blueprint, TargetFormat } from "@/schemas";
import { RefineResponseSchema } from "@/schemas";
import { callAi } from "@/utils/ai-client";

export const refinePromptWithAi = (prompt: string, target: TargetFormat, blueprint: Blueprint, signal?: AbortSignal) =>
  callAi("refine", { prompt, target, blueprint }, RefineResponseSchema, signal);
