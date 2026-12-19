import { describe, expect, it } from "vitest";
import { buildBlueprint } from "@/blueprint/build";
import { confirmAll, confirmEntries, removeEntries, reviewQueue, toOpenQuestions } from "@/blueprint/assumptions";
import { completenessReport } from "@/blueprint/completeness";
import { applyResolution, detectConflicts } from "@/blueprint/conflicts";
import { applyContext } from "@/blueprint/context";
import { diffBlueprints } from "@/blueprint/diff";
import * as E from "@/blueprint/edit";
import { blankBlueprint, mergeSeed } from "@/blueprint/seed";
import { applyTemplate, blueprintToTemplate, curatedTemplates } from "@/blueprint/templates";
import { analyzeIntent } from "@/intent/heuristics";
import { BlueprintSchema, CATEGORIES, type ContextProfile } from "@/schemas";
import { SAMPLES } from "../helpers/fixtures";

const make = (d: string = SAMPLES.complex) => buildBlueprint({ description: d, intent: analyzeIntent(d), qa: [] });
const first = (bp: ReturnType<typeof make>, path: E.ListPath = "requirements.functional") => E.listOf(bp, path)[0];

describe("priorities, groups and dependencies", () => {
  it("sets and clears priority and group without touching anything else", () => {
    const bp = make();
    const it = first(bp);
    const a = E.setGroup(E.setPriority(bp, "requirements.functional", it.id, "must"), "requirements.functional", it.id, "  Core  ");
    const got = E.listOf(a, "requirements.functional")[0];
    expect(got).toMatchObject({ priority: "must", group: "Core", text: it.text });
    const cleared = E.setPriority(a, "requirements.functional", it.id, null);
    expect(E.listOf(cleared, "requirements.functional")[0].priority).toBeUndefined();
    expect(BlueprintSchema.safeParse(a).success).toBe(true);
  });

  it("refuses dependency loops and unknown ids, and cleans links when an item is removed", () => {
    let bp = E.addItem(E.addItem(make(), "requirements.functional", "Second requirement"), "requirements.functional", "Third requirement");
    const [a, b, c] = E.listOf(bp, "requirements.functional");
    expect(c).toBeTruthy();
    bp = E.setDependencies(bp, "requirements.functional", b.id, [a.id]).bp;
    const loop = E.setDependencies(bp, "requirements.functional", a.id, [b.id]);
    expect(loop.rejected).toEqual([b.id]);
    expect(E.listOf(loop.bp, "requirements.functional").find((x) => x.id === a.id)!.dependsOn ?? []).toEqual([]);
    expect(E.setDependencies(bp, "requirements.functional", b.id, ["nope"]).rejected).toEqual(["nope"]);
    expect(E.wouldCreateCycle(bp, a.id, b.id)).toBe(true);
    const removed = E.removeItem(bp, "requirements.functional", a.id);
    expect(E.listOf(removed, "requirements.functional").find((x) => x.id === b.id)!.dependsOn ?? []).toEqual([]);
  });

  it("orders items so prerequisites come first", () => {
    let bp = make();
    const [a, b] = E.listOf(bp, "requirements.functional");
    bp = E.setDependencies(bp, "requirements.functional", a.id, [b.id]).bp;
    const ordered = E.orderByDependencies(E.listOf(bp, "requirements.functional")).map((x) => x.id);
    expect(ordered.indexOf(b.id)).toBeLessThan(ordered.indexOf(a.id));
  });
});

describe("domain extensions", () => {
  it("adds, edits and removes a block, keeping provenance", () => {
    let bp = E.addExtension(make(), "Accessibility", ["Meet WCAG 2.2 AA"], "inferred");
    const ext = bp.extensions.at(-1)!;
    expect(ext.items[0].source).toBe("inferred");
    bp = E.addExtensionItem(bp, ext.id, "Keyboard operable", "confirmed");
    expect(bp.extensions.at(-1)!.items).toHaveLength(2);
    bp = E.removeExtension(bp, ext.id);
    expect(bp.extensions.find((e) => e.id === ext.id)).toBeUndefined();
  });

  it("builds a healthcare block marked inferred, never confirmed", () => {
    const bp = make("Write patient discharge instructions for a hospital clinic about medication");
    expect(bp.industry).toBe("healthcare");
    expect(bp.extensions.length).toBeGreaterThan(0);
    expect(bp.extensions.every((e) => e.items.every((i) => i.source === "inferred"))).toBe(true);
  });
});

describe("conflicts", () => {
  it("detects a duplicated/contradictory pair and resolves it by keeping one", () => {
    let bp = make(SAMPLES.rich);
    bp = E.addItem(bp, "requirements.constraints", "Keep it under 100 words");
    bp = E.addItem(bp, "requirements.constraints", "Make it at least 400 words");
    const found = detectConflicts(bp);
    expect(found.length).toBeGreaterThan(0);
    const c = found.find((x) => x.kind === "numeric") ?? found[0];
    const keep = c.options.find((o) => o.action.type === "keep");
    expect(keep).toBeTruthy();
    const resolved = applyResolution(bp, c, keep!.id);
    expect(detectConflicts(resolved).find((x) => x.id === c.id)).toBeUndefined();
  });

  it("remembers a dismissed conflict instead of nagging again", () => {
    let bp = make(SAMPLES.rich);
    bp = E.addItem(bp, "requirements.constraints", "Keep it under 100 words");
    bp = E.addItem(bp, "requirements.constraints", "Make it at least 400 words");
    const c = detectConflicts(bp)[0];
    const dismiss = c.options.find((o) => o.action.type === "dismiss")!;
    const after = applyResolution(bp, c, dismiss.id);
    expect(detectConflicts(after).find((x) => x.id === c.id)).toBeUndefined();
    expect(detectConflicts(after, { includeDismissed: true }).find((x) => x.id === c.id)).toBeTruthy();
  });

  it("finds nothing in a clean blueprint", () => {
    expect(detectConflicts(make(SAMPLES.rich)).filter((c) => c.severity === "critical")).toEqual([]);
  });
});

describe("completeness, assumptions and diff", () => {
  it("scores a blank blueprint low and a built one higher, with blockers explained", () => {
    const blank = completenessReport(blankBlueprint("x", "writing"));
    const built = completenessReport(make(SAMPLES.rich));
    expect(built.overall).toBeGreaterThan(blank.overall);
    expect(blank.sections.some((s) => s.missing.length > 0)).toBe(true);
    expect(blank.overall).toBeGreaterThanOrEqual(0);
    expect(built.overall).toBeLessThanOrEqual(100);
  });

  it("lists only unconfirmed lines and lets the user confirm, remove or turn them into questions", () => {
    const bp = make();
    const q = reviewQueue(bp);
    expect(q.length).toBeGreaterThan(0);
    expect(q.every((e) => e.source !== ("confirmed" as never))).toBe(true);
    const one = [q[0]];
    expect(reviewQueue(confirmEntries(bp, one.map((e) => e.ref))).length).toBe(q.length - 1);
    expect(reviewQueue(confirmAll(bp))).toEqual([]);
    expect(reviewQueue(removeEntries(bp, one.map((e) => e.ref))).length).toBeLessThan(q.length);
    const asked = toOpenQuestions(bp, one);
    expect(asked.quality.openQuestions.length).toBeGreaterThan(bp.quality.openQuestions.length);
  });

  it("diffs two blueprints by area and reports no change for identical ones", () => {
    const bp = make(SAMPLES.rich);
    expect(diffBlueprints(bp, bp).identical).toBe(true);
    const edited = E.addItem(E.updateItem(bp, "requirements.constraints", first(bp, "requirements.constraints").id, "Under 90 words"), "requirements.functional", "Add a call to action");
    const d = diffBlueprints(bp, edited);
    expect(d.identical).toBe(false);
    expect(d.counts.added).toBeGreaterThan(0);
    expect(d.counts.changed + d.counts.removed).toBeGreaterThan(0);
  });
});

describe("templates, seeds and contexts", () => {
  it("ships at least two curated templates for each of the nine named areas, with a premium one among them", () => {
    const t = curatedTemplates();
    expect(t.length).toBeGreaterThanOrEqual(18);
    expect(t.some((x) => x.premium)).toBe(true);
    expect(t.some((x) => !x.premium)).toBe(true);
    for (const x of t) expect(BlueprintSchema.safeParse(x.blueprint).success).toBe(true);
    expect(new Set(t.map((x) => x.id)).size).toBe(t.length);
    expect(t.every((x) => CATEGORIES.includes(x.category))).toBe(true);
  });

  it("applying a template only fills gaps and marks everything it adds inferred", () => {
    const bp = make(SAMPLES.rich);
    const tpl = curatedTemplates()[0];
    const merged = applyTemplate(bp, tpl);
    const before = new Set(E.LIST_PATHS.flatMap((p) => E.listOf(bp, p).map((i) => i.text)));
    for (const p of E.LIST_PATHS) for (const i of E.listOf(merged, p)) if (!before.has(i.text)) expect(i.source).toBe("inferred");
    for (const p of E.LIST_PATHS) for (const i of E.listOf(bp, p)) expect(E.listOf(merged, p).some((x) => x.text === i.text && x.source === i.source)).toBe(true);
    expect(merged.overview.name).toBe(bp.overview.name);
    expect(mergeSeed(merged, tpl.blueprint!)).toBeTruthy();
  });

  it("saving a blueprint as a template drops approval and project-specific state", () => {
    const bp = E.approve(make(SAMPLES.rich), 3);
    const t = blueprintToTemplate(bp, { title: "Mine", idea: "An idea about dogs" });
    expect(t.blueprint!.approved).toBe(false);
    expect(t.blueprint!.revision).toBe(1);
  });

  it("applying a saved context fills only empty fields", () => {
    const bp = E.setField(blankBlueprint("x", "writing"), "context.audience", "Existing audience");
    const ctx: ContextProfile = { id: "c1", name: "Ctx", audience: "Someone else", environment: "A web app", tone: "Warm", language: "English", constraints: ["No jargon"], notes: "", createdAt: "2026-01-01T00:00:00.000Z" };
    const out = applyContext(bp, ctx);
    expect(out.context.audience.text).toBe("Existing audience");
    expect(out.context.environment.text).toBe("A web app");
    expect(out.output.tone.text).toBe("Warm");
    expect(out.context.environment.source).toBe("confirmed"); // the user wrote the profile
    expect(out.requirements.constraints.some((c) => c.text === "No jargon")).toBe(true);
  });
});

describe("approval and revisions", () => {
  it("records the revision on approval and unapproves on edit", () => {
    const bp = E.approve(make(SAMPLES.rich), 2);
    expect(bp).toMatchObject({ approved: true, revision: 2 });
    const edited = E.addItem(bp, "requirements.functional", "A new requirement");
    expect(edited.approved).toBe(false);
  });
});
