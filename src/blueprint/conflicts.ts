import type { Blueprint, DetailLevel, Severity } from "@/schemas";
import { ANTONYMS, extractLimits } from "@/intent/heuristics";
import { normalizeForCompare } from "@/utils/text";
import { LIST_PATHS, type FieldPath, type ListPath, getField, removeItem, setDetailLevel, setField } from "./edit";

/**
 * Conflicts inside one blueprint: instructions that cannot all be followed. Detection is deterministic, so the
 * same blueprint always reports the same conflicts. Nothing is resolved automatically: the user picks.
 */

export type ConflictKind = "wording" | "overlap" | "numeric" | "detail" | "cycle";

export interface ConflictRef {
  path: ListPath | FieldPath;
  /** Present for list items. */
  id?: string;
  text: string;
}

export type ConflictAction =
  | { type: "keep"; path: ListPath | FieldPath; id?: string; removes: ConflictRef[] }
  | { type: "setDetail"; value: DetailLevel }
  | { type: "clearField"; path: FieldPath }
  | { type: "unlink"; path: ListPath; id: string; dependsOnId: string }
  | { type: "dismiss" };

export interface ConflictOption {
  id: string;
  label: string;
  action: ConflictAction;
}

export interface Conflict {
  id: string;
  kind: ConflictKind;
  severity: Severity;
  title: string;
  description: string;
  refs: ConflictRef[];
  options: ConflictOption[];
}

interface Candidate extends ConflictRef {
  path: ListPath | FieldPath;
}

const TEXT_LISTS: ListPath[] = ["requirements.functional", "requirements.nonFunctional", "requirements.constraints", "requirements.preferences", "execution.tasks", "execution.deliverables", "quality.acceptanceCriteria"];
const TEXT_FIELDS: FieldPath[] = ["overview.objective", "output.tone", "output.structure"];

function candidates(bp: Blueprint): Candidate[] {
  const out: Candidate[] = [];
  for (const p of TEXT_LISTS) {
    const [a, b] = p.split(".");
    for (const it of (bp as unknown as Record<string, Record<string, { id: string; text: string }[]>>)[a][b]) out.push({ path: p, id: it.id, text: it.text });
  }
  for (const f of TEXT_FIELDS) {
    const t = getField(bp, f).text;
    if (t.trim()) out.push({ path: f, text: t });
  }
  return out;
}

const refKey = (r: ConflictRef) => r.id ?? r.path;
const same = (a: ConflictRef, b: ConflictRef) => a.path === b.path && a.id === b.id;

function keepOptions(refs: ConflictRef[]): ConflictOption[] {
  const opts: ConflictOption[] = refs.map((keep, i) => ({
    id: `keep-${i}`,
    label: `Keep “${short(keep.text)}”`,
    action: { type: "keep", path: keep.path, id: keep.id, removes: refs.filter((r) => !same(r, keep)) },
  }));
  opts.push({ id: "dismiss", label: "Keep both as they are", action: { type: "dismiss" } });
  return opts;
}

const short = (t: string) => (t.length > 48 ? `${t.slice(0, 47)}…` : t);

export function detectConflicts(bp: Blueprint, opts: { includeDismissed?: boolean } = {}): Conflict[] {
  const all = candidates(bp);
  const out: Conflict[] = [];
  const add = (c: Omit<Conflict, "id">) => {
    const id = `${c.kind}:${c.refs.map(refKey).sort().join("|")}`;
    if (!out.some((x) => x.id === id)) out.push({ ...c, id });
  };

  /* 1. opposite wording */
  for (const [a, b, label] of ANTONYMS) {
    const ra = all.filter((c) => a.test(c.text));
    const rb = all.filter((c) => b.test(c.text));
    for (const x of ra) for (const y of rb) {
      if (same(x, y)) continue;
      add({ kind: "wording", severity: "warning", title: `Opposite instructions about ${label}`, description: `“${short(x.text)}” and “${short(y.text)}” pull in opposite directions, so the AI would have to pick one.`, refs: [x, y], options: keepOptionsForRefs([x, y]) });
    }
  }

  /* 2. required and excluded at once */
  const must = all.filter((c) => c.path === "requirements.functional" || c.path === "requirements.nonFunctional" || c.path === "requirements.preferences" || c.path === "execution.deliverables");
  const excl = bp.requirements.exclusions.map((e) => ({ path: "requirements.exclusions" as ListPath, id: e.id, text: e.text }));
  for (const m of must) for (const e of excl) {
    const a = normalizeForCompare(m.text);
    const b = normalizeForCompare(e.text.replace(/^(?:do not|don'?t|avoid|never|without|no)\s+/i, ""));
    if (a && b && (a === b || (b.length >= 12 && a.includes(b)) || (a.length >= 12 && b.includes(a)))) {
      add({ kind: "overlap", severity: "critical", title: "Something is both required and excluded", description: `“${short(m.text)}” is required, but “${short(e.text)}” excludes it.`, refs: [m, e], options: keepOptionsForRefs([m, e]) });
    }
  }

  /* 3. numeric limits that cannot all hold */
  const limited = all.map((c) => ({ c, l: extractLimits(c.text) }));
  for (const hi of limited) for (const lo of limited) {
    if (same(hi.c, lo.c) && hi.c.path !== "output.structure") continue;
    for (const h of hi.l.max) for (const l of lo.l.min) {
      if (h.unit === l.unit && l.n >= h.n && !same(hi.c, lo.c)) {
        add({ kind: "numeric", severity: "critical", title: `The ${h.unit} limits can't both be met`, description: `“${h.text}” and “${l.text}” cannot both be true.`, refs: [hi.c, lo.c], options: keepOptionsForRefs([hi.c, lo.c]) });
      }
    }
  }

  /* 4. detail level vs. the stated length */
  const structure = bp.output.structure.text;
  const wantsLong = /\b(?:detailed|in-?depth|comprehensive|exhaustive|thorough|long)\b/i.test(structure) || /\b(\d{3,})\s*words\b/i.test(structure) && Number(structure.match(/(\d{3,})\s*words/i)?.[1]) >= 800;
  const wantsShort = /\b(?:very short|brief|concise|one[- ]pager|a few lines|short)\b/i.test(structure) || /\b(\d{1,2}|1\d\d)\s*words\b/i.test(structure) && Number(structure.match(/(\d+)\s*words/i)?.[1]) <= 150;
  const lvl = bp.output.detailLevel;
  if (structure.trim() && ((wantsLong && lvl === "concise") || (wantsShort && (lvl === "detailed" || lvl === "comprehensive")))) {
    const target: DetailLevel = wantsLong ? "detailed" : "concise";
    add({
      kind: "detail",
      severity: "warning",
      title: "Level of detail doesn't match the stated length",
      description: `The level of detail is “${lvl}”, but the length says “${short(structure)}”.`,
      refs: [{ path: "output.structure", text: structure }],
      options: [
        { id: "match-detail", label: `Set the level of detail to ${target}`, action: { type: "setDetail", value: target } },
        { id: "clear-length", label: "Remove the stated length", action: { type: "clearField", path: "output.structure" } },
        { id: "dismiss", label: "Keep both as they are", action: { type: "dismiss" } },
      ],
    });
  }

  /* 5. dependency loops */
  for (const cycle of findCycles(bp)) {
    add({
      kind: "cycle",
      severity: "critical",
      title: "These requirements depend on each other in a loop",
      description: `${cycle.map((c) => `“${short(c.text)}”`).join(" → ")} → back to the first. None of them can start.`,
      refs: cycle.map((c) => ({ path: c.path, id: c.id, text: c.text })),
      options: [
        ...cycle.map((c, i) => {
          const next = cycle[(i + 1) % cycle.length];
          return { id: `unlink-${i}`, label: `Remove: “${short(c.text)}” depends on “${short(next.text)}”`, action: { type: "unlink", path: c.path, id: c.id, dependsOnId: next.id } as ConflictAction };
        }),
        { id: "dismiss", label: "Keep as it is", action: { type: "dismiss" } },
      ],
    });
  }

  return opts.includeDismissed ? out : out.filter((c) => !bp.dismissedConflicts.includes(c.id));
}

function keepOptionsForRefs(refs: ConflictRef[]): ConflictOption[] {
  return keepOptions(refs);
}

/** Simple cycles among items with dependsOn edges (one representative cycle per strongly-linked group). */
function findCycles(bp: Blueprint): { path: ListPath; id: string; text: string }[][] {
  const nodes = new Map<string, { path: ListPath; id: string; text: string; deps: string[] }>();
  for (const path of LIST_PATHS) {
    const [a, b] = path.split(".");
    for (const it of (bp as unknown as Record<string, Record<string, { id: string; text: string; dependsOn?: string[] }[]>>)[a][b]) nodes.set(it.id, { path, id: it.id, text: it.text, deps: it.dependsOn ?? [] });
  }
  const cycles: { path: ListPath; id: string; text: string }[][] = [];
  const state = new Map<string, 0 | 1 | 2>();
  const stack: string[] = [];
  const reported = new Set<string>();
  const visit = (id: string) => {
    state.set(id, 1);
    stack.push(id);
    for (const d of nodes.get(id)?.deps ?? []) {
      if (!nodes.has(d)) continue;
      if (state.get(d) === 1) {
        const cyc = stack.slice(stack.indexOf(d));
        const key = [...cyc].sort().join(",");
        if (!reported.has(key)) {
          reported.add(key);
          cycles.push(cyc.map((x) => nodes.get(x)!));
        }
      } else if (!state.get(d)) visit(d);
    }
    stack.pop();
    state.set(id, 2);
  };
  for (const id of nodes.keys()) if (!state.get(id)) visit(id);
  return cycles.slice(0, 5);
}

/** Apply the option the user chose. Returns a new blueprint; the original is untouched. */
export function applyResolution(bp: Blueprint, conflict: Conflict, optionId: string): Blueprint {
  const option = conflict.options.find((o) => o.id === optionId);
  if (!option) return bp;
  const a = option.action;
  switch (a.type) {
    case "dismiss": {
      const next = structuredClone(bp);
      if (!next.dismissedConflicts.includes(conflict.id)) next.dismissedConflicts.push(conflict.id);
      next.approved = false;
      delete next.approvedAt;
      return next;
    }
    case "keep": {
      let out = bp;
      for (const r of a.removes) {
        if (r.id) out = removeItem(out, r.path as ListPath, r.id);
        else out = setField(out, r.path as FieldPath, "");
      }
      return out;
    }
    case "setDetail":
      return setDetailLevel(bp, a.value);
    case "clearField":
      return setField(bp, a.path, "");
    case "unlink": {
      const next = structuredClone(bp);
      const [x, y] = a.path.split(".");
      const item = (next as unknown as Record<string, Record<string, { id: string; dependsOn?: string[] }[]>>)[x][y].find((i) => i.id === a.id);
      if (!item?.dependsOn) return bp;
      item.dependsOn = item.dependsOn.filter((d) => d !== a.dependsOnId);
      if (!item.dependsOn.length) delete item.dependsOn;
      next.approved = false;
      delete next.approvedAt;
      return next;
    }
  }
}
