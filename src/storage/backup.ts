import { BACKUP_FORMAT, BackupSchema, BlueprintTemplateSchema, CollectionSchema, ContextProfileSchema, LibraryItemSchema, LibraryMetaSchema, ProjectSchema, SettingsSchema, TemplateSchema } from "@/schemas";
import type { Backup, BlueprintTemplate, Collection, ContextProfile, LibraryItem, LibraryMeta, Project, Settings, UserTemplate } from "@/schemas";
import { nowIso } from "@/utils/id";
import { sanitizeInput } from "@/utils/text";
import { STORES, putMany } from "./db";
import { emitStorageChange } from "./events";
import { listBlueprintTemplates, listCollections, listContexts, listLibraryItems, listLibraryMeta } from "./library";
import { migrateProject } from "./migrate";
import { listProjects } from "./projects";
import { getSettings, listTemplates, saveSettings } from "./settings";

export const MAX_BACKUP_BYTES = 20 * 1024 * 1024;

export async function createBackup(): Promise<Backup> {
  return {
    format: BACKUP_FORMAT,
    version: 2,
    exportedAt: nowIso(),
    projects: await listProjects(),
    templates: await listTemplates(),
    settings: await getSettings(),
    blueprintTemplates: await listBlueprintTemplates(),
    contexts: await listContexts(),
    collections: await listCollections(),
    libraryMeta: await listLibraryMeta(),
    libraryItems: await listLibraryItems(),
  };
}

export const serializeBackup = (b: Backup): string => JSON.stringify(b, null, 2);

export interface ParsedBackup {
  projects: Project[];
  templates: UserTemplate[];
  settings?: Settings;
  blueprintTemplates: BlueprintTemplate[];
  contexts: ContextProfile[];
  collections: Collection[];
  libraryMeta: LibraryMeta[];
  libraryItems: LibraryItem[];
  skipped: number;
}

/** Parse an imported file as UNTRUSTED input: size cap, JSON parse, envelope check, per-record validation, text sanitising. */
export function parseBackup(text: string): { ok: true; backup: ParsedBackup } | { ok: false; error: string } {
  if (text.length > MAX_BACKUP_BYTES) return { ok: false, error: "That file is too large to be a Formiq backup." };
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return { ok: false, error: "That file is not valid JSON." };
  }
  const env = BackupSchema.safeParse(json);
  if (!env.success) return { ok: false, error: "That file is not a Formiq backup." };
  let skipped = 0;
  const projects: Project[] = [];
  for (const raw of env.data.projects) {
    const r = ProjectSchema.safeParse(migrateProject(raw)); // V1.0 backups are upgraded on the way in
    if (!r.success) {
      skipped++;
      continue;
    }
    projects.push({
      ...r.data,
      name: sanitizeInput(r.data.name).replace(/\s+/g, " ") || "Imported project",
      originalDescription: sanitizeInput(r.data.originalDescription) || r.data.originalDescription,
    });
  }
  const templates: UserTemplate[] = [];
  for (const raw of env.data.templates) {
    const r = TemplateSchema.safeParse(raw);
    if (r.success) templates.push({ ...r.data, title: sanitizeInput(r.data.title), description: sanitizeInput(r.data.description) });
    else skipped++;
  }
  const s = env.data.settings === undefined ? null : SettingsSchema.safeParse(env.data.settings);
  const take = <T,>(items: unknown[], schema: { safeParse: (x: unknown) => { success: boolean; data?: T } }): T[] =>
    items.flatMap((x) => {
      const r = schema.safeParse(x);
      if (!r.success) skipped++;
      return r.success ? [r.data as T] : [];
    });
  return {
    ok: true,
    backup: {
      projects,
      templates,
      settings: s?.success ? s.data : undefined,
      blueprintTemplates: take(env.data.blueprintTemplates, BlueprintTemplateSchema).map((t) => ({ ...t, builtIn: false })),
      contexts: take(env.data.contexts, ContextProfileSchema),
      collections: take(env.data.collections, CollectionSchema),
      libraryMeta: take(env.data.libraryMeta, LibraryMetaSchema),
      libraryItems: take(env.data.libraryItems, LibraryItemSchema),
      skipped,
    },
  };
}

export interface ImportResult {
  added: number;
  updated: number;
  unchanged: number;
  skipped: number;
}

/**
 * merge: add new projects and replace existing ones only when the imported copy is newer.
 * replace: delete everything first, then import.
 */
export async function importBackup(parsed: ParsedBackup, mode: "merge" | "replace"): Promise<ImportResult> {
  const result: ImportResult = { added: 0, updated: 0, unchanged: 0, skipped: parsed.skipped };
  const existing = mode === "replace" ? [] : await listProjects();
  const byId = new Map(existing.map((p) => [p.id, p]));
  const toWrite: Project[] = [];
  for (const p of parsed.projects) {
    const cur = byId.get(p.id);
    if (!cur) {
      result.added++;
      toWrite.push(p);
    } else if (p.updatedAt > cur.updatedAt) {
      result.updated++;
      toWrite.push(p);
    } else result.unchanged++;
  }
  if (mode === "replace") {
    const { clearStores } = await import("./db");
    await clearStores([STORES.projects, STORES.templates, STORES.blueprintTemplates, STORES.contexts, STORES.collections, STORES.libraryMeta, STORES.libraryItems]);
  }
  await putMany(STORES.projects, toWrite);
  if (parsed.templates.length) {
    const have = new Set((await listTemplates()).map((t) => t.id));
    await putMany(STORES.templates, parsed.templates.filter((t) => mode === "replace" || !have.has(t.id)));
  }
  // V1.1 data: ids are unique, so merging is a plain upsert and never overwrites something newer with older.
  await putMany(STORES.blueprintTemplates, parsed.blueprintTemplates);
  await putMany(STORES.contexts, parsed.contexts);
  await putMany(STORES.collections, parsed.collections);
  await putMany(STORES.libraryItems, parsed.libraryItems);
  const haveMeta = new Map((await listLibraryMeta()).map((m) => [m.key, m]));
  await putMany(STORES.libraryMeta, parsed.libraryMeta.filter((m) => !haveMeta.has(m.key) || m.updatedAt > haveMeta.get(m.key)!.updatedAt));
  if (parsed.settings && mode === "replace") await saveSettings(parsed.settings);
  emitStorageChange();
  return result;
}
