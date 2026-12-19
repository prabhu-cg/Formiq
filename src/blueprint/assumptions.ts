import type { Blueprint, Source } from "@/schemas";
import { addItem, removeItem, setField, setFieldSource, setItemSource, type FieldPath, type ListPath, FIELD_PATHS, LIST_PATHS, getField, setExtensionItemSource, removeExtensionItem } from "./edit";
import { LABELS } from "./diff";

/** One thing in the blueprint that Formiq inferred or assumed, and that the user has not yet confirmed. */
export type ReviewRef =
  | { kind: "field"; path: FieldPath }
  | { kind: "item"; path: ListPath; id: string }
  | { kind: "ext"; extId: string; id: string };

export interface ReviewEntry {
  ref: ReviewRef;
  key: string;
  area: string;
  text: string;
  source: Exclude<Source, "confirmed">;
}

export const refKey = (r: ReviewRef) => (r.kind === "field" ? `f:${r.path}` : r.kind === "item" ? `i:${r.path}:${r.id}` : `e:${r.extId}:${r.id}`);

/** Everything still waiting for the user's confirmation, in blueprint order. */
export function reviewQueue(bp: Blueprint): ReviewEntry[] {
  const out: ReviewEntry[] = [];
  for (const path of FIELD_PATHS) {
    const f = getField(bp, path);
    if (f.text.trim() && f.source !== "confirmed" && path !== "execution.role" && path !== "execution.objective") out.push({ ref: { kind: "field", path }, key: refKey({ kind: "field", path }), area: LABELS[path], text: f.text, source: f.source });
  }
  for (const path of LIST_PATHS) {
    if (path === "quality.openQuestions") continue; // open questions are answered, not confirmed
    const [a, b] = path.split(".");
    for (const it of (bp as unknown as Record<string, Record<string, { id: string; text: string; source: Source }[]>>)[a][b]) {
      if (it.source !== "confirmed") out.push({ ref: { kind: "item", path, id: it.id }, key: refKey({ kind: "item", path, id: it.id }), area: LABELS[path], text: it.text, source: it.source });
    }
  }
  for (const e of bp.extensions) for (const it of e.items) if (it.source !== "confirmed") out.push({ ref: { kind: "ext", extId: e.id, id: it.id }, key: refKey({ kind: "ext", extId: e.id, id: it.id }), area: e.title, text: it.text, source: it.source });
  return out;
}

/** Confirm the given entries ("this is what I want"). Confirming an assumption keeps its text. */
export function confirmEntries(bp: Blueprint, refs: ReviewRef[]): Blueprint {
  let out = bp;
  for (const r of refs) {
    if (r.kind === "field") out = setFieldSource(out, r.path, "confirmed");
    else if (r.kind === "item") out = setItemSource(out, r.path, r.id, "confirmed");
    else out = setExtensionItemSource(out, r.extId, r.id, "confirmed");
  }
  return out;
}

export const confirmAll = (bp: Blueprint) => confirmEntries(bp, reviewQueue(bp).map((e) => e.ref));

/** Remove the given entries from the blueprint. */
export function removeEntries(bp: Blueprint, refs: ReviewRef[]): Blueprint {
  let out = bp;
  for (const r of refs) {
    if (r.kind === "field") out = setField(out, r.path, "");
    else if (r.kind === "item") out = removeItem(out, r.path, r.id);
    else out = removeExtensionItem(out, r.extId, r.id);
  }
  return out;
}

/** Turn an unconfirmed entry into an open question instead, so the AI asks about it rather than assuming. */
export function toOpenQuestions(bp: Blueprint, entries: ReviewEntry[]): Blueprint {
  let out = removeEntries(bp, entries.map((e) => e.ref));
  for (const e of entries) out = addItem(out, "quality.openQuestions", `Confirm: ${e.text}`, "inferred");
  return out;
}

export function reviewSummary(bp: Blueprint): { inferred: number; assumptions: number; total: number } {
  const q = reviewQueue(bp);
  return { inferred: q.filter((e) => e.source === "inferred").length, assumptions: q.filter((e) => e.source === "assumption").length, total: q.length };
}
