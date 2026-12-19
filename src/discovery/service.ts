import type { CustomDiscovery, Depth, DiscoverySession, IntentAnalysis } from "@/schemas";
import { QuestionPlanSchema } from "@/schemas";
import { callAi } from "@/utils/ai-client";
import { DEPTH_BUDGET, MORE_QUESTIONS_STEP, alreadyAsked } from "./engine";

/** Ask the server for the initial question pool (a little more than the budget so priorities can be applied). */
export function fetchInitialQuestions(description: string, intent: IntentAnalysis, depth: Depth, signal?: AbortSignal, custom?: CustomDiscovery) {
  const count = Math.min(12, (depth === "custom" ? (custom?.maxQuestions ?? DEPTH_BUDGET.custom) : DEPTH_BUDGET[depth]) + 2);
  return callAi("questions", { description, intent, depth, ...(custom ? { custom } : {}), alreadyAsked: [], count }, QuestionPlanSchema, signal);
}

export function fetchMoreQuestions(description: string, intent: IntentAnalysis, session: DiscoverySession, signal?: AbortSignal, requestDepth: Depth = "balanced") {
  return callAi(
    "questions",
    { description, intent, depth: requestDepth, ...(requestDepth === "custom" && session.custom ? { custom: session.custom } : {}), alreadyAsked: alreadyAsked(session), count: MORE_QUESTIONS_STEP },
    QuestionPlanSchema,
    signal,
  );
}
