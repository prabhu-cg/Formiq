import type { Blueprint, DetailLevel, GeneratedPrompt, IntentAnalysis, Project, TargetFormat, VariationKind, VersionKind } from "@/schemas";
import { VERSION_KINDS } from "@/schemas";
import { assessQuality } from "@/quality/score";
import { newId, nowIso } from "@/utils/id";
import { composePrompt } from "./compose";

void VERSION_KINDS;

/**
 * Prompt version history. Every change adds a version; nothing is overwritten or deleted unless the user takes an
 * explicit action ("make room", "delete"). All functions are pure and return a new Project.
 */

export interface NewVersion {
  bp: Blueprint;
  intent?: IntentAnalysis;
  text: string;
  target: TargetFormat;
  style: DetailLevel;
  kind: VersionKind;
  variation?: VariationKind;
  parent?: GeneratedPrompt;
  name?: string;
  notes?: string;
  edited?: boolean;
  aiRefined?: boolean;
  refinedBy?: string;
  originalText?: string;
}

export function makeVersion(i: NewVersion): GeneratedPrompt {
  const aiRefined = i.aiRefined ?? false;
  return {
    id: newId("pr"),
    target: i.target,
    text: i.text,
    detail: i.style,
    createdAt: nowIso(),
    edited: i.edited ?? false,
    aiRefined,
    ...(i.refinedBy ? { refinedBy: i.refinedBy } : {}),
    kind: i.kind,
    ...(i.name ? { name: i.name.slice(0, 80) } : {}),
    ...(i.notes ? { notes: i.notes.slice(0, 1200) } : {}),
    originalText: i.originalText ?? i.parent?.originalText ?? (i.edited || aiRefined ? i.parent?.text : i.text),
    blueprintRevision: i.bp.revision,
    settings: { profile: i.target, style: i.style, ...(i.variation ? { variation: i.variation } : {}) },
    ...(i.parent ? { parentId: i.parent.id } : {}),
    quality: assessQuality(i.bp, i.text, i.intent),
  };
}

/** Compose a fresh version straight from the blueprint. */
export function composeVersion(bp: Blueprint, intent: IntentAnalysis | undefined, target: TargetFormat, style: DetailLevel, opts: { variation?: VariationKind; kind?: VersionKind; parent?: GeneratedPrompt; name?: string } = {}): GeneratedPrompt {
  const text = composePrompt(bp, target, style, opts.variation);
  return makeVersion({ bp, intent, text, target, style, kind: opts.variation ? "variation" : (opts.kind ?? "generated"), variation: opts.variation, parent: opts.parent, name: opts.name, originalText: text });
}

export type AddResult = { status: "added"; project: Project } | { status: "full"; project: Project; limit: number; version: GeneratedPrompt };

/** Add a version and make it the active one, unless history is full (the user must then make room explicitly). */
export function addVersion(p: Project, v: GeneratedPrompt, limit: number): AddResult {
  if (p.prompts.length >= limit) return { status: "full", project: p, limit, version: v };
  return { status: "added", project: activate({ ...p, prompts: [v, ...p.prompts] }, v) };
}

function activate(p: Project, v: GeneratedPrompt): Project {
  return { ...p, activePromptId: v.id, targetFormat: v.target, quality: v.quality ?? p.quality, aiQuality: v.aiQuality ?? undefined, stage: "prompt" };
}

/** A version can be removed by "make room" only when it is not pinned, not named and not the active one. */
export function removable(p: Project): GeneratedPrompt[] {
  return p.prompts.filter((v) => !v.pinned && !v.name && v.id !== p.activePromptId);
}

/** Explicit user action: delete the oldest version that is not pinned, named or active. Returns the removed version, if any. */
export function makeRoom(p: Project): { project: Project; removed: GeneratedPrompt | null } {
  const candidates = removable(p);
  const victim = candidates.at(-1) ?? null; // prompts are newest-first, so the last removable one is the oldest
  if (!victim) return { project: p, removed: null };
  return { project: { ...p, prompts: p.prompts.filter((v) => v.id !== victim.id) }, removed: victim };
}

export function deleteVersion(p: Project, id: string): Project {
  if (p.prompts.length <= 1) return p; // a project keeps at least one version
  const prompts = p.prompts.filter((v) => v.id !== id);
  const active = prompts.find((v) => v.id === p.activePromptId) ?? prompts[0];
  return activate({ ...p, prompts }, active);
}

export function setActiveVersion(p: Project, id: string): Project {
  const v = p.prompts.find((x) => x.id === id);
  return v ? activate(p, v) : p;
}

export function updateVersionMeta(p: Project, id: string, patch: { name?: string; notes?: string; pinned?: boolean }): Project {
  return {
    ...p,
    prompts: p.prompts.map((v) => {
      if (v.id !== id) return v;
      const next = { ...v };
      if (patch.name !== undefined) {
        const n = patch.name.trim().slice(0, 80);
        if (n) next.name = n;
        else delete next.name;
      }
      if (patch.notes !== undefined) {
        const n = patch.notes.slice(0, 1200);
        if (n.trim()) next.notes = n;
        else delete next.notes;
      }
      if (patch.pinned !== undefined) next.pinned = patch.pinned;
      return next;
    }),
  };
}

/** Restoring never overwrites: it adds a new version whose text is the old one, linked back to it. */
export function restoreVersion(p: Project, id: string, limit: number, bp: Blueprint, intent?: IntentAnalysis): AddResult {
  const src = p.prompts.find((v) => v.id === id);
  if (!src) return { status: "added", project: p };
  const v = makeVersion({ bp, intent, text: src.text, target: src.target, style: src.detail, kind: "restored", variation: src.settings?.variation, parent: src, edited: src.edited, aiRefined: src.aiRefined, refinedBy: src.refinedBy, originalText: src.originalText, notes: `Restored from ${src.name ?? new Date(src.createdAt).toLocaleString()}` });
  return addVersion(p, { ...v, blueprintRevision: src.blueprintRevision ?? v.blueprintRevision }, limit);
}

export function duplicateVersion(p: Project, id: string, limit: number, bp: Blueprint, intent?: IntentAnalysis): AddResult {
  const src = p.prompts.find((v) => v.id === id);
  if (!src) return { status: "added", project: p };
  const v = makeVersion({ bp, intent, text: src.text, target: src.target, style: src.detail, kind: "duplicated", variation: src.settings?.variation, parent: src, edited: src.edited, aiRefined: src.aiRefined, refinedBy: src.refinedBy, originalText: src.originalText, name: src.name ? `${src.name} (copy)` : undefined });
  return addVersion(p, { ...v, blueprintRevision: src.blueprintRevision ?? v.blueprintRevision }, limit);
}

/** A hand edit is saved as a NEW version; the version it was based on stays exactly as it was. */
export function saveEdit(p: Project, baseId: string, text: string, limit: number, bp: Blueprint, intent?: IntentAnalysis): AddResult {
  const base = p.prompts.find((v) => v.id === baseId);
  if (!base) return { status: "added", project: p };
  const v = makeVersion({ bp, intent, text, target: base.target, style: base.detail, kind: "edited", variation: base.settings?.variation, parent: base, edited: true, originalText: base.originalText ?? base.text });
  return addVersion(p, { ...v, blueprintRevision: base.blueprintRevision ?? v.blueprintRevision }, limit);
}

export function versionLabel(v: GeneratedPrompt): string {
  if (v.name) return v.name;
  const kind = { generated: "Generated", edited: "Edited", refined: "AI-refined", restored: "Restored", duplicated: "Copy", variation: "Variation" }[v.kind ?? (v.aiRefined ? "refined" : v.edited ? "edited" : "generated")];
  return `${kind} · ${new Date(v.createdAt).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}`;
}
