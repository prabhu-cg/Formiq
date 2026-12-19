import {
  BlueprintTemplateSchema,
  CollectionSchema,
  ContextProfileSchema,
  LibraryItemSchema,
  LibraryMetaSchema,
  UsageEventSchema,
  type BlueprintTemplate,
  type Collection,
  type ContextProfile,
  type LibraryItem,
  type LibraryMeta,
  type UsageEvent,
} from "@/schemas";
import { newId, nowIso } from "@/utils/id";
import { sanitizeInput, truncate } from "@/utils/text";
import { STORES, deleteOne, getAll, getOne, putOne, type StoreName } from "./db";
import { emitStorageChange } from "./events";

/** Read every record of a store, keeping only those that validate. Corrupt records are skipped, never thrown on. */
async function readAll<T>(store: StoreName, parse: (x: unknown) => { success: boolean; data?: T }): Promise<T[]> {
  const raw = await getAll(store);
  return raw.map(parse).flatMap((r) => (r.success ? [r.data as T] : []));
}

/* ---------- collections ---------- */
export const listCollections = () => readAll<Collection>(STORES.collections, (x) => CollectionSchema.safeParse(x)).then((l) => l.sort((a, b) => a.name.localeCompare(b.name)));

export async function createCollection(name: string): Promise<Collection> {
  const c = CollectionSchema.parse({ id: newId("col"), name: truncate(sanitizeInput(name).replace(/\s+/g, " "), 60) || "Untitled collection", createdAt: nowIso() });
  await putOne(STORES.collections, c);
  emitStorageChange();
  return c;
}

export async function deleteCollection(id: string): Promise<void> {
  await deleteOne(STORES.collections, id);
  // Remove the dangling reference from every item; the prompts themselves are untouched.
  for (const m of await listLibraryMeta()) {
    if (m.collectionIds.includes(id)) await putOne(STORES.libraryMeta, { ...m, collectionIds: m.collectionIds.filter((x) => x !== id), updatedAt: nowIso() });
  }
  emitStorageChange();
}

/* ---------- library metadata (favourite, archive, tags, collections) ---------- */
export const libraryKey = (projectId: string, promptId: string) => `${projectId}:${promptId}`;
export const listLibraryMeta = () => readAll<LibraryMeta>(STORES.libraryMeta, (x) => LibraryMetaSchema.safeParse(x));

export async function getLibraryMeta(key: string): Promise<LibraryMeta> {
  const raw = await getOne(STORES.libraryMeta, key);
  const r = LibraryMetaSchema.safeParse(raw);
  return r.success ? r.data : LibraryMetaSchema.parse({ key, updatedAt: nowIso() });
}

export async function updateLibraryMeta(key: string, patch: Partial<Omit<LibraryMeta, "key" | "updatedAt">>): Promise<LibraryMeta> {
  const cur = await getLibraryMeta(key);
  const tags = patch.tags ? [...new Set(patch.tags.map((t) => truncate(sanitizeInput(t).toLowerCase().replace(/\s+/g, "-"), 30)).filter(Boolean))].slice(0, 12) : cur.tags;
  const next = LibraryMetaSchema.parse({ ...cur, ...patch, tags, updatedAt: nowIso() });
  await putOne(STORES.libraryMeta, next);
  emitStorageChange();
  return next;
}

/* ---------- standalone library items (imports) ---------- */
export const listLibraryItems = () => readAll<LibraryItem>(STORES.libraryItems, (x) => LibraryItemSchema.safeParse(x));

export async function addLibraryItem(input: { title: string; text: string; target: string; category?: LibraryItem["category"]; source?: LibraryItem["source"] }): Promise<LibraryItem> {
  const item = LibraryItemSchema.parse({
    id: newId("li"),
    title: truncate(sanitizeInput(input.title).replace(/\s+/g, " "), 80) || "Untitled prompt",
    text: sanitizeInput(input.text),
    target: input.target,
    category: input.category ?? "general",
    source: input.source ?? "import",
    createdAt: nowIso(),
  });
  await putOne(STORES.libraryItems, item);
  emitStorageChange();
  return item;
}

export async function deleteLibraryItem(id: string): Promise<void> {
  await deleteOne(STORES.libraryItems, id);
  await deleteOne(STORES.libraryMeta, id);
  emitStorageChange();
}

/* ---------- blueprint templates ---------- */
export const listBlueprintTemplates = () => readAll<BlueprintTemplate>(STORES.blueprintTemplates, (x) => BlueprintTemplateSchema.safeParse(x)).then((l) => l.sort((a, b) => b.createdAt.localeCompare(a.createdAt)));

export async function saveBlueprintTemplate(t: Omit<BlueprintTemplate, "id" | "createdAt" | "builtIn" | "premium"> & { id?: string }): Promise<BlueprintTemplate> {
  const saved = BlueprintTemplateSchema.parse({ ...t, id: t.id ?? newId("bt"), title: truncate(sanitizeInput(t.title).replace(/\s+/g, " "), 80) || "Untitled template", builtIn: false, premium: false, createdAt: nowIso() });
  await putOne(STORES.blueprintTemplates, saved);
  emitStorageChange();
  return saved;
}

export async function deleteBlueprintTemplate(id: string): Promise<void> {
  await deleteOne(STORES.blueprintTemplates, id);
  emitStorageChange();
}

/* ---------- reusable context profiles ---------- */
export const listContexts = () => readAll<ContextProfile>(STORES.contexts, (x) => ContextProfileSchema.safeParse(x)).then((l) => l.sort((a, b) => a.name.localeCompare(b.name)));

export async function saveContext(c: Omit<ContextProfile, "id" | "createdAt"> & { id?: string }): Promise<ContextProfile> {
  const saved = ContextProfileSchema.parse({ ...c, id: c.id ?? newId("ctx"), name: truncate(sanitizeInput(c.name).replace(/\s+/g, " "), 60) || "Untitled context", createdAt: nowIso() });
  await putOne(STORES.contexts, saved);
  emitStorageChange();
  return saved;
}

export async function deleteContext(id: string): Promise<void> {
  await deleteOne(STORES.contexts, id);
  emitStorageChange();
}

/* ---------- usage log (local only; never contains prompt text) ---------- */
export const listUsage = () => readAll<UsageEvent>(STORES.usage, (x) => UsageEventSchema.safeParse(x)).then((l) => l.sort((a, b) => b.at.localeCompare(a.at)));

export async function recordUsage(e: Omit<UsageEvent, "id" | "at"> & { at?: string }): Promise<void> {
  const ev = UsageEventSchema.parse({ id: newId("u"), at: e.at ?? nowIso(), ...e });
  await putOne(STORES.usage, ev);
  // Keep the log bounded: drop events older than 120 days, at most once in a while.
  if (Math.random() < 0.05) {
    const cutoff = Date.now() - 120 * 86_400_000;
    for (const old of await listUsage()) if (new Date(old.at).getTime() < cutoff) await deleteOne(STORES.usage, old.id);
  }
  emitStorageChange();
}

export async function clearUsage(): Promise<void> {
  for (const e of await listUsage()) await deleteOne(STORES.usage, e.id);
  emitStorageChange();
}
