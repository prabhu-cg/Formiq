import { describe, expect, it } from "vitest";
import { buildBlueprint } from "@/blueprint/build";
import * as E from "@/blueprint/edit";
import { analyzeIntent } from "@/intent/heuristics";
import { composePrompt } from "@/prompt-generator";
import { assessQuality, DIMENSION_META, QUALITY_DISCLAIMER } from "@/quality/score";
import { QualityReportSchema } from "@/schemas";
import { SAMPLES } from "../helpers/fixtures";

function score(desc: string, mutate: (bp: ReturnType<typeof buildBlueprint>) => ReturnType<typeof buildBlueprint> = (b) => b) {
  const intent = analyzeIntent(desc);
  const bp = mutate(buildBlueprint({ description: desc, intent, qa: [] }));
  return assessQuality(bp, composePrompt(bp, "general"), intent, "2026-01-01T00:00:00.000Z");
}

describe("quality scoring", () => {
  it("returns a schema-valid report labelled as an instruction-quality assessment", () => {
    const r = score(SAMPLES.rich);
    expect(QualityReportSchema.safeParse(r).success).toBe(true);
    expect(r.kind).toBe("instruction-quality");
    expect(QUALITY_DISCLAIMER).toMatch(/does not predict/);
  });

  it("is deterministic", () => {
    expect(score(SAMPLES.rich)).toEqual(score(SAMPLES.rich));
  });

  it("weights sum to 100 and overall equals the weighted dimension average", () => {
    expect(Object.values(DIMENSION_META).reduce((s, d) => s + d.weight, 0)).toBe(100);
    const r = score(SAMPLES.rich);
    const expected = Math.round(r.dimensions.reduce((s, d) => s + (d.score * d.weight) / 100, 0));
    expect(r.overall).toBe(expected);
  });

  it("every check is explained with points", () => {
    for (const d of score(SAMPLES.incomplete).dimensions) {
      expect(d.checks.length).toBeGreaterThan(0);
      for (const c of d.checks) expect(c.points).toBeLessThanOrEqual(c.maxPoints);
    }
  });

  it("scores vague input lower than detailed input", () => {
    expect(score(SAMPLES.vague).overall).toBeLessThan(score(SAMPLES.rich).overall);
  });

  it("improves when the user adds information", () => {
    const base = score(SAMPLES.incomplete);
    const better = score(SAMPLES.incomplete, (bp) => {
      let b = E.setField(bp, "context.audience", "Dog owners");
      b = E.setField(b, "output.tone", "Friendly");
      b = E.setField(b, "execution.outputFormat", "Blog post, 600 words");
      b = E.addItem(b, "requirements.constraints", "Under 600 words");
      b = E.addItem(b, "requirements.functional", "Include three care tips");
      return b;
    });
    expect(better.overall).toBeGreaterThan(base.overall);
    expect(better.missingInformation.length).toBeLessThan(base.missingInformation.length);
  });

  it("warns about contradictions with an explanation", () => {
    const r = score(SAMPLES.contradictory);
    const w = r.warnings.find((x) => x.dimension === "contradictions");
    expect(w).toBeDefined();
    expect(w!.explanation).toMatch(/short|formal/i);
    expect(r.dimensions.find((d) => d.key === "contradictions")!.score).toBeLessThan(60);
  });

  it("does not report details the user already stated as missing", () => {
    const r = score(SAMPLES.rich);
    for (const stated of ["Tone", "Length or structure", "Audience", "Platform or environment"]) expect(r.missingInformation).not.toContain(stated);
  });

  it("lists missing info and suggestions for incomplete input", () => {
    const r = score(SAMPLES.incomplete);
    expect(r.missingInformation).toContain("Audience");
    expect(r.suggestions.length).toBeGreaterThan(0);
    expect(r.warnings.every((w) => w.explanation.length > 10)).toBe(true);
  });

  it("flags open questions under ambiguity", () => {
    const r = score(SAMPLES.contradictory);
    expect(r.dimensions.find((d) => d.key === "ambiguity")!.score).toBeLessThan(100);
  });
});
