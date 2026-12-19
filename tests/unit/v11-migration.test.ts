import { describe, expect, it } from "vitest";
import { createBackup, importBackup, parseBackup, serializeBackup } from "@/storage/backup";
import { migrateProject } from "@/storage/migrate";
import { getProject, listProjects, putOne, runMigrations, STORES } from "@/storage";
import { ProjectSchema, SCHEMA_VERSION } from "@/schemas";
import { buildBlueprint } from "@/blueprint/build";
import { analyzeIntent } from "@/intent/heuristics";
import { generatePrompt } from "@/prompt-generator";
import { SAMPLES } from "../helpers/fixtures";

/** A project exactly as V1.0 wrote it: no schemaVersion, revision, history, kinds or settings on prompts. */
function v10Project() {
  const intent = analyzeIntent(SAMPLES.rich);
  const bp = buildBlueprint({ description: SAMPLES.rich, intent, qa: [] });
  const prompt = generatePrompt(bp, "general", "standard");
  const strip = <T extends Record<string, unknown>>(o: T, keys: string[]) => Object.fromEntries(Object.entries(o).filter(([k]) => !keys.includes(k)));
  const old = strip(bp as never, ["revision", "extensions", "dismissedConflicts", "industry"]);
  const oldPrompt = strip(prompt as never, ["kind", "originalText", "blueprintRevision", "settings", "quality"]);
  return {
    id: "v10_project",
    name: "Old project",
    createdAt: "2026-05-01T10:00:00.000Z",
    updatedAt: "2026-05-02T10:00:00.000Z",
    originalDescription: SAMPLES.rich,
    stage: "prompt",
    depth: "balanced",
    targetFormat: "general",
    intent: strip(intent as never, ["industry", "complexitySignals", "dependencies"]),
    blueprint: old,
    prompts: [{ ...oldPrompt, edited: true, text: "My hand-edited prompt text" }],
    activePromptId: prompt.id,
  };
}

describe("V1.0 -> V1.1 migration", () => {
  it("fills new fields without touching what the user wrote", () => {
    const raw = v10Project();
    const m = migrateProject(raw) as Record<string, unknown>;
    const parsed = ProjectSchema.safeParse(m);
    expect(parsed.success).toBe(true);
    if (!parsed.success) return;
    expect(parsed.data.schemaVersion).toBe(SCHEMA_VERSION);
    expect(parsed.data.blueprint!.revision).toBe(1);
    expect(parsed.data.prompts[0].text).toBe("My hand-edited prompt text");
    expect(parsed.data.prompts[0].kind).toBe("edited");
    expect(parsed.data.originalDescription).toBe(raw.originalDescription);
    expect(parsed.data.blueprintHistory).toEqual([]);
    expect(parsed.data.updatedAt).toBe(raw.updatedAt);
  });

  it("is idempotent and leaves non-objects alone", () => {
    const once = migrateProject(v10Project());
    expect(migrateProject(once)).toEqual(once);
    expect(migrateProject("junk")).toBe("junk");
    expect(migrateProject(null)).toBeNull();
  });

  it("opens a V1.0 record straight from IndexedDB and rewrites it with runMigrations, keeping its dates", async () => {
    await putOne(STORES.projects, v10Project());
    const p = await getProject("v10_project");
    expect(p?.name).toBe("Old project");
    expect(p?.schemaVersion).toBe(SCHEMA_VERSION);
    expect(await runMigrations()).toBeGreaterThanOrEqual(0);
    expect((await listProjects())[0].updatedAt).toBe("2026-05-02T10:00:00.000Z");
    expect(await runMigrations()).toBe(0);
  });

  it("restores a V1.0 backup file", async () => {
    const text = JSON.stringify({ format: "formiq-backup", version: 1, exportedAt: "2026-05-03T00:00:00.000Z", projects: [v10Project()], templates: [], settings: { theme: "dark", defaultDepth: "quick", defaultTarget: "claude", onboardingDismissed: true } });
    const parsed = parseBackup(text);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const res = await importBackup(parsed.backup, "merge");
    expect(res).toMatchObject({ added: 1, skipped: 0 });
    const p = await getProject("v10_project");
    expect(p?.prompts[0].text).toBe("My hand-edited prompt text");
  });

  it("round-trips a V1.1 backup including new stores", async () => {
    await putOne(STORES.projects, v10Project());
    const b = await createBackup();
    expect(b.version).toBe(2);
    const again = parseBackup(serializeBackup(b));
    expect(again.ok).toBe(true);
  });

  it("rejects corrupt backups without changing anything", async () => {
    expect(parseBackup("{not json").ok).toBe(false);
    expect(parseBackup(JSON.stringify({ format: "other" })).ok).toBe(false);
    expect((await listProjects()).length).toBe(0);
  });
});
