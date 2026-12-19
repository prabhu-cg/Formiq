import type { Blueprint, IntentAnalysis, QualityDimension, QualityDimensionKey, QualityReport, QualityWarning, Recommendation, SectionKey, Severity, Topic } from "@/schemas";
import { QUALITY_DIMENSIONS } from "@/schemas";
import { detectConflicts } from "@/blueprint/conflicts";
import { LIST_PATHS, findItem } from "@/blueprint/edit";
import { detectAmbiguities, detectContradictions, extractLimits } from "@/intent/heuristics";
import { nowIso } from "@/utils/id";
import { normalizeForCompare } from "@/utils/text";

/**
 * Layer A: deterministic INSTRUCTION quality assessment (rules v2.0).
 * It scores how complete, specific and consistent the instructions are using fixed rules. It is NOT a prediction
 * of how well any AI model will respond, and it is kept separate from the AI-assisted layer (see ./ai.ts).
 * Every point awarded or withheld is listed as a check.
 */

export const RULES_VERSION = "2.0";
export const QUALITY_DISCLAIMER =
  "This is an instruction quality assessment: it checks how complete, specific and consistent your instructions are using fixed rules. It does not predict how well any AI model will respond.";

type Dim = (typeof QUALITY_DIMENSIONS)[number];

export const DIMENSION_META: Record<Dim, { label: string; weight: number }> = {
  clarity: { label: "Objective clarity", weight: 12 },
  context: { label: "Context sufficiency", weight: 12 },
  specificity: { label: "Requirement specificity", weight: 12 },
  constraints: { label: "Constraint coverage", weight: 9 },
  consistency: { label: "Instruction consistency", weight: 9 },
  deliverables: { label: "Deliverable completeness", weight: 10 },
  output: { label: "Output format definition", weight: 12 },
  ambiguity: { label: "Ambiguity", weight: 8 },
  contradictions: { label: "Contradictions", weight: 8 },
  feasibility: { label: "Feasibility", weight: 8 },
};

interface Fail {
  suggestion: string;
  missing?: string;
  section?: SectionKey;
  warn?: { message: string; explanation: string; severity: Severity };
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
const ACTION_VERB = /\b(write|create|build|make|plan|explain|analy[sz]e|summari[sz]e|design|compare|list|draft|review|generate|translate|rewrite|develop|produce|outline|prepare|compose|recommend|evaluate|fix|debug|improve|teach|help)\b/i;
const FORMAT_WORD = /\b(email|report|table|list|outline|article|post|essay|plan|summary|code|script|story|poem|slides?|deck|brief|spec|checklist|json|markdown|document|page|guide|lesson|quiz|query|dashboard|wireframe)\b/i;
const ABSOLUTE = /\b(guarantee[sd]?|100\s?%|perfect(?:ly)?|never fail|always correct|flawless|zero errors|no mistakes)\b/i;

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
    case "compliance": return any(bp.requirements.constraints, /complian|regulat|gdpr|hipaa/i) || bp.extensions.length > 0;
    case "jurisdiction": return any([...bp.requirements.constraints, ...bp.requirements.nonFunctional], /jurisdiction|country|region|law/i) || bp.extensions.some((e) => e.items.some((i) => /jurisdiction/i.test(i.text)));
    case "integration": return any(bp.requirements.nonFunctional, /use:|integrat|api|connect/i) || any(bp.requirements.functional, /integrat|api|connect/i);
    case "budget": return any(bp.requirements.constraints, /budget|cost|spend/i);
    case "stakeholders": return /stakeholder|manager|leadership|investor|client|customer|team/i.test(bp.context.audience.text);
    case "brand_voice": return filled(bp.output.tone.text) || any(bp.context.references, /voice|brand/i);
    case "risk": return any(bp.requirements.constraints, /risk/i) || any(bp.requirements.exclusions, /./);
    case "team_size": return any(bp.requirements.nonFunctional, /team/i);
  }
}

const vague = (t: string) => detectAmbiguities(t).filter((a) => !/very short/i.test(a.text)).length;

function dimensionChecks(key: Dim, bp: Blueprint, prompt: string, intent?: IntentAnalysis): Check[] {
  const reqs = [...bp.requirements.functional, ...bp.requirements.nonFunctional, ...bp.requirements.preferences];
  const totalReqs = reqs.length + bp.requirements.constraints.length;
  const text = allText(bp);
  const conflicts = detectConflicts(bp);
  const obj = bp.overview.objective.text;

  switch (key) {
    case "clarity":
      return [
        boolCheck("Objective is stated (25+ characters)", 30, obj.trim().length >= 25, { suggestion: "Describe the objective in a full sentence: what should be produced, and why.", missing: "A clear objective", section: "overview", warn: { message: "Objective is missing or very short", explanation: "Without a clear objective the AI has to guess what success looks like.", severity: "critical" } }),
        boolCheck("Objective asks for something specific to do", 20, ACTION_VERB.test(obj), { suggestion: "Start the objective with what you want done (write, plan, compare, build…).", section: "overview" }),
        boolCheck("A concrete deliverable is named", 20, bp.execution.deliverables.length > 0, { suggestion: "Name what you want back (an email, a report, working code).", missing: "A named deliverable", section: "execution" }),
        ratioCheck("Objective avoids vague wording", 20, vague(obj) === 0 ? 1 : vague(obj) === 1 ? 0.5 : 0, { suggestion: "Replace vague words in the objective (like 'good' or 'stuff') with specifics.", section: "overview", warn: { message: "Objective contains vague wording", explanation: "Words like 'good' or 'something' can be read many ways.", severity: "warning" } }),
        boolCheck("Success is described", 10, bp.quality.successConditions.length > 0 || /desired outcome/i.test(bp.execution.objective.text), { suggestion: "Say what a good result achieves, so it can be judged.", section: "quality" }),
      ];
    case "context": {
      const important = (intent?.missingInformation ?? []).filter((m) => m.impact === "critical" || m.impact === "high");
      const covered = important.filter((m) => topicCovered(bp, m.topic));
      const uncovered = important.filter((m) => !topicCovered(bp, m.topic));
      const checks: Check[] = [
        boolCheck("Audience is defined", 25, filled(bp.context.audience.text), { suggestion: "State who the result is for.", missing: "Audience", section: "context", warn: { message: "No audience defined", explanation: "Tone, depth and examples depend on who will read or use the result.", severity: "warning" } }),
        boolCheck("Platform or environment is defined", 15, filled(bp.context.environment.text), { suggestion: "Say where the result will be used or published.", missing: "Platform or environment", section: "context" }),
        boolCheck("Background or current situation is given", 15, filled(bp.overview.background.text) || filled(bp.context.existingSituation.text), { suggestion: "Add one or two sentences of background so the AI avoids generic advice.", missing: "Background", section: "context" }),
        boolCheck("References or examples are given", 10, bp.context.references.length > 0, { suggestion: "Add an example or reference to match, if you have one.", section: "context" }),
      ];
      if (intent) {
        checks.push(ratioCheck(`Important gaps resolved (${covered.length}/${important.length})`, 25, important.length ? covered.length / important.length : 1, {
          suggestion: `Resolve: ${uncovered.map((u) => u.topic.replace(/_/g, " ")).join(", ")}.`,
          missing: uncovered.map((u) => u.topic.replace(/_/g, " ")).join(", "),
          section: "context",
          warn: { message: "Important information is still missing", explanation: `These were flagged as high-impact when your idea was analysed and are not yet in the blueprint: ${uncovered.map((u) => u.topic.replace(/_/g, " ")).join(", ")}.`, severity: "warning" },
        }));
      }
      if (bp.industry) {
        checks.push(boolCheck("Industry considerations are present", 10, bp.extensions.length > 0 && bp.extensions.some((e) => e.items.length > 0), { suggestion: "Keep the industry considerations in the blueprint (compliance, disclaimers, jurisdiction).", section: "requirements" }));
      }
      return checks;
    }
    case "specificity": {
      const items = [...bp.requirements.functional, ...bp.requirements.nonFunctional, ...bp.requirements.constraints, ...bp.requirements.preferences, ...bp.execution.deliverables];
      const confirmed = items.filter((i) => i.source === "confirmed").length;
      const prioritised = reqs.filter((r) => r.priority).length;
      return [
        boolCheck("Contains measurable details (numbers, limits)", 25, NUMBER_RE.test(text), { suggestion: "Add measurable details such as a length, count, deadline or budget.", section: "requirements" }),
        ratioCheck("At least 3 specific requirements or constraints", 25, totalReqs / 3, { suggestion: "Add more specific requirements; three or more gives the AI firm direction.", section: "requirements" }),
        ratioCheck("Most items are confirmed by you, not inferred", 20, items.length ? confirmed / items.length / 0.5 : 0, { suggestion: "Review inferred items and confirm or edit the ones that matter.", section: "requirements", warn: items.length && confirmed / items.length < 0.25 ? { message: "Most requirements are inferred, not confirmed", explanation: "Inferred items are Formiq's reading of your text. Confirm them so the prompt reflects what you actually want.", severity: "info" } : undefined }),
        ratioCheck("Requirements are prioritised", 15, reqs.length === 0 ? 0 : reqs.length === 1 ? 1 : prioritised / reqs.length, { suggestion: "Mark which requirements are Must, Should and Could so the AI knows what to protect.", section: "requirements" }),
        boolCheck("Requirement wording avoids vague terms", 15, vague(reqs.map((r) => r.text).join(". ")) === 0, { suggestion: "Remove vague words from the requirements (like 'nice' or 'stuff').", section: "requirements" }),
      ];
    }
    case "constraints":
      return [
        boolCheck("At least one constraint is defined", 35, bp.requirements.constraints.length > 0, { suggestion: "Add limits such as length, budget, deadline or tools.", missing: "Constraints", section: "requirements" }),
        boolCheck("Exclusions are defined", 20, bp.requirements.exclusions.length > 0, { suggestion: "State anything the result should avoid.", section: "requirements" }),
        boolCheck("A constraint is measurable", 20, bp.requirements.constraints.some((c) => NUMBER_RE.test(c.text)), { suggestion: "Make at least one constraint measurable (for example 'under 200 words').", section: "requirements" }),
        boolCheck("Preferences or quality needs are defined", 15, bp.requirements.nonFunctional.length + bp.requirements.preferences.length > 0, { suggestion: "Add preferences such as style, performance or tooling.", section: "requirements" }),
        boolCheck("Length or format is bounded", 10, filled(bp.output.structure.text) || bp.requirements.constraints.some((c) => extractLimits(c.text).max.length > 0), { suggestion: "Bound the length or format so the answer is neither thin nor bloated.", section: "output" }),
      ];
    case "consistency": {
      const cycle = conflicts.filter((c) => c.kind === "cycle");
      const detail = conflicts.filter((c) => c.kind === "detail");
      const norms = reqs.map((r) => normalizeForCompare(r.text));
      const dupes = norms.length - new Set(norms).size;
      const anyP = reqs.some((r) => r.priority);
      const allMust = anyP && reqs.every((r) => r.priority === "must");
      return [
        boolCheck("No dependency loops", 30, cycle.length === 0, { suggestion: "Break the loop between requirements that depend on each other.", section: "requirements", warn: { message: "Requirements depend on each other in a loop", explanation: "None of the requirements in a loop can start, so the instructions cannot all be followed in order.", severity: "critical" } }),
        boolCheck("Level of detail matches the stated length", 30, detail.length === 0, { suggestion: "Align the level of detail with the length you asked for.", section: "output", warn: { message: "Level of detail conflicts with the length", explanation: "The chosen level of detail and the stated length point in opposite directions.", severity: "warning" } }),
        boolCheck("No duplicated requirements", 20, dupes === 0, { suggestion: "Remove requirements that say the same thing twice.", section: "requirements" }),
        boolCheck("Priorities are used meaningfully", 20, !allMust, { suggestion: "Not everything can be a Must. Mark the true essentials and downgrade the rest.", section: "requirements" }),
      ];
    }
    case "deliverables": {
      const mentioned = bp.execution.deliverables.filter((d) => [...bp.execution.tasks, ...bp.execution.approach].some((t) => normalizeForCompare(t.text).includes(normalizeForCompare(d.text).slice(0, 14)) || t.text.toLowerCase().includes(d.text.toLowerCase())));
      return [
        boolCheck("At least one deliverable is listed", 35, bp.execution.deliverables.length > 0, { suggestion: "List what the AI should hand back.", missing: "Deliverables", section: "execution", warn: { message: "No deliverable defined", explanation: "If you don't say what to produce, the AI will choose a form for you.", severity: "warning" } }),
        boolCheck("Tasks exist to produce the deliverables", 20, bp.execution.tasks.length > 0 && (bp.execution.deliverables.length === 0 || mentioned.length > 0 || bp.execution.tasks.length >= bp.execution.deliverables.length), { suggestion: "Add a task for each deliverable so the work is broken down.", section: "execution" }),
        ratioCheck("Acceptance criteria cover the deliverables", 25, bp.execution.deliverables.length === 0 ? 0 : Math.min(1, bp.quality.acceptanceCriteria.length / Math.max(1, Math.ceil(bp.execution.deliverables.length / 2))), { suggestion: "Add an acceptance criterion for each main deliverable.", section: "quality" }),
        boolCheck("Deliverables name a type or format", 20, [...bp.execution.deliverables.map((d) => d.text), bp.execution.outputFormat.text].some((t) => FORMAT_WORD.test(t)), { suggestion: "Name the type of each deliverable (email, table, code, outline…).", section: "execution" }),
      ];
    }
    case "output":
      return [
        boolCheck("Output format is defined", 30, filled(bp.execution.outputFormat.text), { suggestion: "Specify the format (a bullet list, a table, an email).", missing: "Output format", section: "execution" }),
        boolCheck("Tone is defined", 15, filled(bp.output.tone.text), { suggestion: "Choose a tone.", missing: "Tone", section: "output" }),
        boolCheck("Language is defined", 10, filled(bp.output.language.text), { suggestion: "Confirm the output language.", section: "output" }),
        boolCheck("Length or structure is defined", 25, filled(bp.output.structure.text) || bp.output.detailLevel !== "standard", { suggestion: "State a length or structure.", missing: "Length or structure", section: "output" }),
        boolCheck("Prompt includes an output or format section", 20, /output format|<output_format>|\bformat\b|\*\*format\*\*|response format|## output/i.test(prompt), { suggestion: "Add an output format so the prompt includes one.", section: "execution" }),
      ];
    case "ambiguity": {
      const open = bp.quality.openQuestions.length;
      const assumed = bp.quality.assumptions.length;
      const v = vague(prompt);
      return [
        ratioCheck(`Open questions resolved (${open} open)`, 40, 1 - Math.min(open, 3) / 3, { suggestion: "Answer the open questions in the blueprint.", missing: open ? `${open} open question(s)` : undefined, section: "quality", warn: { message: `${open} open question(s) remain`, explanation: "Open questions are included in the prompt as things the AI should confirm with you, which adds a round trip.", severity: "warning" } }),
        ratioCheck(`Few unconfirmed assumptions (${assumed})`, 30, 1 - Math.min(assumed, 4) / 4, { suggestion: "Confirm or replace assumptions with real answers.", section: "quality", warn: assumed >= 3 ? { message: `${assumed} assumptions are in use`, explanation: "Assumptions are defaults chosen when you answered 'I don't know'. Too many means the AI is working from guesses.", severity: "info" } : undefined }),
        ratioCheck(`Few vague phrases in the prompt (${v})`, 30, 1 - Math.min(v, 3) / 3, { suggestion: "Replace vague phrases with specifics.", section: "requirements" }),
      ];
    }
    case "contradictions": {
      const intra = detectContradictions(text, bp.execution.deliverables.length).filter((c) => c.kind !== "feasibility");
      const cross = conflicts.filter((c) => c.kind === "wording" || c.kind === "numeric");
      const overlap = conflicts.filter((c) => c.kind === "overlap");
      const unresolved = bp.quality.openQuestions.filter((q) => /^Resolve:/i.test(q.text)).length;
      const n = new Set([...intra.map((c) => c.between.join("|")), ...cross.map((c) => c.id)]).size;
      return [
        ratioCheck(`No conflicting wording (${n} found)`, 60, n === 0 ? 1 : n === 1 ? 0.2 : 0, {
          suggestion: `Resolve the conflict: ${[...intra.map((c) => c.between.join(" vs ")), ...cross.map((c) => c.title)].slice(0, 3).join("; ")}.`,
          section: "requirements",
          warn: { message: "Possible contradiction in the instructions", explanation: [...intra.map((c) => `${c.text} ("${c.between.join('" vs "')}")`), ...cross.map((c) => c.description)].join("; ") + ". Conflicting instructions force the AI to pick one arbitrarily.", severity: "critical" },
        }),
        boolCheck("No item is both required and excluded", 25, overlap.length === 0, { suggestion: "Remove the item from either requirements or exclusions.", section: "requirements", warn: { message: "An item is both required and excluded", explanation: "The same idea appears in requirements and exclusions.", severity: "critical" } }),
        boolCheck("Contradictions flagged at the start are resolved", 15, unresolved === 0, { suggestion: "Answer the 'Resolve:' open questions in the blueprint.", section: "quality" }),
      ];
    }
    case "feasibility": {
      const words = extractLimits(text).max.find((m) => m.unit === "word");
      const musts = reqs.filter((r) => r.priority === "must" || !r.priority).length;
      const delivs = bp.execution.deliverables.length;
      const urgent = /\b(?:today|asap|urgent(?:ly)?|within the hour)\b/i.test(text) && /\b(?:comprehensive|exhaustive|end-to-end|in-depth)\b/i.test(text);
      return [
        boolCheck("The length limit is realistic for the deliverables", 30, !words || delivs < 2 || words.n / delivs >= 60, { suggestion: "Raise the length limit or reduce the number of deliverables.", section: "requirements", warn: { message: "The length limit looks too tight for the work", explanation: `${words?.n} words across ${delivs} deliverables leaves very little for each.`, severity: "warning" } }),
        ratioCheck("The scope is manageable in one answer", 25, musts <= 12 ? 1 : Math.max(0, 1 - (musts - 12) / 12), { suggestion: "That is a lot of requirements for one answer. Split the work into stages or mark some as Should or Could.", section: "requirements" }),
        boolCheck("No impossible promises", 20, !ABSOLUTE.test(text), { suggestion: "Remove absolute claims (like 'guarantee' or '100%'); no AI answer can promise them.", section: "requirements", warn: { message: "The instructions ask for an absolute guarantee", explanation: "Words such as 'guarantee' or 'perfect' set a bar no AI answer can be certain to meet.", severity: "warning" } }),
        boolCheck("Urgency and scope are compatible", 15, !urgent, { suggestion: "Reduce the scope or relax the deadline; the two pull in opposite directions.", section: "requirements" }),
        boolCheck("The detail level suits the task's size", 10, !(bp.overview.complexity === "complex" && bp.output.detailLevel === "concise"), { suggestion: "A complex task rarely fits a concise style; try Balanced or Detailed.", section: "output" }),
      ];
    }
  }
}

function band(score: number): QualityReport["band"] {
  return score >= 85 ? "strong" : score >= 70 ? "good" : score >= 50 ? "needs-work" : "weak";
}

function severityFor(score: number): Severity | undefined {
  if (score >= 85) return undefined;
  return score >= 70 ? "info" : score >= 50 ? "warning" : "critical";
}

export function assessQuality(bp: Blueprint, promptText: string, intent?: IntentAnalysis, now: string = nowIso()): QualityReport {
  const dimensions: QualityDimension[] = [];
  const missing = new Set<string>();
  const recommendations: Recommendation[] = [];
  const warnings: QualityWarning[] = [];

  QUALITY_DIMENSIONS.forEach((key) => {
    const checks = dimensionChecks(key, bp, promptText, intent);
    const max = checks.reduce((s, c) => s + c.max, 0);
    const earned = checks.reduce((s, c) => s + c.earned, 0);
    const score = max ? Math.round((earned / max) * 100) : 0;
    const failed = checks.filter((c) => c.earned < c.max && c.fail);
    for (const c of failed) {
      const f = c.fail!;
      if (f.missing) missing.add(f.missing);
      if (!recommendations.some((r) => r.text === f.suggestion)) {
        const lost = c.max - c.earned;
        recommendations.push({ text: f.suggestion, dimension: key, ...(f.section ? { section: f.section } : {}), priority: lost >= 20 ? "high" : lost >= 10 ? "medium" : "low" });
      }
      if (f.warn && c.earned < c.max * 0.5) warnings.push({ id: `${key}-${warnings.length + 1}`, dimension: key, ...f.warn });
    }
    dimensions.push({
      key,
      label: DIMENSION_META[key].label,
      weight: DIMENSION_META[key].weight,
      score,
      severity: severityFor(score),
      explanation: score >= 85 ? "All or nearly all checks passed." : failed.length ? `${failed.length} check(s) lost points: ${failed.map((f) => f.label.replace(/\s*\(.*\)$/, "")).slice(0, 3).join("; ")}.` : "Some checks earned partial credit.",
      checks: checks.map((c) => ({ label: c.label, passed: c.earned >= c.max, points: c.earned, maxPoints: c.max })),
    });
  });

  const overall = Math.round(dimensions.reduce((s, d) => s + (d.score * d.weight) / 100, 0));
  const sev = { critical: 0, warning: 1, info: 2 } as const;
  const rank = { high: 0, medium: 1, low: 2 } as const;
  warnings.sort((a, b) => sev[a.severity] - sev[b.severity]);
  recommendations.sort((a, b) => rank[a.priority] - rank[b.priority]);
  void LIST_PATHS;
  void findItem;
  return {
    kind: "instruction-quality",
    rulesVersion: RULES_VERSION,
    overall,
    band: band(overall),
    dimensions,
    missingInformation: [...missing].slice(0, 30),
    suggestions: recommendations.map((r) => r.text).slice(0, 30),
    recommendations: recommendations.slice(0, 30),
    warnings: warnings.slice(0, 40),
    evaluatedAt: now,
  };
}

export type { QualityDimensionKey };
