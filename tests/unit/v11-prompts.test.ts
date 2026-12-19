import { describe, expect, it } from "vitest";
import { buildBlueprint } from "@/blueprint/build";
import * as E from "@/blueprint/edit";
import { analyzeIntent } from "@/intent/heuristics";
import {
  STYLES, STYLE_ORDER, VARIATIONS, VARIATION_ORDER, addVersion, buildVariation, comparePrompts, compareVariations, composePrompt, composeVersion, deleteVersion, duplicateVersion,
  getProfile, listProfiles, makeRoom, makeVersion, registerProfile, removable, restoreVersion, saveEdit, setActiveVersion, updateVersionMeta, versionLabel,
} from "@/prompt-generator";
import { assessQuality, QUALITY_DISCLAIMER } from "@/quality/score";
import { assessAiHeuristic } from "@/quality/ai";
import { DEFAULT_PLANS } from "@/entitlements/plans";
import { AiQualityResultSchema, QualityReportSchema, type Project } from "@/schemas";
import { createProject } from "@/storage";
import { SAMPLES } from "../helpers/fixtures";

const intent = analyzeIntent(SAMPLES.complex);
const bp0 = buildBlueprint({ description: SAMPLES.complex, intent, qa: [] });
const withPriorities = () => {
  let bp = bp0;
  for (const t of ["Export results as a CSV file", "Send a weekly summary email", "Show a reporting dashboard"]) bp = E.addItem(bp, "requirements.functional", t);
  const [a, b, c] = E.listOf(bp, "requirements.functional");
  bp = E.setPriority(bp, "requirements.functional", a.id, "must");
  bp = E.setPriority(bp, "requirements.functional", b.id, "could");
  bp = E.setGroup(bp, "requirements.functional", c.id, "Reporting");
  return bp;
};
const proj = async (n = 1): Promise<Project> => {
  const base = await createProject({ description: SAMPLES.rich, depth: "balanced", targetFormat: "general" });
  const bp = buildBlueprint({ description: SAMPLES.rich, intent: analyzeIntent(SAMPLES.rich), qa: [] });
  let p: Project = { ...base, blueprint: bp, intent: analyzeIntent(SAMPLES.rich), prompts: [] };
  for (let i = 0; i < n; i++) {
    const r = addVersion(p, composeVersion(bp, p.intent, "general", "standard", { name: undefined }), 100);
    p = r.project;
  }
  return p;
};

describe("target profiles", () => {
  it("registers the expected built-ins, with coding and website-builder as Pro", () => {
    const ids = listProfiles().map((p) => p.id);
    for (const id of ["general", "chatgpt", "claude", "gemini", "coding", "website-builder"]) expect(ids).toContain(id);
    expect(getProfile("coding").requires).toBe("model_advanced");
    expect(getProfile("general").requires).toBeUndefined();
    expect(DEFAULT_PLANS.free.features).not.toContain(getProfile("coding").requires);
  });

  it("lets a new profile be added as data, with no composer change", () => {
    registerProfile({ ...getProfile("general"), id: "test-tool", label: "Test tool", group: "general", renderer: "labelled", titles: { ...getProfile("general").titles, objective: "GOAL" } });
    const text = composePrompt(bp0, "test-tool", "standard");
    expect(text).toMatch(/GOAL/);
  });

  it("falls back to general for an unknown target instead of throwing", () => {
    expect(getProfile("does-not-exist").id).toBe("general");
    expect(() => composePrompt(bp0, "does-not-exist", "standard")).not.toThrow();
  });

  it("lays out the same blueprint differently per target but never drops a requirement", () => {
    const texts = ["general", "chatgpt", "claude", "gemini", "coding", "website-builder"].map((t) => composePrompt(bp0, t, "standard"));
    expect(new Set(texts).size).toBeGreaterThan(3);
    const must = E.listOf(bp0, "requirements.functional").map((i) => i.text);
    for (const t of texts) for (const m of must) expect(t).toContain(m);
  });

  it("claims nothing about model performance", () => {
    for (const p of listProfiles()) expect(p.description).not.toMatch(/best|outperform|guarantee|proven|better results/i);
  });
});

describe("styles", () => {
  it("offers four styles, and detail grows with the style", () => {
    expect(STYLE_ORDER).toEqual(["concise", "standard", "detailed", "comprehensive"]);
    expect(STYLES.standard.label).toBe("Balanced");
    const len = (s: (typeof STYLE_ORDER)[number]) => composePrompt(bp0, "general", s).length;
    expect(len("concise")).toBeLessThan(len("standard"));
    expect(len("standard")).toBeLessThanOrEqual(len("detailed"));
    expect(len("detailed")).toBeLessThan(len("comprehensive"));
  });

  it("is deterministic", () => {
    expect(composePrompt(bp0, "claude", "detailed")).toBe(composePrompt(bp0, "claude", "detailed"));
  });
});

describe("priorities and dependencies in the prompt", () => {
  it("shows priorities and groups, and concise drops 'could' items while keeping 'must'", () => {
    const bp = withPriorities();
    const [a, b] = E.listOf(bp, "requirements.functional");
    const full = composePrompt(bp, "general", "standard");
    expect(full).toContain(a.text);
    expect(full).toContain(b.text);
    expect(full).toMatch(/must/i);
    const concise = composePrompt(bp, "general", "concise");
    expect(concise).toContain(a.text);
    expect(concise).not.toContain(b.text);
  });
});

describe("variations", () => {
  it("are structurally different from each other, not rewordings", () => {
    const bp = withPriorities();
    const texts = VARIATION_ORDER.map((k) => composePrompt(bp, "general", "standard", k));
    expect(new Set(texts).size).toBe(VARIATION_ORDER.length);
    for (const k of VARIATION_ORDER) {
      const c = compareVariations(bp, "general", null, k);
      const structural = c.diff.sectionsAdded.length + c.diff.sectionsRemoved.length + c.diff.added.length + c.diff.removed.length;
      expect(structural, k).toBeGreaterThan(0);
    }
  });

  it("declares every instruction a variation adds, and keeps the user's own requirements", () => {
    const bp = withPriorities();
    const must = E.listOf(bp, "requirements.functional")[0].text;
    for (const k of VARIATION_ORDER) {
      const side = buildVariation(bp, "general", k);
      expect(VARIATIONS[k].useCase.length).toBeGreaterThan(10);
      expect(side.summary.length).toBeGreaterThan(10);
      expect(side.text).toContain(must);
      for (const added of side.addedInstructions) expect(side.text).toContain(added);
    }
  });

  it("compares two variations with word, section and constraint differences", () => {
    const c = compareVariations(withPriorities(), "general", "concise", "detailed");
    expect(c.diff.words.a).toBeLessThan(c.diff.words.b);
    expect(c.diff.identical).toBe(false);
    expect(comparePrompts("a\nb", "a\nb").identical).toBe(true);
  });
});

describe("version history", () => {
  it("adds a new version for every change and never overwrites an earlier one", async () => {
    let p = await proj(1);
    const first = p.prompts[0];
    const r = saveEdit(p, first.id, "My own wording of the prompt", 10, p.blueprint!, p.intent);
    expect(r.status).toBe("added");
    p = r.project;
    expect(p.prompts).toHaveLength(2);
    expect(p.prompts.find((v) => v.id === first.id)!.text).toBe(first.text);
    expect(p.prompts[0]).toMatchObject({ kind: "edited", edited: true, text: "My own wording of the prompt", parentId: first.id });
    expect(p.prompts[0].originalText).toBe(first.text);
    expect(p.activePromptId).toBe(p.prompts[0].id);
  });

  it("stops at the plan limit and asks instead of silently deleting", async () => {
    const p = await proj(3);
    const v = composeVersion(p.blueprint!, p.intent, "claude", "detailed");
    const r = addVersion(p, v, 3);
    expect(r.status).toBe("full");
    expect(r.project.prompts).toHaveLength(3);
    if (r.status === "full") expect(r.version.id).toBe(v.id);
  });

  it("'make room' removes only an unpinned, unnamed, inactive version, oldest first", async () => {
    let p = await proj(4);
    const [newest, , third, oldest] = p.prompts;
    p = updateVersionMeta(p, oldest.id, { pinned: true });
    p = updateVersionMeta(p, third.id, { name: "Client ready" });
    expect(removable(p).map((v) => v.id)).toEqual([p.prompts[1].id]);
    const { project, removed } = makeRoom(p);
    expect(removed!.id).toBe(p.prompts[1].id);
    expect(project.prompts.map((v) => v.id)).toContain(oldest.id);
    expect(project.prompts.map((v) => v.id)).toContain(newest.id);
    const none = makeRoom(updateVersionMeta(project, project.prompts[1].id, { pinned: true }));
    expect(none.removed).toBeNull();
  });

  it("restoring adds a new version linked to the old one and leaves the old one intact", async () => {
    let p = await proj(2);
    const old = p.prompts[1];
    const r = restoreVersion(p, old.id, 10, p.blueprint!, p.intent);
    expect(r.status).toBe("added");
    p = r.project;
    expect(p.prompts).toHaveLength(3);
    expect(p.prompts[0]).toMatchObject({ kind: "restored", text: old.text, parentId: old.id });
    expect(p.prompts.find((v) => v.id === old.id)).toEqual(old);
  });

  it("duplicates, names, notes, pins, switches active, and refuses to delete the last version", async () => {
    let p = await proj(1);
    const only = p.prompts[0];
    expect(deleteVersion(p, only.id).prompts).toHaveLength(1);
    const dup = duplicateVersion(p, only.id, 10, p.blueprint!, p.intent);
    p = dup.project;
    expect(p.prompts).toHaveLength(2);
    p = updateVersionMeta(p, only.id, { name: "  Keep  ", notes: "for the board", pinned: true });
    const kept = p.prompts.find((v) => v.id === only.id)!;
    expect(kept).toMatchObject({ name: "Keep", notes: "for the board", pinned: true });
    expect(versionLabel(kept)).toBe("Keep");
    p = setActiveVersion(p, only.id);
    expect(p.activePromptId).toBe(only.id);
    p = deleteVersion(p, p.prompts.find((v) => v.id !== only.id)!.id);
    expect(p.prompts).toHaveLength(1);
    expect(updateVersionMeta(p, only.id, { name: "" }).prompts[0].name).toBeUndefined();
  });

  it("records the blueprint revision and settings used", async () => {
    const p = await proj(1);
    expect(p.prompts[0].blueprintRevision).toBe(p.blueprint!.revision);
    expect(p.prompts[0].settings).toMatchObject({ profile: "general", style: "standard" });
    expect(makeVersion({ bp: p.blueprint!, text: "x", target: "claude", style: "concise", kind: "generated", variation: "technical" }).settings).toMatchObject({ variation: "technical" });
  });
});

describe("two quality layers", () => {
  const prompt = composePrompt(bp0, "general", "detailed");

  it("rule-based report is deterministic, schema-valid and has the V1.1 dimensions", () => {
    const a = assessQuality(bp0, prompt, intent, "2026-01-01T00:00:00.000Z");
    const b = assessQuality(bp0, prompt, intent, "2026-01-01T00:00:00.000Z");
    expect(a).toEqual(b);
    expect(QualityReportSchema.safeParse(a).success).toBe(true);
    expect(a.dimensions.map((d) => d.key)).toEqual(expect.arrayContaining(["clarity", "ambiguity", "contradictions", "feasibility", "deliverables"]));
    expect(a.kind).toBe("instruction-quality");
    expect(QUALITY_DISCLAIMER).toMatch(/not|doesn't|does not/i);
  });

  it("recommendations point at a blueprint section and are ordered by priority", () => {
    const weak = buildBlueprint({ description: SAMPLES.vague, intent: analyzeIntent(SAMPLES.vague), qa: [] });
    const r = assessQuality(weak, composePrompt(weak, "general", "concise"), analyzeIntent(SAMPLES.vague));
    expect(r.recommendations!.length).toBeGreaterThan(0);
    expect(r.recommendations!.some((x) => x.section)).toBe(true);
    const rank = { high: 0, medium: 1, low: 2 } as const;
    const ranks = r.recommendations!.map((x) => rank[x.priority]);
    expect(ranks).toEqual([...ranks].sort((a, b) => a - b));
  });

  it("flags a contradictory blueprint more than a clean one", () => {
    const clean = assessQuality(bp0, prompt, intent).dimensions.find((d) => d.key === "contradictions")!.score;
    let bad = E.addItem(bp0, "requirements.constraints", "Keep it under 100 words");
    bad = E.addItem(bad, "requirements.constraints", "Make it at least 400 words");
    const worse = assessQuality(bad, composePrompt(bad, "general", "detailed"), intent).dimensions.find((d) => d.key === "contradictions")!.score;
    expect(worse).toBeLessThan(clean);
  });

  it("AI layer is a separate, schema-valid shape and never overwrites the rule-based score", () => {
    const ai = assessAiHeuristic({ blueprint: bp0, prompt, target: "general" });
    expect(AiQualityResultSchema.safeParse(ai).success).toBe(true);
    const rule = assessQuality(bp0, prompt, intent);
    expect(ai.overall === rule.overall && ai.dimensions.length === rule.dimensions.length).toBe(false);
    expect(Object.keys(ai)).not.toContain("rulesVersion");
    expect(rule).not.toHaveProperty("caveats");
  });

  it("AI heuristic responds to the text and is deterministic", () => {
    const a = assessAiHeuristic({ blueprint: bp0, prompt, target: "general" });
    expect(assessAiHeuristic({ blueprint: bp0, prompt, target: "general" })).toEqual(a);
    const poor = assessAiHeuristic({ blueprint: bp0, prompt: "do it", target: "general" });
    expect(poor.overall).toBeLessThan(a.overall);
  });
});
