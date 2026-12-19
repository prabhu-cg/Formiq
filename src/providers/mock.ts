import { buildBlueprint } from "@/blueprint/build";
import { analyzeIntent } from "@/intent/heuristics";
import { planQuestions } from "@/discovery/question-bank";
import { refineDeterministic } from "@/prompt-generator/refine";
import { assessAiHeuristic } from "@/quality/ai";
import type { BlueprintRequest, QualityRequest, QuestionsRequest, RefineRequest, AnalyzeRequest } from "@/schemas";
import type { AIProvider, ProviderRequest, ProviderResponse } from "./types";

/**
 * Deterministic provider for development and tests. It wraps the same rule-based engines the
 * app ships with and returns JSON exactly as a live model would, so the full pipeline
 * (including Zod validation) is exercised. Results are always labelled "mock" in the UI.
 */
export class MockProvider implements AIProvider {
  readonly name = "mock";
  readonly kind = "mock" as const;

  async complete(req: ProviderRequest): Promise<ProviderResponse> {
    let result: unknown;
    switch (req.task) {
      case "analyze":
        result = analyzeIntent((req.input as AnalyzeRequest).description);
        break;
      case "questions": {
        const i = req.input as QuestionsRequest;
        result = { questions: planQuestions({ intent: i.intent, alreadyAsked: i.alreadyAsked, count: i.count }) };
        break;
      }
      case "blueprint": {
        const i = req.input as BlueprintRequest;
        result = buildBlueprint({ description: i.description, intent: i.intent, qa: i.qa });
        break;
      }
      case "quality":
        result = assessAiHeuristic(req.input as QualityRequest);
        break;
      case "refine":
        result = refineDeterministic(req.input as RefineRequest);
        break;
    }
    return { text: JSON.stringify(result) };
  }
}
