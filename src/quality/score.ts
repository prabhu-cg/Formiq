import type { Blueprint, IntentAnalysis, QualityDimension, QualityDimensionKey, QualityReport, QualityWarning, Topic } from "@/schemas";
import { detectAmbiguities, detectContradictions } from "@/intent/heuristics";
import { nowIso } from "@/utils/id";
import { normalizeForCompare } from "@/utils/text";

/**
 * Deterministic INSTRUCTION quality assessment (rules v1.0).
 * It scores how complete and unambiguous the instructions are. It is NOT a prediction of how
 * well any AI model will perform. Every point awarded or withheld is listed as a check.
 */

export const RULES_VERSION = "1.0";
export const QUALITY_DISCLAIMER =
  "This is an instruction quality assessment: it checks how complete, specific and consistent your instructions are using fixed rules. It does not predict how well any AI model will respond.";

export const DIMENSION_META: Record<QualityDimensionKey, { label: string; weight: number }> = {
  clarity: { label: "Clarity", weight: 15 },
  context: { label: "Context completeness", weight: 15 },
  specificity: { label: "Specificity", weight: 15 },
  coverage: { label: "Requirement coverage", weight: 15 },
  constraints: { label: "Constraint definition", weight: 10 },
  output: { label: "Output definition", weight: 15 },
  ambiguity: { label: "Ambiguity", weight: 7.5 },
  contradictions: { label: "Contradictions", weight: 7.5 },
};

interface Fail {
  suggestion: string;
  missing?: string;
  warn?: { message: string; explanation: string; severity: QualityWarning["severity"] };
}
interface Check {
  label: string;
  max: number;
  earned: number;
  fail?: Fail;
}

const filled = (t: string) => t.trim().length > 0;
const ratioCheck = (label: string, max: number, ratio: number, fail?: Fail): Check => ({ label, max, earned: Math.round(max * Math.min(1, Math.max(0, ratio)) * 10) / 10, fail });
const boolCheck = (label: string, max: number, ok: boolean, fail?: Fail): Check => ratioCheck(label, max, ok ? 1 : 0, fail);

const NUMBER_RE = /\b\d+(?:[.,]\d+)?\s*(?:%|words?|pages?|slides?|minutes?|hours?|days?|weeks?|characters?|items?|steps?|ms|s|kb|mb|gb|\$|usd|eur)?\b/i;

function allText(bp: Blueprint): string {
  const l = (xs: { text: string }[]) => xs.map((x) => x.text);
  return [
    bp.overview.objective.text, bp.overview.background.text, bp.context.audience.text, bp.context.environment.text, bp.context.existingSituation.text,
    ...l(bp.requirements.functional), ...l(bp.requirements.nonFunctional), ...l(bp.requirements.constraints), ...l(bp.requirements.preferences), ...l(bp.requirements.exclusions),
    ...l(bp.execution.tasks), ...l(bp.execution.deliverables), bp.execution.outputFormat.text, bp.output.tone.text, bp.output.structure.text,
  ].join(". ");
}

function topicCovered(bp: Blueprint, topic: Topic): boolean {
  const any = (xs: { text: string }[], re: RegExp) => xs.some((x) => re.test(x.text));
  switch (topic) {
    case "audience": return filled(bp.context.audience.text);
    case "platform": return filled(bp.context.environment.text);
    case "format": return bp.execution.deliverables.length > 0 || filled(bp.execution.outputFormat.text);
    case "length": return filled(bp.output.structure.text);
    case "tone": return filled(bp.output.tone.text);
    case "language": return filled(bp.output.language.text);
    case "constraints": return bp.requirements.constraints.length > 0;
    case "exclusions": return bp.requirements.exclusions.length > 0;
    case "tech_stack": return bp.requirements.nonFunctional.length > 0;
    case "scope": return bp.requirements.functional.length > 0;
    case "examples": return bp.context.references.length > 0;
    case "success_criteria": return bp.quality.successConditions.length > 0;
    case "outcome": return bp.quality.successConditions.length > 0 || /desired outcome/i.test(bp.execution.objective.text);
    case "expertise_level": return /experience level/i.test(bp.context.audience.text);
    case "timeline": return any(bp.requirements.constraints, /timeline|deadline/i);
    case "data_source": return any(bp.context.references, /source/i);
    case "edge_cases": return any(bp.quality.acceptanceCriteria, /handles/i);
    case "background": return filled(bp.overview.background.text) || filled(bp.context.existingSituation.text);
  }
}

function dimensionChecks(key: QualityDimensionKey, bp: Blueprint, prompt: string, intent?: IntentAnalysis): Check[] {
  const functional = bp.requirements.functional.length;
  const totalReqs = functional + bp.requirements.nonFunctional.length + bp.requirements.preferences.length + bp.requirements.constraints.length;
  const text = allText(bp);
  switch (key) {
    case "clarity": {
      const obj = bp.overview.objective.text;
      const vague = detectAmbiguities(obj).filter((a) => !/very short/i.test(a.text)).length;
      return [
        boolCheck("Objective is stated (25+ characters)", 30, obj.trim().length >= 25, { suggestion: "Describe the objective in a full sentence: what should be produced, and why.", missing: "A clear objective", warn: { message: "Objective is missing or very short", explanation: "Without a clear objective the AI has to guess what success looks like.", severity: "critical" } }),
        boolCheck("A concrete deliverable is named", 25, bp.execution.deliverables.length > 0, { suggestion: "Name what you want back (e.g. an email, a report, working code).", missing: "A named deliverable" }),
        boolCheck("A role for the AI is defined", 15, filled(bp.execution.role.text), { suggestion: "Give the AI a role so it adopts the right expertise." }),
        ratioCheck("Objective avoids vague wording", 20, vague === 0 ? 1 : vague === 1 ? 0.5 : 0, { suggestion: "Replace vague words in the objective (e.g. 'good', 'stuff') with specifics.", warn: { message: "Objective contains vague wording", explanation: "Words like 'good' or 'something' can be read many ways.", severity: "warning" } }),
        boolCheck("Prompt has several distinct sections", 10, prompt.split("\n").filter((l) => l.trim()).length >= 4, { suggestion: "Add more detail so the prompt has distinct sections." }),
      ];
    }
    case "context":
      return [
        boolCheck("Audience is defined", 30, filled(bp.context.audience.text), { suggestion: "State who the result is for.", missing: "Audience", warn: { message: "No audience defined", explanation: "Tone, depth and examples depend on who will read or use the result.", severity: "warning" } }),
        boolCheck("Platform or environment is defined", 25, filled(bp.context.environment.text), { suggestion: "Say where the result will be used or published.", missing: "Platform or environment" }),
        boolCheck("Background or current situation is given", 25, filled(bp.overview.background.text) || filled(bp.context.existingSituation.text), { suggestion: "Add one or two sentences of background so the AI avoids generic advice.", missing: "Background" }),
        boolCheck("References or examples are given", 20, bp.context.references.length > 0, { suggestion: "Add an example or reference to match, if you have one." }),
      ];
    case "specificity": {
      const items = [...bp.requirements.functional, ...bp.requirements.nonFunctional, ...bp.requirements.constraints, ...bp.requirements.preferences, ...bp.execution.deliverables];
      const confirmed = items.filter((i) => i.source === "confirmed").length;
      const vagueInPrompt = detectAmbiguities(prompt).filter((a) => !/very short/i.test(a.text)).length;
      return [
        boolCheck("Contains measurable details (numbers, limits)", 25, NUMBER_RE.test(text), { suggestion: "Add measurable details such as a length, count, deadline or budget." }),
        boolCheck("At least one deliverable is listed", 20, bp.execution.deliverables.length > 0, { suggestion: "List the specific deliverables." }),
        ratioCheck("At least 3 specific requirements or constraints", 25, totalReqs / 3, { suggestion: "Add more specific requirements; three or more gives the AI firm direction." }),
        ratioCheck("Most items are confirmed by you, not inferred", 20, items.length ? confirmed / items.length / 0.5 : 0, { suggestion: "Review inferred items and confirm or edit the ones that matter.", warn: items.length && confirmed / items.length < 0.25 ? { message: "Most requirements are inferred, not confirmed", explanation: "Inferred items are Formiq's reading of your text. Confirm them so the prompt reflects what you actually want.", severity: "info" } : undefined }),
        boolCheck("Prompt text avoids vague wording", 10, vagueInPrompt === 0, { suggestion: "Remove vague words from the prompt (e.g. 'stuff', 'nice')." }),
      ];
    }
    case "coverage": {
      const important = (intent?.missingInformation ?? []).filter((m) => m.impact === "critical" || m.impact === "high");
      const covered = important.filter((m) => topicCovered(bp, m.topic));
      const uncovered = important.filter((m) => !topicCovered(bp, m.topic));
      const checks: Check[] = [
        boolCheck("At least one functional requirement", 30, functional >= 1, { suggestion: "Add at least one concrete requirement the result must satisfy." }),
        boolCheck("Three or more functional requirements", 20, functional >= 3, { suggestion: "Add more requirements to cover the task fully." }),
        boolCheck("Acceptance or success criteria beyond the default", 20, bp.quality.acceptanceCriteria.length + bp.quality.successConditions.length >= 2, { suggestion: "Add success conditions so you can tell when the result is good enough." }),
      ];
      if (intent) {
        checks.push(
          ratioCheck(`Important gaps resolved (${covered.length}/${important.length})`, 30, important.length ? covered.length / important.length : 1, {
            suggestion: `Resolve: ${uncovered.map((u) => u.topic.replace(/_/g, " ")).join(", ")}.`,
            missing: uncovered.map((u) => u.topic.replace(/_/g, " ")).join(", "),
            warn: { message: "Important information is still missing", explanation: `These were flagged as high-impact when your idea was analysed and are not yet in the blueprint: ${uncovered.map((u) => u.topic.replace(/_/g, " ")).join(", ")}.`, severity: "warning" },
          }),
        );
      }
      return checks;
    }
    case "constraints":
      return [
        boolCheck("At least one constraint is defined", 40, bp.requirements.constraints.length > 0, { suggestion: "Add limits such as length, budget, deadline or tools.", missing: "Constraints" }),
        boolCheck("Exclusions are defined", 25, bp.requirements.exclusions.length > 0, { suggestion: "State anything the result should avoid." }),
        boolCheck("Preferences or non-functional needs are defined", 20, bp.requirements.nonFunctional.length + bp.requirements.preferences.length > 0, { suggestion: "Add preferences such as style, performance or tooling." }),
        boolCheck("A constraint is measurable", 15, bp.requirements.constraints.some((c) => NUMBER_RE.test(c.text)), { suggestion: "Make at least one constraint measurable (e.g. 'under 200 words')." }),
      ];
    case "output":
      return [
        boolCheck("Deliverables are listed", 20, bp.execution.deliverables.length > 0, { suggestion: "List what the AI should hand back.", missing: "Deliverables", warn: { message: "No deliverable defined", explanation: "If you don't say what to produce, the AI will choose a form for you.", severity: "warning" } }),
        boolCheck("Output format is defined", 25, filled(bp.execution.outputFormat.text), { suggestion: "Specify the format (e.g. bullet list, table, email).", missing: "Output format" }),
        boolCheck("Tone is defined", 15, filled(bp.output.tone.text), { suggestion: "Choose a tone.", missing: "Tone" }),
        boolCheck("Language is defined", 10, filled(bp.output.language.text), { suggestion: "Confirm the output language." }),
        boolCheck("Length or structure is defined", 15, filled(bp.output.structure.text) || bp.output.detailLevel !== "standard", { suggestion: "State a length or structure.", missing: "Length or structure" }),
        boolCheck("Prompt includes an output/format section", 15, /output format|<output_format>|\bformat\b|\*\*format\*\*/i.test(prompt), { suggestion: "Add an output format so the prompt includes one." }),
      ];
    case "ambiguity": {
      const open = bp.quality.openQuestions.length;
      const assumed = bp.quality.assumptions.length;
      const vague = detectAmbiguities(prompt).filter((a) => !/very short/i.test(a.text)).length;
      return [
        ratioCheck(`Open questions resolved (${open} open)`, 40, 1 - Math.min(open, 3) / 3, { suggestion: "Answer the open questions in the blueprint.", missing: open ? `${open} open question(s)` : undefined, warn: { message: `${open} open question(s) remain`, explanation: "Open questions are included in the prompt as things the AI should confirm with you, which adds a round trip.", severity: "warning" } }),
        ratioCheck(`Few unconfirmed assumptions (${assumed})`, 30, 1 - Math.min(assumed, 4) / 4, { suggestion: "Confirm or replace assumptions with real answers.", warn: assumed >= 3 ? { message: `${assumed} assumptions are in use`, explanation: "Assumptions are defaults chosen when you answered 'I don't know'. Too many means the AI is working from guesses.", severity: "info" } : undefined }),
        ratioCheck(`Few vague phrases in the prompt (${vague})`, 30, 1 - Math.min(vague, 3) / 3, { suggestion: "Replace vague phrases with specifics." }),
      ];
    }
    case "contradictions": {
      const conflicts = detectContradictions(text);
      const reqSet = new Set(bp.requirements.functional.map((r) => normalizeForCompare(r.text)));
      const overlap = bp.requirements.exclusions.filter((e) => reqSet.has(normalizeForCompare(e.text)));
      const detail = bp.output.detailLevel;
      const mismatch = (detail === "concise" && /\b(detailed|in-depth|comprehensive|long)\b/i.test(bp.output.structure.text)) || (detail === "detailed" && /\b(very short|brief|concise)\b/i.test(bp.output.structure.text));
      return [
        ratioCheck(`No conflicting wording (${conflicts.length} found)`, 60, conflicts.length === 0 ? 1 : conflicts.length === 1 ? 0.2 : 0, {
          suggestion: `Resolve the conflict: ${conflicts.map((c) => c.between.join(" vs ")).join("; ")}.`,
          warn: { message: "Possible contradiction in the instructions", explanation: conflicts.map((c) => `${c.text} ("${c.between.join('" vs "')}")`).join("; ") + ". Conflicting instructions force the AI to pick one arbitrarily.", severity: "critical" },
        }),
        boolCheck("No item is both required and excluded", 20, overlap.length === 0, { suggestion: "Remove the item from either requirements or exclusions.", warn: { message: "An item is both required and excluded", explanation: "The same text appears in requirements and exclusions.", severity: "critical" } }),
        boolCheck("Detail level matches the length wording", 20, !mismatch, { suggestion: "Align the detail level with the length you asked for.", warn: { message: "Detail level conflicts with length wording", explanation: "The chosen detail level and the stated length point in opposite directions.", severity: "warning" } }),
      ];
    }
  }
}

function band(score: number): QualityReport["band"] {
  return score >= 85 ? "strong" : score >= 70 ? "good" : score >= 50 ? "needs-work" : "weak";
}

export function assessQuality(bp: Blueprint, promptText: string, intent?: IntentAnalysis, now: string = nowIso()): QualityReport {
  const dimensions: QualityDimension[] = [];
  const missing = new Set<string>();
  const suggestions: string[] = [];
  const warnings: QualityWarning[] = [];

  (Object.keys(DIMENSION_META) as QualityDimensionKey[]).forEach((key) => {
    const checks = dimensionChecks(key, bp, promptText, intent);
    const max = checks.reduce((s, c) => s + c.max, 0);
    const earned = checks.reduce((s, c) => s + c.earned, 0);
    const score = max ? Math.round((earned / max) * 100) : 0;
    const failed = checks.filter((c) => c.earned < c.max && c.fail);
    for (const c of failed) {
      if (c.fail!.missing) missing.add(c.fail!.missing);
      if (!suggestions.includes(c.fail!.suggestion)) suggestions.push(c.fail!.suggestion);
      const w = c.fail!.warn;
      if (w && c.earned < c.max * 0.5) warnings.push({ id: `${key}-${warnings.length + 1}`, dimension: key, ...w });
    }
    dimensions.push({
      key,
      label: DIMENSION_META[key].label,
      weight: DIMENSION_META[key].weight,
      score,
      explanation: score >= 85 ? "All or nearly all checks passed." : failed.length ? `${failed.length} check(s) lost points: ${failed.map((f) => f.label.replace(/\s*\(.*\)$/, "")).slice(0, 3).join("; ")}.` : "Some checks earned partial credit.",
      checks: checks.map((c) => ({ label: c.label, passed: c.earned >= c.max, points: c.earned, maxPoints: c.max })),
    });
  });

  const overall = Math.round(dimensions.reduce((s, d) => s + (d.score * d.weight) / 100, 0));
  const sevOrder = { critical: 0, warning: 1, info: 2 } as const;
  warnings.sort((a, b) => sevOrder[a.severity] - sevOrder[b.severity]);
  return {
    kind: "instruction-quality",
    rulesVersion: RULES_VERSION,
    overall,
    band: band(overall),
    dimensions,
    missingInformation: [...missing].slice(0, 30),
    suggestions: suggestions.slice(0, 30),
    warnings: warnings.slice(0, 40),
    evaluatedAt: now,
  };
}
