import { QuestionPlanSchema, TOPICS, type QuestionsRequest } from "@/schemas";
import { system, wrapUntrusted } from "@/providers/prompt-kit";

export function buildQuestionsPrompt(r: QuestionsRequest) {
  return {
    system: system(
      `Task: propose up to ${r.count} follow-up questions that would most improve the final AI prompt. Discovery depth: ${r.depth}.
- Each question needs a "topic" from: ${TOPICS.join(", ")}, and id "q_<topic>".
- One question per topic. Never ask about a topic in alreadyAsked or one the intent marks as explicit in knownTopics.
- Questions must be specific to this task, short, and answerable in a sentence. Add 3-7 "options" when natural choices exist; free text is always allowed.
- impact is 1-10 (how much the answer changes the result); impactLevel is critical|high|medium|low.
- minDepth: critical -> "quick"; high or medium -> "balanced"; low -> "thorough".
- defaultAssumption: what to assume if the user says "I don't know" (must be sensible and non-committal).
- Return fewer questions, or an empty list, if little remains worth asking.`,
      QuestionPlanSchema,
    ),
    user: `Original description:\n${wrapUntrusted("user_description", r.description)}\n\nIntent analysis (JSON):\n${JSON.stringify(r.intent)}\n\nAlready asked (JSON):\n${JSON.stringify(r.alreadyAsked)}`,
  };
}
