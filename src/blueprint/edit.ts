import { BlueprintSchema, SECTION_KEYS } from "@/schemas";
import type { Blueprint, BlueprintField, BlueprintItem, SectionKey, Source } from "@/schemas";
import { newId, nowIso } from "@/utils/id";
import { normalizeForCompare, truncate } from "@/utils/text";

/** Immutable blueprint edit operations. Any change after approval clears the approval. */

export type ListPath =
  | "context.references"
  | "requirements.functional"
  | "requirements.nonFunctional"
  | "requirements.constraints"
  | "requirements.preferences"
  | "requirements.exclusions"
  | "execution.approach"
  | "execution.tasks"
  | "execution.deliverables"
  | "quality.acceptanceCriteria"
  | "quality.successConditions"
  | "quality.assumptions"
  | "quality.openQuestions";

export type FieldPath =
  | "overview.objective"
  | "overview.background"
  | "context.audience"
  | "context.environment"
  | "context.existingSituation"
  | "execution.role"
  | "execution.objective"
  | "execution.outputFormat"
  | "output.tone"
  | "output.language"
  | "output.structure";

type Bag = Record<string, unknown>;

function clone(bp: Blueprint): Blueprint {
  return structuredClone(bp);
}

function listOf(bp: Blueprint, path: ListPath): BlueprintItem[] {
  const [a, b] = path.split(".");
  return (bp as unknown as Record<string, Bag>)[a][b] as BlueprintItem[];
}

function fieldHolder(bp: Blueprint, path: FieldPath): { holder: Bag; key: string } {
  const [a, b] = path.split(".");
  return { holder: (bp as unknown as Record<string, Bag>)[a], key: b };
}

function touched(bp: Blueprint): Blueprint {
  bp.approved = false;
  delete bp.approvedAt;
  return bp;
}

export function addItem(bp: Blueprint, path: ListPath, text: string, source: Source = "confirmed"): Blueprint {
  const t = text.trim();
  if (!t) return bp;
  const next = clone(bp);
  const list = listOf(next, path);
  const n = normalizeForCompare(t);
  if (list.some((x) => normalizeForCompare(x.text) === n)) return bp;
  list.push({ id: newId("bp"), text: truncate(t, 1000), source });
  return touched(next);
}

export function removeItem(bp: Blueprint, path: ListPath, id: string): Blueprint {
  const next = clone(bp);
  const list = listOf(next, path);
  const i = list.findIndex((x) => x.id === id);
  if (i < 0) return bp;
  list.splice(i, 1);
  return touched(next);
}

/** Editing an item's text makes it a user-confirmed requirement. */
export function updateItem(bp: Blueprint, path: ListPath, id: string, text: string): Blueprint {
  const t = text.trim();
  if (!t) return removeItem(bp, path, id);
  const next = clone(bp);
  const item = listOf(next, path).find((x) => x.id === id);
  if (!item) return bp;
  item.text = truncate(t, 1000);
  item.source = "confirmed";
  return touched(next);
}

export function setItemSource(bp: Blueprint, path: ListPath, id: string, source: Source): Blueprint {
  const next = clone(bp);
  const item = listOf(next, path).find((x) => x.id === id);
  if (!item || item.source === source) return bp;
  item.source = source;
  return touched(next);
}

export function moveItem(bp: Blueprint, path: ListPath, id: string, dir: -1 | 1): Blueprint {
  const next = clone(bp);
  const list = listOf(next, path);
  const i = list.findIndex((x) => x.id === id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= list.length) return bp;
  [list[i], list[j]] = [list[j], list[i]];
  return touched(next);
}

export function getField(bp: Blueprint, path: FieldPath): BlueprintField {
  const { holder, key } = fieldHolder(bp, path);
  return holder[key] as BlueprintField;
}

/** Setting text confirms it; clearing text returns the field to "inferred / not provided". */
export function setField(bp: Blueprint, path: FieldPath, text: string): Blueprint {
  const next = clone(bp);
  const { holder, key } = fieldHolder(next, path);
  const t = text.trim();
  holder[key] = { text: truncate(t, 1200), source: t ? "confirmed" : "inferred" } satisfies BlueprintField;
  return touched(next);
}

export function setFieldSource(bp: Blueprint, path: FieldPath, source: Source): Blueprint {
  const next = clone(bp);
  const f = fieldHolder(next, path);
  const field = f.holder[f.key] as BlueprintField;
  if (!field.text.trim() || field.source === source) return bp;
  field.source = source;
  return touched(next);
}

export function setOverview(bp: Blueprint, patch: Partial<Pick<Blueprint["overview"], "name" | "category" | "secondaryCategories" | "complexity">>): Blueprint {
  const next = clone(bp);
  Object.assign(next.overview, patch);
  if (!next.overview.name.trim()) next.overview.name = bp.overview.name;
  return touched(next);
}

export function setDetailLevel(bp: Blueprint, detailLevel: Blueprint["output"]["detailLevel"]): Blueprint {
  const next = clone(bp);
  next.output.detailLevel = detailLevel;
  return touched(next);
}

export function moveSection(bp: Blueprint, key: SectionKey, dir: -1 | 1): Blueprint {
  const next = clone(bp);
  const i = next.sectionOrder.indexOf(key);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= next.sectionOrder.length) return bp;
  [next.sectionOrder[i], next.sectionOrder[j]] = [next.sectionOrder[j], next.sectionOrder[i]];
  return touched(next);
}

/** Answer an open question: it leaves the open list and becomes a confirmed requirement. */
export function resolveOpenQuestion(bp: Blueprint, id: string, answer: string): Blueprint {
  const a = answer.trim();
  const q = bp.quality.openQuestions.find((x) => x.id === id);
  if (!q || !a) return bp;
  const topic = q.text.replace(/^Not yet specified:\s*/i, "").replace(/^Resolve:\s*/i, "");
  const withoutQ = removeItem(bp, "quality.openQuestions", id);
  return addItem(withoutQ, "requirements.functional", `${topic}: ${a}`, "confirmed");
}

export function approve(bp: Blueprint): Blueprint {
  const next = clone(bp);
  next.approved = true;
  next.approvedAt = nowIso();
  return next;
}

export function unapprove(bp: Blueprint): Blueprint {
  return touched(clone(bp));
}

/** Blocking problems that prevent approval. */
export function approvalIssues(bp: Blueprint): string[] {
  const issues: string[] = [];
  if (!bp.overview.objective.text.trim()) issues.push("Add an objective.");
  if (!bp.overview.name.trim()) issues.push("Give the project a name.");
  return issues;
}

export function countBySource(bp: Blueprint): Record<Source, number> {
  const c: Record<Source, number> = { confirmed: 0, inferred: 0, assumption: 0 };
  const fields: FieldPath[] = ["overview.objective", "overview.background", "context.audience", "context.environment", "context.existingSituation", "execution.role", "execution.objective", "execution.outputFormat", "output.tone", "output.language", "output.structure"];
  for (const f of fields) {
    const fl = getField(bp, f);
    if (fl.text.trim()) c[fl.source]++;
  }
  const lists: ListPath[] = ["context.references", "requirements.functional", "requirements.nonFunctional", "requirements.constraints", "requirements.preferences", "requirements.exclusions", "execution.approach", "execution.tasks", "execution.deliverables", "quality.acceptanceCriteria", "quality.successConditions", "quality.assumptions", "quality.openQuestions"];
  for (const l of lists) for (const i of listOf(bp, l)) c[i.source]++;
  return c;
}

const SECTION_FIELDS: Record<SectionKey, { fields: FieldPath[]; lists: ListPath[] }> = {
  overview: { fields: ["overview.objective", "overview.background"], lists: [] },
  context: { fields: ["context.audience", "context.environment", "context.existingSituation"], lists: ["context.references"] },
  requirements: { fields: [], lists: ["requirements.functional", "requirements.nonFunctional", "requirements.constraints", "requirements.preferences", "requirements.exclusions"] },
  execution: { fields: ["execution.role", "execution.objective", "execution.outputFormat"], lists: ["execution.approach", "execution.tasks", "execution.deliverables"] },
  quality: { fields: [], lists: ["quality.acceptanceCriteria", "quality.successConditions", "quality.assumptions", "quality.openQuestions"] },
  output: { fields: ["output.tone", "output.language", "output.structure"], lists: [] },
};

/**
 * Replace one section with freshly generated content while protecting the user's work:
 * confirmed items/fields are kept; inferred and assumed ones are replaced.
 */
export function mergeRegeneratedSection(current: Blueprint, fresh: Blueprint, section: SectionKey): Blueprint {
  const next = clone(current);
  const spec = SECTION_FIELDS[section];
  for (const f of spec.fields) {
    const cur = getField(next, f);
    if (cur.source !== "confirmed" || !cur.text.trim()) {
      const { holder, key } = fieldHolder(next, f);
      holder[key] = structuredClone(getField(fresh, f));
    }
  }
  for (const l of spec.lists) {
    const kept = listOf(next, l).filter((i) => i.source === "confirmed");
    const have = new Set(kept.map((i) => normalizeForCompare(i.text)));
    const added = listOf(fresh, l).filter((i) => !have.has(normalizeForCompare(i.text))).map((i) => ({ ...i, id: newId("bp") }));
    const [a, b] = l.split(".");
    ((next as unknown as Record<string, Bag>)[a][b] as BlueprintItem[]) = [...kept, ...added];
  }
  return touched(next);
}

/** Validate untrusted blueprint JSON. */
export function validateBlueprint(x: unknown): { ok: true; blueprint: Blueprint } | { ok: false; error: string } {
  const r = BlueprintSchema.safeParse(x);
  if (r.success) {
    const order = new Set(r.data.sectionOrder);
    if (order.size !== SECTION_KEYS.length) return { ok: false, error: "sectionOrder must contain each section exactly once." };
    return { ok: true, blueprint: r.data };
  }
  const i = r.error.issues[0];
  return { ok: false, error: `${i.path.join(".") || "blueprint"}: ${i.message}` };
}
