import type {
  Answer,
  AnswerStatus,
  Depth,
  DiscoverySession,
  IntentAnalysis,
  Question,
  QaPair,
} from "@/schemas";
import { LIMITS } from "@/schemas";
import { normalizeForCompare } from "@/utils/text";

/**
 * Pure, immutable discovery logic. The UI only calls these functions, so every rule
 * (no repeats, depth limits, prioritisation, stopping) is unit-testable without a browser.
 */

export const DEPTH_BUDGET: Record<Depth, number> = { quick: 3, balanced: 7, thorough: 12 };
export const MORE_QUESTIONS_STEP = 4;
export const MAX_MORE_REQUESTS = 5;
const DEPTH_RANK: Record<Depth, number> = { quick: 0, balanced: 1, thorough: 2 };

export function createSession(depth: Depth, pool: Question[], now: string): DiscoverySession {
  return { depth, pool: dedupeQuestions([], pool), asked: [], answers: {}, cursor: 0, moreRequests: 0, finished: false, startedAt: now, updatedAt: now };
}

/** Merge new questions into a pool, dropping any whose id, topic or wording is already present. */
export function dedupeQuestions(existing: Question[], incoming: Question[]): Question[] {
  const ids = new Set(existing.map((q) => q.id));
  const topics = new Set(existing.map((q) => q.topic));
  const texts = new Set(existing.map((q) => normalizeForCompare(q.text)));
  const out = [...existing];
  for (const q of incoming) {
    const t = normalizeForCompare(q.text);
    if (ids.has(q.id) || topics.has(q.topic) || texts.has(t)) continue;
    ids.add(q.id);
    topics.add(q.topic);
    texts.add(t);
    out.push(q);
  }
  return out;
}

export function setDepth(s: DiscoverySession, depth: Depth, now: string): DiscoverySession {
  return { ...s, depth, finished: false, updatedAt: now };
}

function isResolved(s: DiscoverySession, id: string): boolean {
  return Boolean(s.answers[id]);
}

/** Questions that may still be asked: not answered, topic not already answered or explicitly known, allowed at this depth. */
export function eligibleQuestions(s: DiscoverySession, intent: IntentAnalysis): Question[] {
  const explicit = new Set(intent.knownTopics.filter((k) => k.provenance === "explicit").map((k) => k.topic));
  const doneTopics = new Set(s.pool.filter((q) => isResolved(s, q.id)).map((q) => q.topic));
  const doneTexts = new Set(s.pool.filter((q) => isResolved(s, q.id)).map((q) => normalizeForCompare(q.text)));
  return s.pool.filter(
    (q) =>
      !isResolved(s, q.id) &&
      !explicit.has(q.topic) &&
      !doneTopics.has(q.topic) &&
      !doneTexts.has(normalizeForCompare(q.text)) &&
      DEPTH_RANK[q.minDepth] <= DEPTH_RANK[s.depth],
  );
}

export function budgetFor(s: DiscoverySession): number {
  return DEPTH_BUDGET[s.depth] + s.moreRequests * MORE_QUESTIONS_STEP;
}

/** Remaining questions in priority order (highest impact first, pool order breaks ties), limited by the depth budget. */
export function pendingQuestions(s: DiscoverySession, intent: IntentAnalysis): Question[] {
  const order = new Map(s.pool.map((q, i) => [q.id, i]));
  const sorted = eligibleQuestions(s, intent).sort((a, b) => b.impact - a.impact || order.get(a.id)! - order.get(b.id)!);
  const used = s.asked.length;
  return sorted.slice(0, Math.max(0, budgetFor(s) - used));
}

/** Everything the user can step through: answered questions (in order) followed by pending ones. */
export function sequence(s: DiscoverySession, intent: IntentAnalysis): Question[] {
  const byId = new Map(s.pool.map((q) => [q.id, q]));
  const history = s.asked.map((id) => byId.get(id)).filter((q): q is Question => Boolean(q));
  return [...history, ...pendingQuestions(s, intent)];
}

export function currentQuestion(s: DiscoverySession, intent: IntentAnalysis): Question | null {
  return sequence(s, intent)[s.cursor] ?? null;
}

export function isComplete(s: DiscoverySession, intent: IntentAnalysis): boolean {
  return s.finished || s.cursor >= sequence(s, intent).length;
}

export interface AnswerInput {
  status: AnswerStatus;
  value?: string;
  optionIds?: string[];
}

/** Record or revise an answer. A blank "answered" response is stored as skipped. */
export function answerQuestion(s: DiscoverySession, questionId: string, input: AnswerInput, now: string): DiscoverySession {
  if (!s.pool.some((q) => q.id === questionId)) throw new Error(`Unknown question: ${questionId}`);
  const value = (input.value ?? "").trim().slice(0, LIMITS.answerMax);
  const optionIds = (input.optionIds ?? []).slice(0, 8);
  let status = input.status;
  if (status === "answered" && !value && optionIds.length === 0) status = "skipped";
  const answer: Answer = { questionId, status, value: status === "answered" ? value : "", optionIds: status === "answered" ? optionIds : [], answeredAt: now };
  const asked = s.asked.includes(questionId) ? s.asked : [...s.asked, questionId];
  const idx = asked.indexOf(questionId);
  return { ...s, asked, answers: { ...s.answers, [questionId]: answer }, cursor: idx + 1, finished: false, updatedAt: now };
}

export function goBack(s: DiscoverySession, now: string): DiscoverySession {
  return { ...s, cursor: Math.max(0, s.cursor - 1), finished: false, updatedAt: now };
}

export function goTo(s: DiscoverySession, index: number, intent: IntentAnalysis, now: string): DiscoverySession {
  const max = sequence(s, intent).length;
  return { ...s, cursor: Math.min(Math.max(0, index), max), finished: false, updatedAt: now };
}

/** Stop asking and move on to the blueprint. */
export function finish(s: DiscoverySession, now: string): DiscoverySession {
  return { ...s, finished: true, updatedAt: now };
}

export function canRequestMore(s: DiscoverySession): boolean {
  return s.moreRequests < MAX_MORE_REQUESTS;
}

export function alreadyAsked(s: DiscoverySession): { topic: Question["topic"]; text: string }[] {
  return s.pool.map((q) => ({ topic: q.topic, text: q.text }));
}

/** Add questions returned by the "ask me more" request. Raises the budget and reopens the session. */
export function addMoreQuestions(s: DiscoverySession, incoming: Question[], now: string): { session: DiscoverySession; added: number } {
  const pool = dedupeQuestions(s.pool, incoming);
  const added = pool.length - s.pool.length;
  return { session: { ...s, pool, moreRequests: s.moreRequests + 1, finished: false, updatedAt: now }, added };
}

const SATISFYING: AnswerStatus[] = ["answered", "unknown", "skipped"];

/** Share of critical/high missing topics the user has dealt with (answered, skipped or "don't know"). */
export function coverage(s: DiscoverySession, intent: IntentAnalysis): { addressed: number; total: number; ratio: number } {
  const important = intent.missingInformation.filter((m) => m.impact === "critical" || m.impact === "high");
  const resolvedTopics = new Set(s.pool.filter((q) => s.answers[q.id] && SATISFYING.includes(s.answers[q.id].status)).map((q) => q.topic));
  const addressed = important.filter((m) => resolvedTopics.has(m.topic)).length;
  return { addressed, total: important.length, ratio: important.length === 0 ? 1 : addressed / important.length };
}

/** True once every critical/high gap has been dealt with, so the user may stop early. */
export function hasEnough(s: DiscoverySession, intent: IntentAnalysis): boolean {
  return coverage(s, intent).ratio >= 1;
}

export function progress(s: DiscoverySession, intent: IntentAnalysis): { answered: number; total: number; percent: number } {
  const total = sequence(s, intent).length;
  const answered = s.asked.length;
  return { answered, total, percent: total === 0 ? 100 : Math.round((answered / total) * 100) };
}

/** Convert answers into the Q&A pairs the blueprint step consumes. */
export function toQaPairs(s: DiscoverySession): QaPair[] {
  const byId = new Map(s.pool.map((q) => [q.id, q]));
  const out: QaPair[] = [];
  for (const id of s.asked) {
    const q = byId.get(id);
    const a = s.answers[id];
    if (!q || !a) continue;
    out.push({
      topic: q.topic,
      question: q.text,
      status: a.status,
      value: a.value,
      defaultAssumption: q.defaultAssumption,
      impactLevel: q.impactLevel,
    });
  }
  return out;
}

/** Label for an answer, for review lists. */
export function describeAnswer(a: Answer | undefined): string {
  if (!a) return "Not answered";
  if (a.status === "skipped") return "Skipped";
  if (a.status === "unknown") return "I don't know";
  return a.value;
}
