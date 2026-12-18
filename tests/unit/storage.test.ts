import { describe, expect, it } from "vitest";
import {
  createProject, deleteAllData, deleteProject, duplicateProject, getProject, getSettings, listLibrary, listProjects,
  listTemplates, renameProject, saveProject, saveSettings, saveTemplate, deleteTemplate, putOne, STORES,
} from "@/storage";

const mk = (d = "Write a blog post about dogs") => createProject({ description: d, depth: "balanced", targetFormat: "general" });

describe("project storage", () => {
  it("creates, reads and lists projects (newest first)", async () => {
    const a = await mk("Write an essay about cats and dogs");
    await new Promise((r) => setTimeout(r, 5));
    const b = await mk("Plan a marketing campaign for my startup");
    expect((await getProject(a.id))!.originalDescription).toBe("Write an essay about cats and dogs");
    expect((await listProjects()).map((p) => p.id)).toEqual([b.id, a.id]);
  });

  it("rejects descriptions that are too short or too long", async () => {
    await expect(mk("hi")).rejects.toThrow(/short/);
    await expect(mk("x".repeat(4001))).rejects.toThrow(/long/);
  });

  it("preserves the original description verbatim (minus control characters)", async () => {
    const p = await mk("  Draft a memo\u0000 about    spacing\n\nand tabs  ");
    expect(p.originalDescription).toBe("Draft a memo about    spacing\n\nand tabs");
  });

  it("renames, validating the name", async () => {
    const p = await mk();
    expect((await renameProject(p.id, "  New   name ")).name).toBe("New name");
    await expect(renameProject(p.id, "   ")).rejects.toThrow();
    await expect(renameProject("missing", "x")).rejects.toThrow(/not found/);
  });

  it("duplicates with a new id and independent data", async () => {
    const p = await mk();
    const copy = await duplicateProject(p.id);
    expect(copy.id).not.toBe(p.id);
    expect(copy.name).toBe(`${p.name} (copy)`);
    await renameProject(copy.id, "Changed");
    expect((await getProject(p.id))!.name).toBe(p.name);
  });

  it("deletes", async () => {
    const p = await mk();
    await deleteProject(p.id);
    expect(await getProject(p.id)).toBeNull();
    expect(await listProjects()).toEqual([]);
  });

  it("refuses to save invalid data and skips corrupted records on read", async () => {
    const p = await mk();
    await expect(saveProject({ ...p, name: "" })).rejects.toThrow();
    await putOne(STORES.projects, { id: "bad", name: 5 });
    expect((await listProjects()).map((x) => x.id)).toEqual([p.id]);
  });

  it("lists prompts across projects for the library", async () => {
    const p = await mk();
    await saveProject({ ...p, prompts: [{ id: "pr1", target: "claude", text: "hello", detail: "standard", createdAt: "2026-01-01T00:00:00.000Z", edited: false, aiRefined: false }], activePromptId: "pr1" });
    const lib = await listLibrary();
    expect(lib).toHaveLength(1);
    expect(lib[0]).toMatchObject({ projectId: p.id, isActive: true });
  });

  it("deletes all local data", async () => {
    await mk();
    await saveTemplate("T", "A starting point description");
    await saveSettings({ theme: "dark" });
    await deleteAllData();
    expect(await listProjects()).toEqual([]);
    expect(await listTemplates()).toEqual([]);
    expect((await getSettings()).theme).toBe("system");
  });
});

describe("settings & templates", () => {
  it("returns defaults and persists changes", async () => {
    expect(await getSettings()).toMatchObject({ theme: "system", defaultDepth: "balanced", defaultTarget: "general", onboardingDismissed: false });
    await saveSettings({ defaultDepth: "thorough", onboardingDismissed: true });
    expect(await getSettings()).toMatchObject({ defaultDepth: "thorough", onboardingDismissed: true });
  });

  it("saves and deletes templates", async () => {
    const t = await saveTemplate("  My  idea ", "Describe a weekly newsletter for my team");
    expect((await listTemplates())[0]).toMatchObject({ id: t.id, title: "My idea" });
    await deleteTemplate(t.id);
    expect(await listTemplates()).toEqual([]);
  });
});
