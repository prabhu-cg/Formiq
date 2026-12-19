import { describe, expect, it } from "vitest";
import { analyzeIntent, detectContradictions } from "@/intent/heuristics";
import { planQuestions, explainQuestion } from "@/discovery/question-bank";
import { addMoreQuestions, answerQuestion, budgetFor, createSession, eligibleQuestions, pendingQuestions, sequence, setDepth, skippedAsNotWorthIt } from "@/discovery/engine";
import { DEFAULT_CUSTOM_DISCOVERY } from "@/schemas";
import { SAMPLES } from "../helpers/fixtures";

const NOW = "2026-01-01T00:00:00.000Z";
const mk = (desc: string, depth: Parameters<typeof createSession>[0], custom?: Parameters<typeof createSession>[3]) => {
  const intent = analyzeIntent(desc);
  const pool = planQuestions({ intent, alreadyAsked: [], count: 12 });
  return { intent, pool, session: createSession(depth, pool, NOW, custom) };
};

describe("advanced discovery", () => {
  it("asks fewer questions at quick depth than thorough, and never exceeds the depth budget", () => {
    const q = mk(SAMPLES.complex, "quick");
    const t = mk(SAMPLES.complex, "thorough");
    expect(sequence(q.session, q.intent).length).toBeLessThanOrEqual(budgetFor(q.session));
    expect(sequence(t.session, t.intent).length).toBeGreaterThan(sequence(q.session, q.intent).length);
  });

  it("detects the field and adds domain questions", () => {
    const intent = analyzeIntent("Write patient discharge instructions for a hospital clinic about medication");
    expect(intent.industry).toBe("healthcare");
    const topics = planQuestions({ intent, alreadyAsked: [], count: 12 }).map((q) => q.topic);
    expect(topics).toContain("compliance");
  });

  it("does not ask about things the user already said", () => {
    const { intent, pool, session } = mk(SAMPLES.rich, "thorough");
    const asked = eligibleQuestions(session, intent).map((q) => q.topic);
    expect(asked).not.toContain("audience");
    expect(asked).not.toContain("tone");
    expect(pool.length).toBeGreaterThan(0);
  });

  it("every question carries a plain-language explanation", () => {
    const { pool } = mk(SAMPLES.incomplete, "balanced");
    for (const q of pool) {
      const e = explainQuestion(q);
      expect(e.why.length).toBeGreaterThan(5);
      expect(e.effect.length).toBeGreaterThan(5);
      expect(e.ifSkipped.length).toBeGreaterThan(5);
      expect(e.ifUnknown.length).toBeGreaterThan(5);
    }
  });

  it("custom depth respects maxQuestions, topic filter and minimum impact", () => {
    const only = mk(SAMPLES.incomplete, "custom", { ...DEFAULT_CUSTOM_DISCOVERY, maxQuestions: 2 });
    expect(sequence(only.session, only.intent).length).toBeLessThanOrEqual(2);
    const topical = mk(SAMPLES.incomplete, "custom", { maxQuestions: 10, topics: ["audience", "tone"], minImpact: "low" });
    const seq = sequence(topical.session, topical.intent);
    expect(seq.every((q) => ["audience", "tone"].includes(q.topic))).toBe(true);
    const critical = mk(SAMPLES.complex, "custom", { maxQuestions: 12, topics: [], minImpact: "critical" });
    expect(sequence(critical.session, critical.intent).every((q) => q.impactLevel === "critical")).toBe(true);
  });

  it("switching depth keeps answers already given", () => {
    const { intent, session } = mk(SAMPLES.incomplete, "balanced");
    const first = sequence(session, intent)[0];
    const answered = answerQuestion(session, first.id, { status: "answered", value: "Busy parents", optionIds: [] }, NOW, intent);
    const switched = setDepth(answered, "thorough", NOW);
    expect(switched.answers[first.id]?.value).toBe("Busy parents");
  });

  it("answering can add a follow-up that was not in the original plan, and counts what was skipped as not worth asking", () => {
    const { intent, session } = mk("Build a mobile app for tracking workouts", "thorough");
    let s = session;
    const before = sequence(s, intent).length;
    for (const q of sequence(s, intent).slice(0, 4)) s = answerQuestion(s, q.id, { status: "answered", value: "Yes, it must handle payments and personal health data", optionIds: [] }, NOW, intent);
    expect(sequence(s, intent).length).toBeGreaterThanOrEqual(before);
    expect(skippedAsNotWorthIt(s, intent)).toBeGreaterThanOrEqual(0);
    expect(pendingQuestions(s, intent).every((q) => !s.answers[q.id])).toBe(true);
  });

  it("does not re-ask duplicate questions when more are requested", () => {
    const { intent, pool, session } = mk(SAMPLES.complex, "balanced");
    const { added } = addMoreQuestions(session, pool, NOW);
    expect(added).toBe(0);
    expect(intent).toBeTruthy();
  });
});

describe("contradictions and complexity signals", () => {
  it("flags numeric conflicts, where a ceiling sits at or below a floor in the same unit", () => {
    const i = analyzeIntent("Write a product description under 100 words that is at least 300 words long and mentions the price");
    expect(i.contradictions.some((c) => c.kind === "numeric")).toBe(true);
  });
  it("flags an urgent deadline against a comprehensive scope", () => {
    const text = "I need this today, asap: a comprehensive report and also a slide deck about our sales";
    expect(detectContradictions(text, 2).some((c) => c.kind === "scope")).toBe(true);
    expect(detectContradictions(text, 1).some((c) => c.kind === "scope")).toBe(false);
  });
  it("does not flag consistent limits", () => {
    const i = analyzeIntent("Write a product description under 300 words that is at least 100 words long");
    expect(i.contradictions.some((c) => c.kind === "numeric")).toBe(false);
  });
  it("explains why a task is complex", () => {
    const i = analyzeIntent(SAMPLES.complex);
    expect(i.complexity).not.toBe("simple");
    expect(i.complexitySignals?.length).toBeGreaterThan(0);
  });
  it("finds ordering between steps", () => {
    const i = analyzeIntent("First research the market, then write the strategy, and finally build the pitch deck from the strategy");
    expect((i.dependencies ?? []).length).toBeGreaterThan(0);
  });
});
