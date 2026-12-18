import type { Depth, DiscoverySession, IntentAnalysis } from "@/schemas";
import { QuestionPlanSchema } from "@/schemas";
import { callAi } from "@/utils/ai-client";
import { DEPTH_BUDGET, MORE_QUESTIONS_STEP, alreadyAsked } from "./engine";

/** Ask the server for the initial question pool (a little more than the budget so priorities can be applied). */
export function fetchInitialQuestions(description: string, intent: IntentAnalysis, depth: Depth, signal?: AbortSignal) {
  const count = Math.min(12, DEPTH_BUDGET[depth] + 2);
  return callAi("questions", { description, intent, depth, alreadyAsked: [], count }, QuestionPlanSchema, signal);
}

export function fetchMoreQuestions(description: string, intent: IntentAnalysis, session: DiscoverySession, signal?: AbortSignal) {
  return callAi(
    "questions",
    { description, intent, depth: "thorough" satisfies Depth, alreadyAsked: alreadyAsked(session), count: MORE_QUESTIONS_STEP },
    QuestionPlanSchema,
    signal,
  );
}
