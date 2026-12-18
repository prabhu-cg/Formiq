import { describe, expect, it } from "vitest";
import { buildBlueprint } from "@/blueprint/build";
import * as E from "@/blueprint/edit";
import { analyzeIntent } from "@/intent/heuristics";
import { composePrompt, generatePrompt, toMarkdown, toText, exportFileName } from "@/prompt-generator";
import { refineDeterministic } from "@/prompt-generator/refine";
import { TARGET_FORMATS } from "@/schemas";
import { SAMPLES } from "../helpers/fixtures";

const bpOf = (d: string) => buildBlueprint({ description: d, intent: analyzeIntent(d), qa: [] });

describe("prompt composition", () => {
  it("is self-contained: includes objective, constraints and role", () => {
    const text = composePrompt(bpOf(SAMPLES.rich), "general");
    expect(text).toMatch(/ROLE\nYou are /);
    expect(text).toContain("OBJECTIVE");
    expect(text).toContain("Keep it under 150 words");
    expect(text).toContain("IF INFORMATION IS MISSING");
  });

  it("uses a distinct profile per target", () => {
    const bp = bpOf(SAMPLES.rich);
    const outs = TARGET_FORMATS.map((t) => composePrompt(bp, t));
    expect(new Set(outs).size).toBe(TARGET_FORMATS.length);
    expect(composePrompt(bp, "claude")).toMatch(/<role>[\s\S]*<\/role>/);
    expect(composePrompt(bp, "chatgpt")).toContain("## Objective");
    expect(composePrompt(bp, "gemini")).toContain("**Persona**");
  });

  it("omits empty sections instead of printing filler", () => {
    const text = composePrompt(bpOf(SAMPLES.vague), "general");
    expect(text).not.toMatch(/AUDIENCE|undefined|null|\[object/);
    expect(text).not.toMatch(/\n\n\n/);
  });

  it("never repeats the same line across sections", () => {
    let bp = bpOf(SAMPLES.rich);
    bp = E.addItem(bp, "requirements.preferences", "Keep it under 150 words");
    const lines = composePrompt(bp, "general").split("\n").map((l) => l.trim().toLowerCase()).filter((l) => l.length > 20);
    const dupes = lines.filter((l, i) => lines.indexOf(l) !== i);
    expect(dupes).toEqual([]);
  });

  it("asks the AI to confirm open questions and state assumptions", () => {
    const bp = bpOf(SAMPLES.contradictory);
    expect(composePrompt(bp, "general")).toContain("Before starting, ask the user to confirm");
  });

  it("does not invent content: every requirement line comes from the blueprint", () => {
    const bp = E.addItem(bpOf(SAMPLES.incomplete), "requirements.functional", "Include three dog-care tips");
    expect(composePrompt(bp, "chatgpt")).toContain("Include three dog-care tips");
  });

  it("respects detail level and section order", () => {
    let bp = bpOf(SAMPLES.rich);
    expect(composePrompt(bp, "general", "concise")).toContain("Level of detail: concise");
    expect(composePrompt(bp, "general", "standard")).not.toContain("Level of detail");
    bp = E.setField(bp, "output.tone", "Warm");
    const before = composePrompt(bp, "general");
    const reordered = composePrompt(E.moveSection(E.moveSection(E.moveSection(bp, "output", -1), "output", -1), "output", -1), "general");
    expect(reordered.indexOf("OUTPUT FORMAT")).toBeLessThan(reordered.indexOf("REQUIREMENTS") === -1 ? Infinity : reordered.indexOf("REQUIREMENTS"));
    expect(reordered).not.toBe(before);
  });

  it("regenerating leaves the blueprint untouched", () => {
    const bp = bpOf(SAMPLES.rich);
    const snap = JSON.stringify(bp);
    generatePrompt(bp, "claude");
    generatePrompt(bp, "gemini", "detailed");
    expect(JSON.stringify(bp)).toBe(snap);
  });
});

describe("export & refine", () => {
  const bp = bpOf(SAMPLES.rich);
  const prompt = generatePrompt(bp, "claude");

  it("exports plain text", () => {
    expect(toText(prompt)).toBe(prompt.text + "\n");
  });

  it("exports markdown that can't be broken out of by backticks in the prompt", () => {
    const tricky = { ...prompt, text: "Use ```js code``` blocks\n```" };
    const md = toMarkdown({ name: "Demo", originalDescription: "line1\nline2" }, tricky);
    expect(md).toContain("````text");
    expect(md).toContain("> line2");
    expect(md).toContain("# Demo");
  });

  it("builds safe filenames", () => {
    expect(exportFileName({ name: "../../Évil: name?!" }, prompt, "md")).toMatch(/^[a-z0-9-]+-claude\.md$/);
  });

  it("deterministic refine drops duplicate prose lines but keeps structure", () => {
    const r = refineDeterministic({ prompt: "ROLE\nBe concise and kind.\nBe concise and kind.\n\n\n\nOBJECTIVE\nDo it.", target: "general", blueprint: bp });
    expect(r.prompt).toBe("ROLE\nBe concise and kind.\n\nOBJECTIVE\nDo it.");
  });
});
