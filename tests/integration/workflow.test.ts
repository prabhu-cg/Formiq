import { describe, expect, it } from "vitest";
import { buildBlueprint } from "@/blueprint/build";
import * as B from "@/blueprint/edit";
import { answerQuestion, currentQuestion, finish, isComplete, toQaPairs } from "@/discovery/engine";
import { analyzeIntent } from "@/intent/heuristics";
import { generatePrompt, toMarkdown, toText } from "@/prompt-generator";
import { assessQuality } from "@/quality/score";
import { createProject, getProject, saveProject, listProjects, createBackup, serializeBackup, parseBackup, importBackup, deleteAllData } from "@/storage";
import { BlueprintSchema, ProjectSchema } from "@/schemas";
import { SAMPLES, newSession } from "../helpers/fixtures";

const NOW = "2026-01-02T00:00:00.000Z";

describe("complete workflow: idea → discovery → blueprint → prompt → quality → export → restore", () => {
  it("works end to end for an incomplete idea, persisting and restoring at every stage", async () => {
    // 1. idea + intent
    const project = await createProject({ description: SAMPLES.incomplete, depth: "balanced", targetFormat: "claude" });
    const { intent, session: s0 } = newSession(project.originalDescription);
    expect(intent.primaryCategory).toBe("writing");
    await saveProject({ ...project, intent, discovery: s0, stage: "discovery" });

    // 2. discovery: answer some, skip one, say "don't know" to one, revise one
    let s = s0;
    const answers: Record<string, string> = { audience: "Dog owners in their 30s", tone: "Friendly", outcome: "Get readers to adopt a rescue dog" };
    let n = 0;
    while (!isComplete(s, intent) && n++ < 20) {
      const q = currentQuestion(s, intent)!;
      if (answers[q.topic]) s = answerQuestion(s, q.id, { status: "answered", value: answers[q.topic] }, NOW);
      else if (n % 2) s = answerQuestion(s, q.id, { status: "skipped" }, NOW);
      else s = answerQuestion(s, q.id, { status: "unknown" }, NOW);
    }
    s = answerQuestion(s, "q_tone", { status: "answered", value: "Warm and friendly" }, NOW); // revise
    s = finish(s, NOW);
    const qa = toQaPairs(s);
    expect(qa.find((q) => q.topic === "tone")!.value).toBe("Warm and friendly");

    // 3. refresh: discovery state survives a reload
    await saveProject({ ...(await getProject(project.id))!, discovery: s });
    expect((await getProject(project.id))!.discovery!.answers["q_tone"].value).toBe("Warm and friendly");

    // 4. blueprint is valid, original text preserved, answers marked confirmed
    let bp = buildBlueprint({ description: project.originalDescription, intent, qa });
    expect(BlueprintSchema.safeParse(bp).success).toBe(true);
    expect(bp.context.audience).toEqual({ text: "Dog owners in their 30s", source: "confirmed" });
    expect(bp.output.tone.text).toBe("Warm and friendly");

    // 5. edit + approve
    bp = B.addItem(bp, "requirements.constraints", "Maximum 500 words");
    bp = B.setField(bp, "execution.outputFormat", "Blog post");
    bp = B.approve(bp);
    expect(bp.approved).toBe(true);

    // 6. generate, assess, export
    const prompt = generatePrompt(bp, "claude");
    const quality = assessQuality(bp, prompt.text, intent);
    expect(prompt.text).toContain("Maximum 500 words");
    expect(prompt.text).toContain("Dog owners in their 30s");
    expect(quality.kind).toBe("instruction-quality");
    const md = toMarkdown({ name: bp.overview.name, originalDescription: project.originalDescription }, prompt, quality);
    expect(md).toContain("Instruction quality assessment");
    expect(toText(prompt).trim()).toBe(prompt.text);

    // 7. persist full project, backup, wipe, restore
    const full = await saveProject({ ...(await getProject(project.id))!, intent, blueprint: bp, prompts: [prompt], activePromptId: prompt.id, quality, stage: "prompt" });
    const backupText = serializeBackup(await createBackup());
    await deleteAllData();
    expect(await listProjects()).toEqual([]);
    const parsed = parseBackup(backupText);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const res = await importBackup(parsed.backup, "merge");
    expect(res).toMatchObject({ added: 1, skipped: 0 });
    const restored = (await getProject(project.id))!;
    expect(ProjectSchema.safeParse(restored).success).toBe(true);
    expect(restored.prompts[0].text).toBe(prompt.text);
    expect(restored.originalDescription).toBe(SAMPLES.incomplete);
    expect(restored.updatedAt).toBe(full.updatedAt);
  });

  it("handles a rich description with little or no discovery", () => {
    const { intent, session } = newSession(SAMPLES.rich, "quick");
    expect(isComplete(session, intent)).toBe(true);
    const bp = buildBlueprint({ description: SAMPLES.rich, intent, qa: [] });
    const q = assessQuality(bp, generatePrompt(bp, "general").text, intent);
    expect(q.overall).toBeGreaterThan(40);
  });
});

describe("restore safety", () => {
  const good = async () => {
    const p = await createProject({ description: "Write a blog post about dogs", depth: "balanced", targetFormat: "general" });
    return { p, text: serializeBackup(await createBackup()) };
  };

  it("merge only replaces projects with newer imported copies", async () => {
    const { p, text } = await good();
    const parsed = parseBackup(text);
    if (!parsed.ok) throw new Error("parse");
    expect(await importBackup(parsed.backup, "merge")).toMatchObject({ added: 0, updated: 0, unchanged: 1 });
    await saveProject({ ...p, name: "Edited locally" });
    expect(await importBackup(parsed.backup, "merge")).toMatchObject({ unchanged: 1 });
    expect((await getProject(p.id))!.name).toBe("Edited locally");
  });

  it("replace discards local projects first", async () => {
    const { text } = await good();
    await createProject({ description: "Another local project here", depth: "quick", targetFormat: "gemini" });
    const parsed = parseBackup(text);
    if (!parsed.ok) throw new Error("parse");
    await importBackup(parsed.backup, "replace");
    expect(await listProjects()).toHaveLength(1);
  });

  it("treats imports as untrusted: rejects junk, skips bad records, strips control characters", async () => {
    expect(parseBackup("not json")).toMatchObject({ ok: false });
    expect(parseBackup(JSON.stringify({ hello: "world" }))).toMatchObject({ ok: false });
    expect(parseBackup("x".repeat(21 * 1024 * 1024))).toMatchObject({ ok: false });
    const { p } = await good();
    const evil = { ...p, id: "evil", name: "<img src=x onerror=alert(1)>\u0000Name", extra: "dropped" };
    const parsed = parseBackup(JSON.stringify({ format: "formiq-backup", version: 1, exportedAt: NOW, projects: [evil, { id: "broken" }, 42], templates: [] }));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.backup.skipped).toBe(2);
    expect(parsed.backup.projects).toHaveLength(1);
    expect(parsed.backup.projects[0].name).not.toContain("\u0000");
    expect("extra" in parsed.backup.projects[0]).toBe(false);
    // stored as inert text; the UI renders it via React (escaped), never as HTML
    expect(parsed.backup.projects[0].name).toContain("<img");
  });
});

describe("analysis of tricky inputs end-to-end", () => {
  it.each(Object.entries(SAMPLES))("%s sample flows through every stage without invalid data", (_n, text) => {
    const { intent, session } = newSession(text);
    const bp = buildBlueprint({ description: text, intent, qa: toQaPairs(session) });
    const prompt = generatePrompt(bp, "general");
    expect(BlueprintSchema.safeParse(bp).success).toBe(true);
    expect(prompt.text.length).toBeGreaterThan(20);
    expect(analyzeIntent(text).primaryObjective.text.length).toBeGreaterThan(0);
  });
});
