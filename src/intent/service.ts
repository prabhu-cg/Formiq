import { IntentAnalysisSchema } from "@/schemas";
import { callAi } from "@/utils/ai-client";

export const analyzeDescription = (description: string, signal?: AbortSignal) =>
  callAi("analyze", { description }, IntentAnalysisSchema, signal);
