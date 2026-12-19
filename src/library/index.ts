import { z } from "zod";
import { CATEGORIES, TargetFormatSchema, type Category, type Collection, type LibraryMeta, type Project, type VariationKind } from "@/schemas";
import { CategorySchema } from "@/schemas";
import { LIMITS } from "@/schemas";
import { addLibraryItem, createCollection, libraryKey, listCollections, listLibraryItems, listLibraryMeta, updateLibraryMeta } from "@/storage/library";
import { listProjects } from "@/storage/projects";
import { sanitizeInput, truncate } from "@/utils/text";
import { nowIso } from "@/utils/id";

/** The prompt library: every prompt version across projects, plus imported prompts, with metadata overlaid. */

export interface LibraryRow {
  key: string;
  kind: "version" | "item";
  projectId?: string;
  projectName: string;
  promptId?: string;
  itemId?: string;
  title: string;
  text: string;
  target: string;
  category: Category;
  createdAt: string;
  isActive: boolean;
  edited: boolean;
  aiRefined: boolean;
  variation?: VariationKind;
  notes?: string;
  meta: LibraryMeta;
}

const defaultMeta = (key: string): LibraryMeta => ({ key, favorite: false, archived: false, tags: [], collectionIds: [], updatedAt: "" });

export function rowsFromProjects(projects: Project[], metas: LibraryMeta[]): LibraryRow[] {
  const byKey = new Map(metas.map((m) => [m.key, m]));
  return projects.flatMap((p) =>
    p.prompts.map((v) => {
      const key = libraryKey(p.id, v.id);
      return {
        key,
        kind: "version" as const,
        projectId: p.id,
        projectName: p.name,
        promptId: v.id,
        title: v.name ?? p.name,
        text: v.text,
        target: v.target,
        category: p.blueprint?.overview.category ?? p.intent?.primaryCategory ?? "general",
        createdAt: v.createdAt,
        isActive: p.activePromptId === v.id,
        edited: v.edited,
        aiRefined: v.aiRefined,
        variation: v.settings?.variation,
        notes: v.notes,
        meta: byKey.get(key) ?? defaultMeta(key),
      };
    }),
  );
}

export async function loadLibrary(): Promise<{ rows: LibraryRow[]; collections: Collection[] }> {
  const [projects, metas, items, collections] = await Promise.all([listProjects(), listLibraryMeta(), listLibraryItems(), listCollections()]);
  const byKey = new Map(metas.map((m) => [m.key, m]));
  const itemRows: LibraryRow[] = items.map((i) => ({
    key: i.id,
    kind: "item",
    projectName: "Imported",
    itemId: i.id,
    title: i.title,
    text: i.text,
    target: i.target,
    category: i.category,
    createdAt: i.createdAt,
    isActive: false,
    edited: false,
    aiRefined: false,
    meta: byKey.get(i.id) ?? defaultMeta(i.id),
  }));
  return { rows: [...rowsFromProjects(projects, metas), ...itemRows].sort((a, b) => b.createdAt.localeCompare(a.createdAt)), collections };
}

export interface LibraryFilter {
  query: string;
  target: string | "all";
  category: Category | "all";
  tag: string | "all";
  collectionId: string | "all";
  favoritesOnly: boolean;
  archived: "hide" | "only" | "all";
  sort: "newest" | "oldest" | "title";
}

export const DEFAULT_FILTER: LibraryFilter = { query: "", target: "all", category: "all", tag: "all", collectionId: "all", favoritesOnly: false, archived: "hide", sort: "newest" };

export function filterLibrary(rows: LibraryRow[], f: LibraryFilter): LibraryRow[] {
  const q = f.query.trim().toLowerCase();
  const out = rows.filter((r) => {
    if (f.archived === "hide" && r.meta.archived) return false;
    if (f.archived === "only" && !r.meta.archived) return false;
    if (f.favoritesOnly && !r.meta.favorite) return false;
    if (f.target !== "all" && r.target !== f.target) return false;
    if (f.category !== "all" && r.category !== f.category) return false;
    if (f.tag !== "all" && !r.meta.tags.includes(f.tag)) return false;
    if (f.collectionId !== "all" && !r.meta.collectionIds.includes(f.collectionId)) return false;
    if (q && !`${r.title} ${r.projectName} ${r.text} ${r.meta.tags.join(" ")} ${r.notes ?? ""}`.toLowerCase().includes(q)) return false;
    return true;
  });
  return out.sort((a, b) => (f.sort === "title" ? a.title.localeCompare(b.title) : f.sort === "oldest" ? a.createdAt.localeCompare(b.createdAt) : b.createdAt.localeCompare(a.createdAt)));
}

export const allTags = (rows: LibraryRow[]) => [...new Set(rows.flatMap((r) => r.meta.tags))].sort();

/* ---------- export / import ---------- */

export const LIBRARY_FORMAT = "formiq-library" as const;

const ImportItem = z.object({
  title: z.string().min(1).max(80),
  text: z.string().min(1).max(LIMITS.promptMax),
  target: TargetFormatSchema.default("general"),
  category: CategorySchema.default("general"),
  tags: z.array(z.string().max(30)).max(12).default([]),
  favorite: z.boolean().default(false),
  collections: z.array(z.string().max(60)).max(12).default([]),
});
const ImportFile = z.object({ format: z.literal(LIBRARY_FORMAT), version: z.literal(1), exportedAt: z.string(), items: z.array(z.unknown()).max(2000) });
export type ImportItemT = z.infer<typeof ImportItem>;
export const MAX_LIBRARY_IMPORT_BYTES = 10 * 1024 * 1024;

export function exportLibrary(rows: LibraryRow[], collections: Collection[]): string {
  const name = new Map(collections.map((c) => [c.id, c.name]));
  return JSON.stringify(
    {
      format: LIBRARY_FORMAT,
      version: 1,
      exportedAt: nowIso(),
      items: rows.map((r) => ({ title: r.title, text: r.text, target: r.target, category: r.category, tags: r.meta.tags, favorite: r.meta.favorite, collections: r.meta.collectionIds.map((id) => name.get(id)).filter(Boolean) })),
    },
    null,
    2,
  );
}

export function libraryToMarkdown(rows: LibraryRow[]): string {
  return rows.map((r) => `## ${r.title}\n\n- Target: ${r.target}\n- Category: ${r.category}${r.meta.tags.length ? `\n- Tags: ${r.meta.tags.join(", ")}` : ""}\n\n\`\`\`\`text\n${r.text}\n\`\`\`\`\n`).join("\n");
}

/** Imports are untrusted: size-capped, validated per item, and text-sanitised. Bad items are counted and skipped. */
export function parseLibraryImport(text: string): { ok: true; items: ImportItemT[]; skipped: number } | { ok: false; error: string } {
  if (text.length > MAX_LIBRARY_IMPORT_BYTES) return { ok: false, error: "That file is too large to be a Formiq library export." };
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return { ok: false, error: "That file is not valid JSON." };
  }
  const f = ImportFile.safeParse(json);
  if (!f.success) return { ok: false, error: "That file is not a Formiq library export." };
  let skipped = 0;
  const items: ImportItemT[] = [];
  for (const raw of f.data.items) {
    const r = ImportItem.safeParse(raw);
    if (!r.success) {
      skipped++;
      continue;
    }
    items.push({ ...r.data, title: truncate(sanitizeInput(r.data.title).replace(/\s+/g, " "), 80), text: sanitizeInput(r.data.text), tags: r.data.tags.map((t) => sanitizeInput(t)) });
  }
  return { ok: true, items, skipped };
}

export async function importLibrary(items: ImportItemT[]): Promise<{ added: number; duplicates: number }> {
  const existing = await loadLibrary();
  const have = new Set(existing.rows.map((r) => `${r.title}\n${r.text}`));
  const cols = new Map(existing.collections.map((c) => [c.name.toLowerCase(), c]));
  let added = 0;
  let duplicates = 0;
  for (const it of items) {
    if (have.has(`${it.title}\n${it.text}`)) {
      duplicates++;
      continue;
    }
    const saved = await addLibraryItem({ title: it.title, text: it.text, target: it.target, category: it.category, source: "import" });
    const collectionIds: string[] = [];
    for (const name of it.collections) {
      let c = cols.get(name.toLowerCase());
      if (!c) {
        c = await createCollection(name);
        cols.set(name.toLowerCase(), c);
      }
      collectionIds.push(c.id);
    }
    await updateLibraryMeta(saved.id, { tags: it.tags, favorite: it.favorite, collectionIds });
    have.add(`${it.title}\n${it.text}`);
    added++;
  }
  return { added, duplicates };
}

/** Copy a library row into a standalone item (so it can be tagged, edited elsewhere, or survive deleting the project). */
export async function duplicateRow(r: LibraryRow): Promise<void> {
  const saved = await addLibraryItem({ title: `${r.title} (copy)`, text: r.text, target: r.target, category: r.category, source: "manual" });
  await updateLibraryMeta(saved.id, { tags: r.meta.tags, collectionIds: r.meta.collectionIds });
}

export { CATEGORIES };
