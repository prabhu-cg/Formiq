import { describe, expect, it } from "vitest";
import { DEFAULT_FILTER, allTags, duplicateRow, exportLibrary, filterLibrary, importLibrary, libraryToMarkdown, loadLibrary, MAX_LIBRARY_IMPORT_BYTES, parseLibraryImport } from "@/library";
import { buildBlueprint } from "@/blueprint/build";
import { analyzeIntent } from "@/intent/heuristics";
import { addVersion, composeVersion } from "@/prompt-generator";
import { createProject, saveProject } from "@/storage";
import { createCollection, deleteCollection, libraryKey, updateLibraryMeta, listCollections, saveBlueprintTemplate, listBlueprintTemplates, deleteBlueprintTemplate, saveContext, listContexts, recordUsage, listUsage, clearUsage } from "@/storage/library";
import { blueprintToTemplate } from "@/blueprint/templates";
import type { Project } from "@/schemas";
import { SAMPLES } from "../helpers/fixtures";

async function seed() {
  const intent = analyzeIntent(SAMPLES.rich);
  const bp = buildBlueprint({ description: SAMPLES.rich, intent, qa: [] });
  let p: Project = { ...(await createProject({ description: SAMPLES.rich, depth: "balanced", targetFormat: "general" })), blueprint: bp, intent, prompts: [] };
  p = addVersion(p, composeVersion(bp, intent, "general", "standard"), 50).project;
  p = addVersion(p, composeVersion(bp, intent, "claude", "concise", { variation: "concise" }), 50).project;
  await saveProject(p);
  return p;
}

describe("library", () => {
  it("lists every version across projects with its project", async () => {
    const p = await seed();
    const { rows } = await loadLibrary();
    expect(rows).toHaveLength(2);
    expect(rows.every((r) => r.projectId === p.id)).toBe(true);
    expect(rows.some((r) => r.variation === "concise")).toBe(true);
  });

  it("favourites, tags, archive and collections persist and filter", async () => {
    const p = await seed();
    const col = await createCollection("Client work");
    const [a, b] = p.prompts;
    await updateLibraryMeta(libraryKey(p.id, a.id), { favorite: true, tags: ["email", "q1"], collectionIds: [col.id] });
    await updateLibraryMeta(libraryKey(p.id, b.id), { archived: true });
    const { rows } = await loadLibrary();
    expect(filterLibrary(rows, { ...DEFAULT_FILTER, favoritesOnly: true })).toHaveLength(1);
    expect(filterLibrary(rows, { ...DEFAULT_FILTER, tag: "email" })).toHaveLength(1);
    expect(filterLibrary(rows, { ...DEFAULT_FILTER, collectionId: col.id })).toHaveLength(1);
    expect(filterLibrary(rows, DEFAULT_FILTER)).toHaveLength(1); // archived hidden by default
    expect(filterLibrary(rows, { ...DEFAULT_FILTER, archived: "only" })).toHaveLength(1);
    expect(filterLibrary(rows, { ...DEFAULT_FILTER, archived: "all" })).toHaveLength(2);
    expect(allTags(rows)).toEqual(["email", "q1"]);
    expect(filterLibrary(rows, { ...DEFAULT_FILTER, archived: "all", query: "zzzz-no-match" })).toHaveLength(0);
    await deleteCollection(col.id);
    expect(await listCollections()).toHaveLength(0);
  });

  it("exports JSON that imports back, skipping duplicates and restoring tags and collections", async () => {
    const p = await seed();
    await updateLibraryMeta(libraryKey(p.id, p.prompts[0].id), { tags: ["keep"], favorite: true });
    const { rows, collections } = await loadLibrary();
    const json = exportLibrary(rows, collections);
    const parsed = parseLibraryImport(json);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.items).toHaveLength(2);
    const first = await importLibrary(parsed.items);
    expect(first.added + first.duplicates).toBe(2);
    expect((await importLibrary(parsed.items)).added).toBe(0);
    const again = await loadLibrary();
    expect(again.rows.some((r) => r.kind === "item")).toBe(first.added > 0);
    expect(libraryToMarkdown(rows)).toContain("#");
  });

  it("treats imports as untrusted: bad JSON, wrong format, oversize, invalid rows and control characters", async () => {
    expect(parseLibraryImport("nope")).toMatchObject({ ok: false });
    expect(parseLibraryImport(JSON.stringify({ format: "something-else", items: [] }))).toMatchObject({ ok: false });
    expect(parseLibraryImport("x".repeat(MAX_LIBRARY_IMPORT_BYTES + 1))).toMatchObject({ ok: false });
    const res = parseLibraryImport(JSON.stringify({ format: "formiq-library", version: 1, exportedAt: "2026-01-01T00:00:00.000Z", items: [{ title: "Ok\u0000 title", text: "Hello\u0007 world prompt", target: "general" }, { title: "", text: 5 }, "junk"] }));
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.items).toHaveLength(1);
    expect(res.skipped).toBe(2);
    expect(res.items[0].title).not.toMatch(/\u0000/);
    expect(res.items[0].text).not.toMatch(/\u0007/);
  });

  it("duplicates a row into a standalone library item", async () => {
    await seed();
    const { rows } = await loadLibrary();
    await duplicateRow(rows[0]);
    const after = await loadLibrary();
    expect(after.rows).toHaveLength(3);
    expect(after.rows.filter((r) => r.kind === "item")).toHaveLength(1);
  });
});

describe("blueprint templates, contexts and usage log storage", () => {
  it("saves and deletes user blueprint templates", async () => {
    const bp = buildBlueprint({ description: SAMPLES.rich, intent: analyzeIntent(SAMPLES.rich), qa: [] });
    const t = await saveBlueprintTemplate(blueprintToTemplate(bp, { title: "My template", idea: SAMPLES.rich }));
    expect((await listBlueprintTemplates()).map((x) => x.id)).toContain(t.id);
    expect(t.builtIn).toBe(false);
    await deleteBlueprintTemplate(t.id);
    expect(await listBlueprintTemplates()).toHaveLength(0);
  });

  it("saves contexts and keeps a usage log with no prompt text", async () => {
    await saveContext({ name: "Ctx", audience: "Founders", environment: "", tone: "", language: "", constraints: [], notes: "" });
    expect(await listContexts()).toHaveLength(1);
    await recordUsage({ task: "blueprint", credits: 3, provider: "mock", providerKind: "mock", metered: false, ok: true });
    const [e] = await listUsage();
    expect(Object.keys(e).sort()).toEqual(["at", "credits", "id", "metered", "ok", "provider", "providerKind", "task"].sort());
    await clearUsage();
    expect(await listUsage()).toHaveLength(0);
  });
});
