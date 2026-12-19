import { BlueprintSchema, SECTION_KEYS } from "@/schemas";
import type { Blueprint, BlueprintField, BlueprintItem, Priority, SectionKey, Source } from "@/schemas";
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

export const LIST_PATHS: ListPath[] = [
  "context.references",
  "requirements.functional",
  "requirements.nonFunctional",
  "requirements.constraints",
  "requirements.preferences",
  "requirements.exclusions",
  "execution.approach",
  "execution.tasks",
  "execution.deliverables",
  "quality.acceptanceCriteria",
  "quality.successConditions",
  "quality.assumptions",
  "quality.openQuestions",
];

export const FIELD_PATHS: FieldPath[] = [
  "overview.objective",
  "overview.background",
  "context.audience",
  "context.environment",
  "context.existingSituation",
  "execution.role",
  "execution.objective",
  "execution.outputFormat",
  "output.tone",
  "output.language",
  "output.structure",
];

/** Lists whose items can be prioritised, grouped and linked by dependency. */
export const REQUIREMENT_PATHS: ListPath[] = ["requirements.functional", "requirements.nonFunctional", "requirements.preferences", "execution.tasks"];

type Bag = Record<string, unknown>;

function clone(bp: Blueprint): Blueprint {
  return structuredClone(bp);
}

export function listOf(bp: Blueprint, path: ListPath): BlueprintItem[] {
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
  stripDependency(next, id);
  return touched(next);
}

/** Remove every reference to a deleted item so no dependency points at nothing. */
function stripDependency(bp: Blueprint, id: string): void {
  for (const path of LIST_PATHS) {
    for (const it of listOf(bp, path)) {
      if (it.dependsOn?.includes(id)) {
        it.dependsOn = it.dependsOn.filter((d) => d !== id);
        if (it.dependsOn.length === 0) delete it.dependsOn;
      }
    }
  }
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

export function approve(bp: Blueprint, revision?: number): Blueprint {
  const next = clone(bp);
  if (revision) next.revision = revision;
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
  cleanDependencies(next);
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

/* ------------------------------------------------------------------ */
/* V1.1: priorities, grouping, dependencies, extensions                */
/* ------------------------------------------------------------------ */

export function findItem(bp: Blueprint, id: string): { path: ListPath; item: BlueprintItem } | null {
  for (const path of LIST_PATHS) {
    const item = listOf(bp, path).find((x) => x.id === id);
    if (item) return { path, item };
  }
  return null;
}

/** Drop dependencies that point at items that no longer exist (e.g. after a section was regenerated). */
export function cleanDependencies(bp: Blueprint): void {
  const ids = new Set(LIST_PATHS.flatMap((p) => listOf(bp, p).map((i) => i.id)));
  for (const path of LIST_PATHS) {
    for (const it of listOf(bp, path)) {
      if (!it.dependsOn) continue;
      it.dependsOn = it.dependsOn.filter((d) => ids.has(d) && d !== it.id);
      if (it.dependsOn.length === 0) delete it.dependsOn;
    }
  }
}

function patchItem(bp: Blueprint, path: ListPath, id: string, fn: (it: BlueprintItem) => void): Blueprint {
  const next = clone(bp);
  const item = listOf(next, path).find((x) => x.id === id);
  if (!item) return bp;
  fn(item);
  return touched(next);
}

export function setPriority(bp: Blueprint, path: ListPath, id: string, priority: Priority | null): Blueprint {
  return patchItem(bp, path, id, (it) => {
    if (priority) it.priority = priority;
    else delete it.priority;
  });
}

export function setGroup(bp: Blueprint, path: ListPath, id: string, group: string): Blueprint {
  const g = group.trim().slice(0, 60);
  return patchItem(bp, path, id, (it) => {
    if (g) it.group = g;
    else delete it.group;
  });
}

/** Distinct group names used in a list, in first-seen order. */
export function groupsIn(bp: Blueprint, path: ListPath): string[] {
  return [...new Set(listOf(bp, path).map((i) => i.group).filter((g): g is string => Boolean(g)))];
}

/** Would making `from` depend on `to` create a loop? (Follows existing dependsOn edges from `to`.) */
export function wouldCreateCycle(bp: Blueprint, from: string, to: string): boolean {
  if (from === to) return true;
  const edges = new Map<string, string[]>();
  for (const p of LIST_PATHS) for (const it of listOf(bp, p)) if (it.dependsOn) edges.set(it.id, it.dependsOn);
  const seen = new Set<string>();
  const stack = [to];
  while (stack.length) {
    const cur = stack.pop()!;
    if (cur === from) return true;
    if (seen.has(cur)) continue;
    seen.add(cur);
    stack.push(...(edges.get(cur) ?? []));
  }
  return false;
}

/** Replace an item's prerequisites. Loops and unknown ids are refused, not silently accepted. */
export function setDependencies(bp: Blueprint, path: ListPath, id: string, dependsOn: string[]): { bp: Blueprint; rejected: string[] } {
  const known = new Set(LIST_PATHS.flatMap((p) => listOf(bp, p).map((i) => i.id)));
  const rejected: string[] = [];
  const accepted: string[] = [];
  for (const d of [...new Set(dependsOn)]) {
    if (!known.has(d) || wouldCreateCycle(bp, id, d)) rejected.push(d);
    else accepted.push(d);
  }
  const out = patchItem(bp, path, id, (it) => {
    if (accepted.length) it.dependsOn = accepted.slice(0, 8);
    else delete it.dependsOn;
  });
  return { bp: out, rejected };
}

/** Items in an order that respects dependencies (prerequisites first). Stable for items with no links. */
export function orderByDependencies(items: BlueprintItem[]): BlueprintItem[] {
  const ids = new Set(items.map((i) => i.id));
  const done = new Set<string>();
  const out: BlueprintItem[] = [];
  const visiting = new Set<string>();
  const byId = new Map(items.map((i) => [i.id, i]));
  const visit = (it: BlueprintItem) => {
    if (done.has(it.id) || visiting.has(it.id)) return;
    visiting.add(it.id);
    for (const d of it.dependsOn ?? []) if (ids.has(d)) visit(byId.get(d)!);
    visiting.delete(it.id);
    done.add(it.id);
    out.push(it);
  };
  items.forEach(visit);
  return out;
}

export const PRIORITY_RANK: Record<Priority, number> = { must: 0, should: 1, could: 2 };
export const PRIORITY_LABEL: Record<Priority, string> = { must: "Must", should: "Should", could: "Could" };

/** Sort by priority (must, should, could, unset) while keeping the user's order within each level. */
export function sortByPriority(items: BlueprintItem[]): BlueprintItem[] {
  return items
    .map((it, i) => ({ it, i }))
    .sort((a, b) => (a.it.priority ? PRIORITY_RANK[a.it.priority] : 3) - (b.it.priority ? PRIORITY_RANK[b.it.priority] : 3) || a.i - b.i)
    .map((x) => x.it);
}

/* ---- domain extensions ---- */

function extOf(next: Blueprint, extId: string) {
  return next.extensions.find((e) => e.id === extId);
}

export function addExtension(bp: Blueprint, title: string, items: string[] = [], source: Source = "confirmed"): Blueprint {
  const t = title.trim().slice(0, 80);
  if (!t || bp.extensions.length >= 6) return bp;
  const next = clone(bp);
  next.extensions.push({ id: newId("ext"), title: t, items: items.map((x) => ({ id: newId("bp"), text: truncate(x.trim(), 1000), source })).filter((i) => i.text) });
  return touched(next);
}

export function removeExtension(bp: Blueprint, extId: string): Blueprint {
  const next = clone(bp);
  next.extensions = next.extensions.filter((e) => e.id !== extId);
  return touched(next);
}

export function renameExtension(bp: Blueprint, extId: string, title: string): Blueprint {
  const next = clone(bp);
  const e = extOf(next, extId);
  if (!e || !title.trim()) return bp;
  e.title = title.trim().slice(0, 80);
  return touched(next);
}

export function addExtensionItem(bp: Blueprint, extId: string, text: string, source: Source = "confirmed"): Blueprint {
  const t = text.trim();
  const next = clone(bp);
  const e = extOf(next, extId);
  if (!e || !t || e.items.some((i) => normalizeForCompare(i.text) === normalizeForCompare(t))) return bp;
  e.items.push({ id: newId("bp"), text: truncate(t, 1000), source });
  return touched(next);
}

export function updateExtensionItem(bp: Blueprint, extId: string, id: string, text: string): Blueprint {
  const next = clone(bp);
  const e = extOf(next, extId);
  const it = e?.items.find((x) => x.id === id);
  if (!e || !it) return bp;
  if (!text.trim()) e.items = e.items.filter((x) => x.id !== id);
  else {
    it.text = truncate(text.trim(), 1000);
    it.source = "confirmed";
  }
  return touched(next);
}

export function removeExtensionItem(bp: Blueprint, extId: string, id: string): Blueprint {
  const next = clone(bp);
  const e = extOf(next, extId);
  if (!e) return bp;
  e.items = e.items.filter((x) => x.id !== id);
  return touched(next);
}

export function setExtensionItemSource(bp: Blueprint, extId: string, id: string, source: Source): Blueprint {
  const next = clone(bp);
  const it = extOf(next, extId)?.items.find((x) => x.id === id);
  if (!it || it.source === source) return bp;
  it.source = source;
  return touched(next);
}

/** Give every item a fresh id (keeping dependency links intact). Used when applying templates so ids never collide. */
export function reidentify(bp: Blueprint): Blueprint {
  const next = clone(bp);
  const map = new Map<string, string>();
  const all: BlueprintItem[][] = [...LIST_PATHS.map((p) => listOf(next, p)), ...next.extensions.map((e) => e.items)];
  for (const list of all) for (const it of list) map.set(it.id, newId("bp"));
  for (const list of all) {
    for (const it of list) {
      const old = it.id;
      it.id = map.get(old)!;
      if (it.dependsOn) it.dependsOn = it.dependsOn.map((d) => map.get(d)).filter((d): d is string => Boolean(d));
    }
  }
  return next;
}
