import type {
  Answer,
  AnswerStatus,
  CustomDiscovery,
  Depth,
  DiscoverySession,
  Impact,
  IntentAnalysis,
  Question,
  QaPair,
  Topic,
} from "@/schemas";
import { LIMITS } from "@/schemas";
import { INDUSTRIES } from "@/intent/heuristics";
import { normalizeForCompare } from "@/utils/text";
import { FOLLOW_UPS, createQuestion } from "./question-bank";

/**
 * Pure, immutable discovery logic. The UI only calls these functions, so every rule
 * (no repeats, depth limits, adaptive ranking, value threshold, follow-ups, stopping) is unit-testable.
 */

export const DEPTH_BUDGET: Record<Depth, number> = { quick: 3, balanced: 7, thorough: 12, custom: 6 };
export const MORE_QUESTIONS_STEP = 4;
export const MAX_MORE_REQUESTS = 5;
const DEPTH_RANK: Record<Depth, number> = { quick: 0, balanced: 1, thorough: 2, custom: 2 };

/**
 * A question is only asked when its effective priority clears this bar. This is what stops discovery from
 * asking things just to keep the conversation going: once nothing left is worth the user's time, we stop.
 */
export const VALUE_THRESHOLD: Record<Exclude<Depth, "custom">, number> = { quick: 8, balanced: 4.5, thorough: 2 };
const IMPACT_FLOOR: Record<Impact, number> = { critical: 9, high: 7, medium: 4.5, low: 2 };
const REGULATED = new Set(INDUSTRIES.filter((i) => i.regulated).map((i) => i.id));
const DETAIL_TOPICS = new Set<Topic>(["scope", "constraints", "integration", "risk", "stakeholders"]);

export function createSession(depth: Depth, pool: Question[], now: string, custom?: CustomDiscovery): DiscoverySession {
  return { depth, ...(custom ? { custom } : {}), pool: dedupeQuestions([], pool), asked: [], answers: {}, cursor: 0, moreRequests: 0, finished: false, startedAt: now, updatedAt: now };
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

export function setDepth(s: DiscoverySession, depth: Depth, now: string, custom?: CustomDiscovery): DiscoverySession {
  return { ...s, depth, ...(custom ? { custom } : {}), finished: false, updatedAt: now };
}

export function setCustom(s: DiscoverySession, custom: CustomDiscovery, now: string): DiscoverySession {
  return { ...s, depth: "custom", custom, finished: false, updatedAt: now };
}

function isResolved(s: DiscoverySession, id: string): boolean {
  return Boolean(s.answers[id]);
}

/** Questions that may still be asked: not answered, topic not already answered or explicitly known, allowed at this depth. */
export function eligibleQuestions(s: DiscoverySession, intent: IntentAnalysis): Question[] {
  const explicit = new Set(intent.knownTopics.filter((k) => k.provenance === "explicit").map((k) => k.topic));
  const doneTopics = new Set(s.pool.filter((q) => isResolved(s, q.id)).map((q) => q.topic));
  const doneTexts = new Set(s.pool.filter((q) => isResolved(s, q.id)).map((q) => normalizeForCompare(q.text)));
  const custom = s.depth === "custom" ? s.custom : undefined;
  return s.pool.filter((q) => {
    if (isResolved(s, q.id) || explicit.has(q.topic) || doneTopics.has(q.topic) || doneTexts.has(normalizeForCompare(q.text))) return false;
    if (s.depth === "custom") {
      if (custom && custom.topics.length > 0 && !custom.topics.includes(q.topic)) return false;
      return true; // minimum impact is applied through the value threshold below
    }
    return DEPTH_RANK[q.minDepth] <= DEPTH_RANK[s.depth];
  });
}

/**
 * How much asking this question is worth right now (0-10). It starts from the question's impact and its
 * internal relevance signal, then adapts to what we have learned: the task's complexity and industry, whether
 * dependencies were found, a follow-up's trigger, how unsure the user has been, and diminishing returns.
 */
export function effectivePriority(q: Question, s: DiscoverySession, intent: IntentAnalysis): number {
  let p = q.impact * (q.relevance ?? 1);
  if (q.conditionalOn) p *= 1.25;
  const unknowns = Object.values(s.answers).filter((a) => a.status === "unknown").length;
  if (unknowns >= 2 && q.impactLevel !== "critical") p *= 0.8; // the user is unsure: stop digging for detail
  if (intent.complexity === "complex" && DETAIL_TOPICS.has(q.topic)) p *= 1.15;
  // On a simple task, small questions are not worth the user's time, unless they chose Thorough on purpose.
  if (intent.complexity === "simple" && q.impactLevel === "low" && s.depth !== "thorough") p *= 0.7;
  if (intent.industry && REGULATED.has(intent.industry) && (q.topic === "compliance" || q.topic === "jurisdiction")) p *= 1.2;
  if (intent.dependencies && intent.dependencies.length > 0 && q.topic === "scope") p *= 1.15;
  if (s.asked.length >= 5 && q.impactLevel !== "critical" && openImportantGaps(s, intent) === 0) p *= 0.75; // diminishing returns
  return Math.min(10, Number(p.toFixed(2)));
}

function openImportantGaps(s: DiscoverySession, intent: IntentAnalysis): number {
  const resolved = new Set(s.pool.filter((q) => s.answers[q.id]).map((q) => q.topic));
  return intent.missingInformation.filter((m) => (m.impact === "critical" || m.impact === "high") && !resolved.has(m.topic)).length;
}

export function valueThreshold(s: DiscoverySession): number {
  return s.depth === "custom" ? IMPACT_FLOOR[s.custom?.minImpact ?? "medium"] : VALUE_THRESHOLD[s.depth];
}

export function budgetFor(s: DiscoverySession): number {
  const base = s.depth === "custom" ? (s.custom?.maxQuestions ?? DEPTH_BUDGET.custom) : DEPTH_BUDGET[s.depth];
  return base + s.moreRequests * MORE_QUESTIONS_STEP;
}

/** Remaining questions worth asking, best first, limited by the depth budget and the value threshold. */
export function pendingQuestions(s: DiscoverySession, intent: IntentAnalysis): Question[] {
  const order = new Map(s.pool.map((q, i) => [q.id, i]));
  const bar = valueThreshold(s);
  const scored = eligibleQuestions(s, intent).map((q) => ({ q, p: effectivePriority(q, s, intent) }));
  const worth = scored.filter((x) => x.p >= bar).sort((a, b) => b.p - a.p || order.get(a.q.id)! - order.get(b.q.id)!);
  return worth.slice(0, Math.max(0, budgetFor(s) - s.asked.length)).map((x) => x.q);
}

/** How many questions were left out because they were not worth asking (below the bar) or over budget. */
export function skippedAsNotWorthIt(s: DiscoverySession, intent: IntentAnalysis): number {
  return eligibleQuestions(s, intent).length - pendingQuestions(s, intent).length;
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

/**
 * Add follow-up questions triggered by earlier answers. Each is added at most once, only for a topic that is not
 * already in the pool or stated explicitly, and is ranked alongside everything else (so it can still be dropped
 * if it is not worth asking at the current depth).
 */
export function applyFollowUps(s: DiscoverySession, intent: IntentAnalysis, now: string): DiscoverySession {
  const explicit = new Set(intent.knownTopics.filter((k) => k.provenance === "explicit").map((k) => k.topic));
  let pool = s.pool;
  for (const rule of FOLLOW_UPS) {
    const src = pool.find((q) => q.topic === rule.when.topic && s.answers[q.id]);
    if (!src) continue;
    const a = s.answers[src.id];
    const ok = rule.when.status ? a.status === rule.when.status : a.status === "answered" && (!rule.when.matches || rule.when.matches.test(a.value));
    if (!ok || explicit.has(rule.ask.topic) || pool.some((q) => q.topic === rule.ask.topic)) continue;
    const base = createQuestion(rule.ask.topic, intent.primaryCategory, rule.ask.impact, { relevance: 1, confidence: 0.8 });
    const opts = rule.ask.options?.map((label, i) => ({ id: `${rule.ask.topic}_${i + 1}`, label }));
    const q: Question = {
      ...base,
      text: rule.ask.text,
      why: rule.ask.why,
      ...(opts ? { options: opts } : {}),
      ...(rule.ask.multiple !== undefined ? { multiple: rule.ask.multiple } : {}),
      ...(rule.ask.placeholder ? { placeholder: rule.ask.placeholder } : {}),
      conditionalOn: { questionId: src.id, reason: rule.ask.reason },
      minDepth: "balanced",
    };
    pool = dedupeQuestions(pool, [q]);
  }
  return pool === s.pool ? s : { ...s, pool, updatedAt: now };
}

/** Record or revise an answer. A blank "answered" response is stored as skipped. Pass `intent` to enable follow-ups. */
export function answerQuestion(s: DiscoverySession, questionId: string, input: AnswerInput, now: string, intent?: IntentAnalysis): DiscoverySession {
  if (!s.pool.some((q) => q.id === questionId)) throw new Error(`Unknown question: ${questionId}`);
  const value = (input.value ?? "").trim().slice(0, LIMITS.answerMax);
  const optionIds = (input.optionIds ?? []).slice(0, 8);
  let status = input.status;
  if (status === "answered" && !value && optionIds.length === 0) status = "skipped";
  const answer: Answer = { questionId, status, value: status === "answered" ? value : "", optionIds: status === "answered" ? optionIds : [], answeredAt: now };
  const asked = s.asked.includes(questionId) ? s.asked : [...s.asked, questionId];
  const idx = asked.indexOf(questionId);
  const next: DiscoverySession = { ...s, asked, answers: { ...s.answers, [questionId]: answer }, cursor: idx + 1, finished: false, updatedAt: now };
  return intent ? applyFollowUps(next, intent, now) : next;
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
