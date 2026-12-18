import { describe, expect, it } from "vitest";
import {
  addMoreQuestions, answerQuestion, budgetFor, canRequestMore, coverage, currentQuestion, dedupeQuestions, goBack,
  hasEnough, isComplete, pendingQuestions, progress, sequence, setDepth, toQaPairs,
} from "@/discovery/engine";
import { createQuestion, planQuestions } from "@/discovery/question-bank";
import { SAMPLES, newSession } from "../helpers/fixtures";

const NOW = "2026-01-02T00:00:00.000Z";

describe("question planning & prioritisation", () => {
  it("never plans a question for information already stated", () => {
    const { intent, session } = newSession(SAMPLES.rich);
    const topics = session.pool.map((q) => q.topic);
    for (const known of ["audience", "tone", "length", "platform"]) expect(topics).not.toContain(known);
    expect(intent.knownTopics.length).toBeGreaterThan(3);
  });

  it("asks highest-impact questions first", () => {
    const { intent, session } = newSession(SAMPLES.incomplete);
    const pending = pendingQuestions(session, intent);
    for (let i = 1; i < pending.length; i++) expect(pending[i].impact).toBeLessThanOrEqual(pending[i - 1].impact);
    expect(pending[0].topic).toBe("audience");
  });

  it("uses one question per topic with stable ids", () => {
    const { session } = newSession(SAMPLES.vague);
    const topics = session.pool.map((q) => q.topic);
    expect(new Set(topics).size).toBe(topics.length);
    expect(session.pool.every((q) => q.id === `q_${q.topic}`)).toBe(true);
  });

  it("dedupes by id, topic and wording", () => {
    const q = createQuestion("audience", "writing", "high");
    const other = { ...createQuestion("tone", "writing", "high"), text: q.text };
    expect(dedupeQuestions([q], [q, { ...q, id: "x" }, other])).toHaveLength(1);
  });
});

describe("depth", () => {
  it("quick asks only critical questions, capped", () => {
    const { intent, session } = newSession(SAMPLES.vague, "quick");
    const pending = pendingQuestions(session, intent);
    expect(pending.length).toBeLessThanOrEqual(3);
    expect(pending.every((q) => q.impactLevel === "critical")).toBe(true);
  });

  it("balanced skips low-impact questions; thorough includes them", () => {
    const { intent, session } = newSession(SAMPLES.incomplete, "balanced");
    expect(pendingQuestions(session, intent).some((q) => q.impactLevel === "low")).toBe(false);
    const thorough = setDepth(session, "thorough", NOW);
    expect(pendingQuestions(thorough, intent).some((q) => q.impactLevel === "low")).toBe(true);
    expect(budgetFor(thorough)).toBeGreaterThan(budgetFor(session));
  });
});

describe("answering and navigation", () => {
  it("advances, never repeats an answered question, and completes", () => {
    const { intent, session: s0 } = newSession(SAMPLES.incomplete);
    let s = s0;
    const seen = new Set<string>();
    for (let guard = 0; guard < 30 && !isComplete(s, intent); guard++) {
      const q = currentQuestion(s, intent)!;
      expect(seen.has(q.id)).toBe(false);
      seen.add(q.id);
      s = answerQuestion(s, q.id, { status: "answered", value: "x" }, NOW);
    }
    expect(isComplete(s, intent)).toBe(true);
    expect(seen.size).toBeLessThanOrEqual(7);
    expect(progress(s, intent).percent).toBe(100);
  });

  it("supports skip, I don't know, and blank answers", () => {
    const { intent, session } = newSession(SAMPLES.incomplete);
    const [a, b, c] = pendingQuestions(session, intent);
    let s = answerQuestion(session, a.id, { status: "skipped" }, NOW);
    s = answerQuestion(s, b.id, { status: "unknown" }, NOW);
    s = answerQuestion(s, c.id, { status: "answered", value: "   " }, NOW);
    expect(s.answers[a.id].status).toBe("skipped");
    expect(s.answers[b.id].status).toBe("unknown");
    expect(s.answers[c.id].status).toBe("skipped");
  });

  it("goes back and edits a previous answer without disturbing order", () => {
    const { intent, session } = newSession(SAMPLES.incomplete);
    const [q1, q2] = pendingQuestions(session, intent);
    let s = answerQuestion(session, q1.id, { status: "answered", value: "first" }, NOW);
    s = answerQuestion(s, q2.id, { status: "answered", value: "second" }, NOW);
    s = goBack(goBack(s, NOW), NOW);
    expect(currentQuestion(s, intent)!.id).toBe(q1.id);
    s = answerQuestion(s, q1.id, { status: "answered", value: "revised" }, NOW);
    expect(s.answers[q1.id].value).toBe("revised");
    expect(s.asked).toEqual([q1.id, q2.id]);
    expect(currentQuestion(s, intent)!.id).toBe(q2.id);
  });

  it("rejects unknown question ids", () => {
    const { session } = newSession(SAMPLES.incomplete);
    expect(() => answerQuestion(session, "nope", { status: "skipped" }, NOW)).toThrow();
  });
});

describe("stopping and requesting more", () => {
  it("recognises when the essentials are covered", () => {
    const { intent, session } = newSession(SAMPLES.incomplete);
    expect(hasEnough(session, intent)).toBe(false);
    let s = session;
    for (const m of intent.missingInformation.filter((m) => m.impact === "critical" || m.impact === "high")) {
      s = answerQuestion(s, `q_${m.topic}`, { status: "answered", value: "ok" }, NOW);
    }
    expect(hasEnough(s, intent)).toBe(true);
    expect(coverage(s, intent).ratio).toBe(1);
  });

  it("raises the budget when more questions are added, ignoring repeats", () => {
    const { intent, session } = newSession(SAMPLES.incomplete, "quick");
    const before = budgetFor(session);
    const fresh = planQuestions({ intent, alreadyAsked: [], count: 12 });
    const { session: s2, added } = addMoreQuestions(session, fresh, NOW);
    expect(added).toBe(0);
    expect(budgetFor(s2)).toBeGreaterThan(before);
    expect(canRequestMore(s2)).toBe(true);
  });

  it("converts answers to Q&A pairs for the blueprint", () => {
    const { intent, session } = newSession(SAMPLES.incomplete);
    const q = pendingQuestions(session, intent)[0];
    const s = answerQuestion(session, q.id, { status: "unknown" }, NOW);
    const [pair] = toQaPairs(s);
    expect(pair.topic).toBe(q.topic);
    expect(pair.status).toBe("unknown");
    expect(pair.defaultAssumption).toBe(q.defaultAssumption);
    expect(sequence(s, intent).length).toBeGreaterThan(0);
  });
});
