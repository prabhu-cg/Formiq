import type { Blueprint, IntentAnalysis, SectionKey } from "@/schemas";
import { SECTION_LABELS } from "@/schemas";
import { detectConflicts } from "./conflicts";
import { countBySource } from "./edit";

/** Deterministic report on how finished a blueprint is. Free of AI, so it can run on every edit. */

export interface SectionCompleteness {
  key: SectionKey;
  label: string;
  percent: number;
  /** What is missing, written as an instruction. */
  missing: string[];
}

export interface CompletenessReport {
  overall: number;
  sections: SectionCompleteness[];
  stats: {
    confirmedShare: number;
    confirmed: number;
    inferred: number;
    assumptions: number;
    openQuestions: number;
    conflicts: number;
    prioritised: number;
    totalRequirements: number;
  };
  /** True when nothing blocks approving with confidence. */
  ready: boolean;
  blockers: string[];
}

const filled = (t: string) => t.trim().length > 0;

export function completenessReport(bp: Blueprint, _intent?: IntentAnalysis): CompletenessReport {
  void _intent;
  type Check = [boolean, string, number]; // [satisfied, what to do, weight]
  const checks: Record<SectionKey, Check[]> = {
    overview: [
      [filled(bp.overview.objective.text), "State the objective.", 3],
      [filled(bp.overview.background.text), "Add a line of background.", 1],
    ],
    context: [
      [filled(bp.context.audience.text), "Say who it is for.", 3],
      [filled(bp.context.environment.text), "Say where it will be used.", 2],
      [filled(bp.context.existingSituation.text), "Describe the current situation.", 1],
      [bp.context.references.length > 0, "Add an example or reference to match.", 1],
    ],
    requirements: [
      [bp.requirements.functional.length > 0, "Add at least one thing it must do.", 3],
      [bp.requirements.constraints.length > 0, "Add at least one limit or constraint.", 2],
      [bp.requirements.exclusions.length > 0, "Say what to avoid.", 1],
      [bp.requirements.nonFunctional.length + bp.requirements.preferences.length > 0, "Add a quality need or preference.", 1],
    ],
    execution: [
      [filled(bp.execution.role.text), "Give the AI a role.", 1],
      [bp.execution.tasks.length > 0, "List the tasks.", 2],
      [bp.execution.deliverables.length > 0, "List what should be handed back.", 3],
      [filled(bp.execution.outputFormat.text), "Choose an output format.", 2],
    ],
    quality: [
      [bp.quality.acceptanceCriteria.length > 0, "Add an acceptance criterion.", 3],
      [bp.quality.successConditions.length > 0, "Describe what success looks like.", 2],
      [bp.quality.openQuestions.length === 0, `Resolve the ${bp.quality.openQuestions.length} open question(s).`, 2],
    ],
    output: [
      [filled(bp.output.tone.text), "Choose a tone.", 2],
      [filled(bp.output.language.text), "Confirm the language.", 1],
      [filled(bp.output.structure.text), "State a length or structure.", 2],
    ],
  };
  const sections = (Object.keys(checks) as SectionKey[]).map((key) => {
    const list = checks[key];
    const total = list.reduce((s, c) => s + c[2], 0);
    const got = list.reduce((s, c) => s + (c[0] ? c[2] : 0), 0);
    return { key, label: SECTION_LABELS[key], percent: Math.round((got / total) * 100), missing: list.filter((c) => !c[0]).map((c) => c[1]) };
  });
  const weights: Record<SectionKey, number> = { overview: 1, context: 2, requirements: 3, execution: 3, quality: 2, output: 1.5 };
  const wTotal = Object.values(weights).reduce((a, b) => a + b, 0);
  const overall = Math.round(sections.reduce((s, x) => s + x.percent * weights[x.key], 0) / wTotal);

  const src = countBySource(bp);
  const conflicts = detectConflicts(bp);
  const reqs = [...bp.requirements.functional, ...bp.requirements.nonFunctional, ...bp.requirements.preferences];
  const total = src.confirmed + src.inferred + src.assumption;
  const blockers: string[] = [];
  if (!filled(bp.overview.objective.text)) blockers.push("There is no objective.");
  for (const c of conflicts.filter((x) => x.severity === "critical")) blockers.push(c.title);
  return {
    overall,
    sections,
    stats: {
      confirmedShare: total ? Math.round((src.confirmed / total) * 100) : 0,
      confirmed: src.confirmed,
      inferred: src.inferred,
      assumptions: src.assumption,
      openQuestions: bp.quality.openQuestions.length,
      conflicts: conflicts.length,
      prioritised: reqs.filter((r) => r.priority).length,
      totalRequirements: reqs.length,
    },
    ready: blockers.length === 0 && overall >= 60,
    blockers,
  };
}
