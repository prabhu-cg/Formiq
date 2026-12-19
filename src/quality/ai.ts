import type { AiQualityResult } from "./ai-types";
import { AiQualityResultSchema, type QualityRequest } from "@/schemas";
import { system, wrapUntrusted } from "@/providers/prompt-kit";
import { splitSentences, wordCount } from "@/utils/text";

/**
 * Layer B: AI-assisted quality. It reads the finished prompt in the context of its blueprint and comments on
 * clarity, relevance, instruction quality and completeness. It is stored and shown SEPARATELY from the
 * deterministic layer, and neither score says anything about how good a future AI answer will be.
 */

export function buildQualityPrompt(r: QualityRequest) {
  return {
    system: system(
      `Task: assess the quality of the INSTRUCTIONS in a prompt, given the blueprint it was written from. You are judging the prompt text, not predicting how any AI will respond.
- Score each of these dimensions from 0 to 100 and explain each in one or two plain sentences: clarity (is it easy to understand and unambiguous), relevance (does it stay on the user's stated goal, without filler or unrelated instructions), instruction_quality (are the instructions concrete, actionable and well structured), completeness (does it carry what the blueprint says).
- "overall" is your overall judgement from 0 to 100.
- Give up to 5 short, actionable recommendations the user can act on.
- Never claim a score guarantees or predicts the quality of an AI's answer. Never invent requirements.`,
      AiQualityResultSchema,
    ),
    user: `Target profile: ${r.target}\n\nBlueprint (JSON):\n${wrapUntrusted("blueprint", JSON.stringify(r.blueprint))}\n\nPrompt to assess:\n${wrapUntrusted("prompt", r.prompt)}`,
  };
}

const STOP = new Set("the a an and or of to in for on with is are be as at by it this that from your you we our will should must".split(" "));
const tokens = (s: string) => (s.toLowerCase().match(/[a-z0-9][a-z0-9'-]{2,}/g) ?? []).filter((w) => !STOP.has(w));
const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(n)));

/**
 * Deterministic stand-in for the AI layer, used by the mock provider. It deliberately measures TEXT-level
 * properties (sentence length, term coverage, structure, repetition) that the rule-based layer does not,
 * so the two layers are not the same number twice. Always labelled "Mock AI" in the UI.
 */
export function assessAiHeuristic(r: QualityRequest): AiQualityResult {
  const text = r.prompt;
  const sentences = splitSentences(text.replace(/<[^>]+>/g, " "));
  const avgLen = sentences.length ? sentences.reduce((s, x) => s + wordCount(x), 0) / sentences.length : 0;
  const long = sentences.filter((s) => wordCount(s) > 40).length;
  const clarity = clamp(100 - Math.max(0, avgLen - 18) * 3 - long * 8);

  const bp = r.blueprint;
  const key = [bp.overview.objective.text, ...bp.execution.deliverables.map((d) => d.text), ...bp.requirements.functional.map((d) => d.text), bp.context.audience.text].join(" ");
  const want = new Set(tokens(key));
  const have = new Set(tokens(text));
  const hit = [...want].filter((w) => have.has(w)).length;
  const relevance = clamp(want.size ? (hit / want.size) * 100 : 60);

  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
  const bullets = lines.filter((l) => /^([-*\d]|[•])/.test(l)).length;
  const headings = lines.filter((l) => /^(#{1,3}\s|<\w+>|\*\*[^*]+\*\*|[A-Z][A-Z ]{3,}$)/.test(l)).length;
  const dupes = lines.length - new Set(lines.map((l) => l.toLowerCase())).size;
  const actionable = lines.filter((l) => /\b(write|produce|include|avoid|use|ask|keep|make|explain|list|describe|ensure|do not|don't)\b/i.test(l)).length;
  const instruction = clamp(40 + Math.min(headings, 6) * 6 + Math.min(bullets, 8) * 3 + Math.min(actionable, 6) * 3 - dupes * 8);

  const fields = [bp.overview.objective.text, bp.context.audience.text, bp.context.environment.text, bp.execution.outputFormat.text, bp.output.tone.text, bp.output.structure.text];
  const lists = [bp.requirements.functional, bp.requirements.constraints, bp.execution.deliverables, bp.quality.acceptanceCriteria];
  const filledFields = fields.filter((f) => f.trim()).length / fields.length;
  const filledLists = lists.filter((l) => l.length > 0).length / lists.length;
  const completeness = clamp((filledFields * 0.5 + filledLists * 0.5) * 100);

  const dims = [
    { key: "clarity" as const, label: "Clarity", score: clarity, explanation: `Sentences average ${avgLen.toFixed(0)} words${long ? `, and ${long} run past 40` : ""}. Shorter sentences are easier to follow.` },
    { key: "relevance" as const, label: "Relevance", score: relevance, explanation: `${hit} of ${want.size} key terms from your objective, deliverables and requirements appear in the prompt.` },
    { key: "instruction_quality" as const, label: "Instruction quality", score: instruction, explanation: `${headings} section heading(s), ${bullets} list item(s) and ${actionable} actionable line(s)${dupes ? `; ${dupes} repeated line(s)` : ""}.` },
    { key: "completeness" as const, label: "Completeness", score: completeness, explanation: `${Math.round(filledFields * 100)}% of the blueprint fields and ${Math.round(filledLists * 100)}% of its key lists carry content.` },
  ];
  const recommendations: string[] = [];
  const lowest = [...dims].sort((a, b) => a.score - b.score);
  if (clarity < 80) recommendations.push("Split long sentences so each instruction stands on its own.");
  if (relevance < 70) recommendations.push("Make sure the objective's key terms and your deliverables appear in the prompt.");
  if (instruction < 70) recommendations.push("Use clear sections and short, actionable lines; remove repeated instructions.");
  if (completeness < 70) recommendations.push("Fill the blueprint fields that are empty (audience, output format, tone, constraints).");
  if (recommendations.length === 0) recommendations.push(`Nothing stands out. ${lowest[0].label} is the weakest area.`);
  return { overall: clamp(dims.reduce((s, d) => s + d.score, 0) / dims.length), dimensions: dims, recommendations: recommendations.slice(0, 5) };
}
