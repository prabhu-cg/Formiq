import { describe, expect, it } from "vitest";
import { buildBlueprint } from "@/blueprint/build";
import * as E from "@/blueprint/edit";
import { BlueprintSchema } from "@/schemas";
import { analyzeIntent } from "@/intent/heuristics";
import { SAMPLES } from "../helpers/fixtures";

function make(desc: string = SAMPLES.rich, qa: Parameters<typeof buildBlueprint>[0]["qa"] = []) {
  return buildBlueprint({ description: desc, intent: analyzeIntent(desc), qa });
}

describe("blueprint building & validation", () => {
  it("produces a schema-valid blueprint for every sample", () => {
    for (const d of Object.values(SAMPLES)) expect(BlueprintSchema.safeParse(make(d)).success).toBe(true);
  });

  it("keeps explicit statements as confirmed and role/approach as inferred", () => {
    const bp = make();
    expect(bp.requirements.constraints.some((c) => /150 words/.test(c.text) && c.source === "confirmed")).toBe(true);
    expect(bp.execution.role.source).toBe("inferred");
    expect(bp.execution.approach.every((a) => a.source === "inferred")).toBe(true);
  });

  it("maps answers, turns 'I don't know' into assumptions and skipped critical answers into open questions", () => {
    const bp = make(SAMPLES.incomplete, [
      { topic: "audience", question: "Who?", status: "answered", value: "Dog owners" },
      { topic: "tone", question: "Tone?", status: "unknown", value: "", defaultAssumption: "A clear, neutral and professional tone." },
      { topic: "outcome", question: "Goal?", status: "skipped", value: "", impactLevel: "high" },
    ]);
    expect(bp.context.audience).toEqual({ text: "Dog owners", source: "confirmed" });
    expect(bp.quality.assumptions[0]).toMatchObject({ source: "assumption" });
    expect(bp.output.tone.text).toBe("");
    expect(bp.quality.openQuestions.some((q) => q.text === "Goal?")).toBe(true);
  });

  it("fills tone, platform and length from what the user already said, so they are never reported missing", () => {
    const bp = make(SAMPLES.rich);
    expect(bp.output.tone).toEqual({ text: "Friendly", source: "confirmed" });
    expect(bp.context.environment).toEqual({ text: "LinkedIn", source: "confirmed" });
    expect(bp.output.structure.source).toBe("confirmed");
    expect(bp.requirements.constraints.some((c) => /150 words/.test(c.text))).toBe(true);
    // an answer still wins over the description
    const answered = make(SAMPLES.rich, [{ topic: "tone", question: "Tone?", status: "answered", value: "Formal" }]);
    expect(answered.output.tone.text).toBe("Formal");
  });

  it("surfaces contradictions as open questions rather than silently resolving them", () => {
    expect(make(SAMPLES.contradictory).quality.openQuestions.some((q) => q.text.startsWith("Resolve:"))).toBe(true);
  });

  it("rejects invalid blueprints", () => {
    expect(E.validateBlueprint({}).ok).toBe(false);
    const bp = make();
    expect(E.validateBlueprint(bp).ok).toBe(true);
    expect(E.validateBlueprint({ ...bp, sectionOrder: ["overview", "overview", "context", "requirements", "execution", "quality"] }).ok).toBe(false);
  });
});

describe("blueprint editing", () => {
  it("adds, edits (confirming), re-sources, reorders and removes items", () => {
    let bp = make();
    bp = E.addItem(bp, "requirements.functional", "Mention the free beta");
    const added = bp.requirements.functional.at(-1)!;
    expect(added.source).toBe("confirmed");
    expect(E.addItem(bp, "requirements.functional", "  mention the FREE beta ")).toBe(bp); // duplicate ignored

    bp = E.setItemSource(bp, "requirements.functional", added.id, "assumption");
    expect(bp.requirements.functional.at(-1)!.source).toBe("assumption");
    bp = E.updateItem(bp, "requirements.functional", added.id, "Mention the free beta clearly");
    expect(bp.requirements.functional.at(-1)).toMatchObject({ text: "Mention the free beta clearly", source: "confirmed" });

    const before = bp.requirements.functional.map((i) => i.id);
    bp = E.moveItem(bp, "requirements.functional", added.id, -1);
    expect(bp.requirements.functional.map((i) => i.id)).not.toEqual(before);

    bp = E.updateItem(bp, "requirements.functional", added.id, "   "); // blank removes
    expect(bp.requirements.functional.some((i) => i.id === added.id)).toBe(false);
  });

  it("does not mutate its input", () => {
    const bp = make();
    const snapshot = JSON.stringify(bp);
    E.addItem(bp, "requirements.constraints", "New");
    E.setField(bp, "output.tone", "Warm");
    E.moveSection(bp, "output", -1);
    expect(JSON.stringify(bp)).toBe(snapshot);
  });

  it("confirms fields when edited and clears them when emptied", () => {
    let bp = E.setField(make(), "output.tone", "Warm");
    expect(bp.output.tone).toEqual({ text: "Warm", source: "confirmed" });
    bp = E.setField(bp, "output.tone", "");
    expect(bp.output.tone).toEqual({ text: "", source: "inferred" });
  });

  it("reorders sections", () => {
    const bp = E.moveSection(make(), "output", -1);
    expect(bp.sectionOrder.indexOf("output")).toBe(4);
    expect(E.moveSection(make(), "overview", -1).sectionOrder[0]).toBe("overview");
  });

  it("resolves an open question into a confirmed requirement", () => {
    let bp = make(SAMPLES.contradictory);
    const q = bp.quality.openQuestions[0];
    bp = E.resolveOpenQuestion(bp, q.id, "Formal and about 200 words");
    expect(bp.quality.openQuestions.find((x) => x.id === q.id)).toBeUndefined();
    expect(bp.requirements.functional.some((r) => r.source === "confirmed" && /200 words/.test(r.text))).toBe(true);
  });

  it("approval is cleared by any later edit, and blocked without an objective", () => {
    let bp = E.approve(make());
    expect(bp.approved).toBe(true);
    bp = E.addItem(bp, "requirements.preferences", "Short paragraphs");
    expect(bp.approved).toBe(false);
    expect(E.approvalIssues(E.setField(bp, "overview.objective", ""))).toContain("Add an objective.");
  });

  it("regenerating a section keeps confirmed content and replaces inferred content", () => {
    let current = make();
    current = E.addItem(current, "execution.approach", "My own approach step");
    current = E.setItemSource(current, "execution.approach", current.execution.approach[0].id, "inferred");
    const fresh = make();
    fresh.execution.approach = [{ id: "z", text: "Brand new approach", source: "inferred" }];
    const merged = E.mergeRegeneratedSection(current, fresh, "execution");
    const texts = merged.execution.approach.map((a) => a.text);
    expect(texts).toContain("My own approach step");
    expect(texts).toContain("Brand new approach");
    expect(merged.execution.approach.length).toBe(2);
    expect(merged.requirements).toEqual(current.requirements); // other sections untouched
  });

  it("counts items by source", () => {
    const c = E.countBySource(make());
    expect(c.confirmed).toBeGreaterThan(0);
    expect(c.inferred).toBeGreaterThan(0);
  });
});
