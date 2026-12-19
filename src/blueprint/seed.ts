import type { Blueprint, BlueprintField, BlueprintItem, Category, Source } from "@/schemas";
import { SECTION_KEYS } from "@/schemas";
import { newId } from "@/utils/id";
import { normalizeForCompare } from "@/utils/text";
import { LIST_PATHS, type ListPath, reidentify } from "./edit";

const fld = (text = "", source: Source = "inferred"): BlueprintField => ({ text, source });

/** An empty, valid blueprint. */
export function blankBlueprint(name: string, category: Category): Blueprint {
  return {
    version: 1,
    revision: 1,
    industry: null,
    extensions: [],
    dismissedConflicts: [],
    overview: { name, objective: fld(), category, secondaryCategories: [], complexity: "moderate", background: fld() },
    context: { audience: fld(), environment: fld(), existingSituation: fld(), references: [] },
    requirements: { functional: [], nonFunctional: [], constraints: [], preferences: [], exclusions: [] },
    execution: { role: fld(), objective: fld(), approach: [], tasks: [], deliverables: [], outputFormat: fld() },
    quality: { acceptanceCriteria: [], successConditions: [], assumptions: [], openQuestions: [] },
    output: { tone: fld(), language: fld(), detailLevel: "standard", structure: fld() },
    sectionOrder: [...SECTION_KEYS],
    approved: false,
  };
}

function listOf(bp: Blueprint, path: ListPath): BlueprintItem[] {
  const [a, b] = path.split(".");
  return (bp as unknown as Record<string, Record<string, BlueprintItem[]>>)[a][b];
}

/**
 * Fold a template or saved blueprint into a project's blueprint WITHOUT overriding anything the user said.
 * Everything that comes from the seed is marked "inferred" (assumptions stay assumptions), so it must still be
 * confirmed. This is what keeps templates from replacing the discovery process.
 */
export function mergeSeed(bp: Blueprint, seed: Blueprint): Blueprint {
  const s = reidentify(seed);
  const out = structuredClone(bp);
  const demote = (src: Source): Source => (src === "assumption" ? "assumption" : "inferred");
  const fieldPaths: [keyof Blueprint, string][] = [["overview", "background"], ["context", "audience"], ["context", "environment"], ["context", "existingSituation"], ["execution", "role"], ["execution", "outputFormat"], ["output", "tone"], ["output", "language"], ["output", "structure"]];
  for (const [a, b] of fieldPaths) {
    const mine = (out as unknown as Record<string, Record<string, BlueprintField>>)[a][b];
    const theirs = (s as unknown as Record<string, Record<string, BlueprintField>>)[a][b];
    if (!mine.text.trim() && theirs.text.trim()) (out as unknown as Record<string, Record<string, BlueprintField>>)[a][b] = { text: theirs.text, source: demote(theirs.source) };
  }
  const idMap = new Map<string, string>();
  for (const path of LIST_PATHS) {
    if (path === "quality.openQuestions") continue;
    const mine = listOf(out, path);
    const have = new Set(mine.map((i) => normalizeForCompare(i.text)));
    for (const it of listOf(s, path)) {
      if (have.has(normalizeForCompare(it.text))) continue;
      const added: BlueprintItem = { ...it, id: newId("bp"), source: demote(it.source) };
      idMap.set(it.id, added.id);
      mine.push(added);
    }
  }
  // Re-point dependencies at the new ids (links to items that were not copied are dropped).
  for (const path of LIST_PATHS) for (const it of listOf(out, path)) if (it.dependsOn) {
    it.dependsOn = it.dependsOn.map((d) => idMap.get(d) ?? d);
  }
  for (const e of s.extensions) {
    const existing = out.extensions.find((x) => x.title === e.title);
    if (existing) {
      const have = new Set(existing.items.map((i) => normalizeForCompare(i.text)));
      for (const it of e.items) if (!have.has(normalizeForCompare(it.text))) existing.items.push({ ...it, id: newId("bp"), source: demote(it.source) });
    } else if (out.extensions.length < 6) out.extensions.push({ id: newId("ext"), title: e.title, items: e.items.map((it) => ({ ...it, id: newId("bp"), source: demote(it.source) })) });
  }
  out.approved = false;
  delete out.approvedAt;
  return out;
}
