import type { Blueprint, BlueprintItem } from "@/schemas";
import { normalizeForCompare } from "@/utils/text";
import { FIELD_PATHS, LIST_PATHS, getField, type FieldPath, type ListPath } from "./edit";

/** Compare two blueprints (for example the current draft against an approved snapshot). Pure and deterministic. */

export const LABELS: Record<ListPath | FieldPath, string> = {
  "overview.objective": "Objective",
  "overview.background": "Background",
  "context.audience": "Audience",
  "context.environment": "Environment",
  "context.existingSituation": "Current situation",
  "context.references": "References",
  "requirements.functional": "Must do",
  "requirements.nonFunctional": "Quality needs",
  "requirements.constraints": "Constraints",
  "requirements.preferences": "Preferences",
  "requirements.exclusions": "Avoid",
  "execution.role": "AI role",
  "execution.objective": "Task objective",
  "execution.approach": "Approach",
  "execution.tasks": "Tasks",
  "execution.deliverables": "Deliverables",
  "execution.outputFormat": "Output format",
  "quality.acceptanceCriteria": "Acceptance criteria",
  "quality.successConditions": "Success conditions",
  "quality.assumptions": "Assumptions",
  "quality.openQuestions": "Open questions",
  "output.tone": "Tone",
  "output.language": "Language",
  "output.structure": "Length and structure",
};

export type ChangeKind = "added" | "removed" | "changed";

export interface BlueprintChange {
  area: string;
  kind: ChangeKind;
  before?: string;
  after?: string;
  /** Extra detail, e.g. "priority: should → must". */
  note?: string;
}

export interface BlueprintDiff {
  changes: BlueprintChange[];
  counts: Record<ChangeKind, number>;
  identical: boolean;
}

function listOf(bp: Blueprint, path: ListPath): BlueprintItem[] {
  const [a, b] = path.split(".");
  return (bp as unknown as Record<string, Record<string, BlueprintItem[]>>)[a][b];
}

const meta = (i: BlueprintItem) => [i.priority && `priority ${i.priority}`, i.group && `group ${i.group}`, i.dependsOn?.length ? `${i.dependsOn.length} dependenc${i.dependsOn.length > 1 ? "ies" : "y"}` : null, `marked ${i.source}`].filter(Boolean).join(", ");

export function diffBlueprints(a: Blueprint, b: Blueprint): BlueprintDiff {
  const changes: BlueprintChange[] = [];

  for (const f of FIELD_PATHS) {
    const x = getField(a, f);
    const y = getField(b, f);
    if (x.text.trim() === y.text.trim()) {
      if (x.text.trim() && x.source !== y.source) changes.push({ area: LABELS[f], kind: "changed", before: x.text, after: y.text, note: `marked ${x.source} → ${y.source}` });
      continue;
    }
    if (!x.text.trim()) changes.push({ area: LABELS[f], kind: "added", after: y.text });
    else if (!y.text.trim()) changes.push({ area: LABELS[f], kind: "removed", before: x.text });
    else changes.push({ area: LABELS[f], kind: "changed", before: x.text, after: y.text });
  }

  for (const path of LIST_PATHS) {
    const la = listOf(a, path);
    const lb = listOf(b, path);
    const matched = new Set<string>();
    for (const x of la) {
      const y = lb.find((i) => i.id === x.id) ?? lb.find((i) => !matched.has(i.id) && normalizeForCompare(i.text) === normalizeForCompare(x.text));
      if (!y) {
        changes.push({ area: LABELS[path], kind: "removed", before: x.text });
        continue;
      }
      matched.add(y.id);
      const textChanged = x.text.trim() !== y.text.trim();
      const metaChanged = meta(x) !== meta(y);
      if (textChanged || metaChanged) changes.push({ area: LABELS[path], kind: "changed", before: x.text, after: y.text, note: metaChanged ? `${meta(x)} → ${meta(y)}` : undefined });
    }
    for (const y of lb) if (!matched.has(y.id)) changes.push({ area: LABELS[path], kind: "added", after: y.text });
  }

  const ea = new Map(a.extensions.map((e) => [e.title, e]));
  for (const e of b.extensions) {
    const old = ea.get(e.title);
    if (!old) changes.push({ area: e.title, kind: "added", after: `${e.items.length} item(s)` });
    else {
      const have = new Set(old.items.map((i) => normalizeForCompare(i.text)));
      const now = new Set(e.items.map((i) => normalizeForCompare(i.text)));
      for (const i of e.items) if (!have.has(normalizeForCompare(i.text))) changes.push({ area: e.title, kind: "added", after: i.text });
      for (const i of old.items) if (!now.has(normalizeForCompare(i.text))) changes.push({ area: e.title, kind: "removed", before: i.text });
    }
  }
  for (const e of a.extensions) if (!b.extensions.some((x) => x.title === e.title)) changes.push({ area: e.title, kind: "removed", before: `${e.items.length} item(s)` });

  if (a.output.detailLevel !== b.output.detailLevel) changes.push({ area: "Level of detail", kind: "changed", before: a.output.detailLevel, after: b.output.detailLevel });
  if (a.overview.category !== b.overview.category) changes.push({ area: "Category", kind: "changed", before: a.overview.category, after: b.overview.category });
  if (a.overview.complexity !== b.overview.complexity) changes.push({ area: "Complexity", kind: "changed", before: a.overview.complexity, after: b.overview.complexity });

  const counts = { added: 0, removed: 0, changed: 0 };
  for (const c of changes) counts[c.kind]++;
  return { changes, counts, identical: changes.length === 0 };
}
