import { IntentAnalysisSchema, TOPICS, CATEGORIES } from "@/schemas";
import { system, wrapUntrusted } from "@/providers/prompt-kit";

export function buildAnalyzePrompt(description: string) {
  return {
    system: system(
      `Task: analyse the user's description of what they want from an AI and extract structured intent.
- primaryCategory/secondaryCategories must be from: ${CATEGORIES.join(", ")}.
- Topics (for knownTopics and missingInformation) must be from: ${TOPICS.join(", ")}.
- provenance: "explicit" = stated in the text; "inferred" = strongly implied; "assumption" = your guess; "unknown".
- primaryObjective.text should stay close to the user's own words.
- missingInformation lists only topics that would materially change the result and are NOT already stated. Order by impact.
- Report ambiguities and contradictions only when genuinely present in the text.
- Confidence values are 0 to 1.`,
      IntentAnalysisSchema,
    ),
    user: `Analyse this description.\n${wrapUntrusted("user_description", description)}`,
  };
}
