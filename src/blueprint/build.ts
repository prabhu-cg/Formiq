import type {
  Blueprint,
  BlueprintField,
  BlueprintItem,
  Category,
  DetailLevel,
  IntentAnalysis,
  IntentItem,
  QaPair,
  Source,
} from "@/schemas";
import { SECTION_KEYS } from "@/schemas";
import { INDUSTRIES } from "@/intent/heuristics";
import { mergeSeed } from "./seed";
import type { Priority } from "@/schemas";
import { newId } from "@/utils/id";
import { explicitPhrase } from "@/intent/heuristics";
import { capitalize, deriveProjectName, normalizeForCompare, splitListText, truncate } from "@/utils/text";

export const ROLE_BY_CATEGORY: Record<Category, string> = {
  writing: "an experienced professional writer and editor",
  business: "a seasoned business strategist and analyst",
  design: "a senior product and visual designer",
  development: "a senior software engineer",
  research: "a careful researcher who cites sources and flags uncertainty",
  marketing: "an experienced marketing strategist and copywriter",
  education: "an experienced teacher and instructional designer",
  data: "a data analyst experienced in clear, reproducible analysis",
  productivity: "a practical productivity coach and planner",
  creative: "a skilled creative writer",
  general: "a knowledgeable, careful assistant",
};

export const APPROACH_BY_CATEGORY: Record<Category, string[]> = {
  writing: ["Draft, then review the draft against the requirements before presenting it."],
  business: ["State the reasoning behind recommendations and separate facts from assumptions."],
  design: ["Explain design decisions briefly and tie them to the audience and goal."],
  development: ["Briefly outline the approach before the code.", "Handle errors explicitly and explain non-obvious decisions."],
  research: ["Distinguish established facts from opinion and say when evidence is limited."],
  marketing: ["Tie each recommendation back to the audience and goal."],
  education: ["Build from simpler ideas to harder ones and check understanding."],
  data: ["State the method and assumptions, and show how conclusions follow from the data."],
  productivity: ["Prefer realistic, small steps over exhaustive plans."],
  creative: ["Commit to a clear creative direction rather than hedging."],
  general: ["Think step by step and state any assumptions explicitly."],
};

const fld = (text: string, source: Source): BlueprintField => ({ text: text.trim(), source });
const it = (text: string, source: Source): BlueprintItem => ({ id: newId("bp"), text: truncate(text.trim(), 1000), source });
const srcOf = (p: IntentItem["provenance"]): Source => (p === "explicit" ? "confirmed" : p === "assumption" ? "assumption" : "inferred");

/** Append unless a near-identical item already exists. */
export function addUnique(list: BlueprintItem[], text: string, source: Source): void {
  const t = text.trim();
  if (!t) return;
  const n = normalizeForCompare(t);
  if (list.some((x) => normalizeForCompare(x.text) === n)) return;
  list.push(it(t, source));
}

function detailFrom(description: string, answers: Map<string, QaPair>): DetailLevel {
  const len = answers.get("length");
  if (len && len.status === "answered") {
    if (/very short|short|brief|concise/i.test(len.value)) return "concise";
    if (/long|in-?depth|detailed|comprehensive/i.test(len.value)) return "detailed";
    return "standard";
  }
  if (/\b(brief|concise|short|tl;?dr)\b/i.test(description)) return "concise";
  if (/\b(detailed|in-?depth|comprehensive|thorough)\b/i.test(description)) return "detailed";
  return "standard";
}

export interface BuildInput {
  description: string;
  intent: IntentAnalysis;
  qa: QaPair[];
  /** A template or saved blueprint to start from. Its content is added as "inferred" and never overrides what the user said. */
  seed?: Blueprint;
}

const MUST = /\b(must|have to|need(?:s)? to|required|essential|critical|non-?negotiable)\b/i;
const SHOULD = /\b(should|ought to|want(?:s)? (?:it|to)|prefer|ideally|important)\b/i;
const COULD = /\b(could|nice to have|optional(?:ly)?|if possible|bonus|would be nice)\b/i;

/** Priority the user's own wording implies, or undefined when it doesn't say. */
export function priorityFromWording(text: string): Priority | undefined {
  if (COULD.test(text)) return "could";
  if (MUST.test(text)) return "must";
  if (SHOULD.test(text)) return "should";
  return undefined;
}

const words = (t: string) => new Set(t.toLowerCase().match(/[a-z0-9]{4,}/g) ?? []);
function overlap(a: string, b: string): number {
  const x = words(a);
  const y = words(b);
  if (!x.size || !y.size) return 0;
  let hit = 0;
  for (const w of x) if (y.has(w)) hit++;
  return hit / Math.min(x.size, y.size);
}

/** Turn the dependencies found in the description into links between requirement items, when both sides match one. */
function linkDependencies(bp: Blueprint, intent: IntentAnalysis): void {
  const pool = [...bp.requirements.functional, ...bp.requirements.nonFunctional, ...bp.execution.tasks];
  for (const d of intent.dependencies ?? []) {
    const pre = pool.find((i) => overlap(i.text, d.from) >= 0.6);
    const dep = pool.find((i) => i !== pre && overlap(i.text, d.to) >= 0.6);
    if (pre && dep && !dep.dependsOn?.includes(pre.id) && !pre.dependsOn?.includes(dep.id)) dep.dependsOn = [...(dep.dependsOn ?? []), pre.id];
  }
}

/**
 * Deterministic blueprint construction. Everything comes from (a) the user's description and
 * intent analysis, (b) the user's answers, or (c) clearly-labelled inferred/assumed defaults.
 */
export function buildBlueprint({ description, intent, qa, seed }: BuildInput): Blueprint {
  const answers = new Map<string, QaPair>();
  for (const q of qa) if (!answers.has(q.topic)) answers.set(q.topic, q);
  const given = (topic: string): string | null => {
    const a = answers.get(topic);
    return a && a.status === "answered" && a.value.trim() ? a.value.trim() : null;
  };
  const unknown = (topic: string): QaPair | null => {
    const a = answers.get(topic);
    return a && a.status === "unknown" ? a : null;
  };

  const primary = intent.primaryCategory;
  const objectiveText = intent.primaryObjective.text;

  const bp: Blueprint = {
    version: 1,
    revision: 1,
    industry: intent.industry ?? null,
    extensions: [],
    dismissedConflicts: [],
    overview: {
      name: deriveProjectName(description),
      objective: fld(objectiveText, srcOf(intent.primaryObjective.provenance)),
      category: primary,
      secondaryCategories: intent.secondaryCategories,
      complexity: intent.complexity,
      background: fld("", "inferred"),
    },
    context: {
      audience: intent.audience ? fld(intent.audience.text, srcOf(intent.audience.provenance)) : fld("", "inferred"),
      environment: fld("", "inferred"),
      existingSituation: fld("", "inferred"),
      references: [],
    },
    requirements: { functional: [], nonFunctional: [], constraints: [], preferences: [], exclusions: [] },
    execution: {
      role: fld(`Act as ${ROLE_BY_CATEGORY[primary]}.`, "inferred"),
      objective: fld(objectiveText, srcOf(intent.primaryObjective.provenance)),
      approach: [],
      tasks: [],
      deliverables: [],
      outputFormat: fld("", "inferred"),
    },
    quality: { acceptanceCriteria: [], successConditions: [], assumptions: [], openQuestions: [] },
    output: {
      tone: fld("", "inferred"),
      language: fld("", "inferred"),
      detailLevel: detailFrom(description, answers),
      structure: fld("", "inferred"),
    },
    sectionOrder: [...SECTION_KEYS],
    approved: false,
  };

  /* --- from the intent analysis (explicit statements) --- */
  for (const r of intent.knownRequirements) {
    addUnique(bp.requirements.functional, r.text, srcOf(r.provenance));
    const p = priorityFromWording(r.text);
    const last = bp.requirements.functional.at(-1);
    if (p && last && last.text === r.text.trim()) last.priority = p;
  }
  for (const c of intent.constraints) {
    const exclusion = /\b(don'?t|do not|avoid|without|never|no\s)/i.test(c.text);
    addUnique(exclusion ? bp.requirements.exclusions : bp.requirements.constraints, c.text, srcOf(c.provenance));
  }
  for (const d of intent.deliverables) addUnique(bp.execution.deliverables, d.text, srcOf(d.provenance));

  /* --- details the user already stated in their own words (answers below take precedence) --- */
  const stated = new Set(intent.knownTopics.filter((k) => k.provenance === "explicit").map((k) => k.topic));
  const said = (topic: Parameters<typeof explicitPhrase>[1]) => (stated.has(topic) ? explicitPhrase(description, topic) : null);
  const tonePhrase = said("tone");
  if (tonePhrase) bp.output.tone = fld(capitalize(tonePhrase), "confirmed");
  const langPhrase = said("language");
  if (langPhrase) bp.output.language = fld(capitalize(langPhrase), "confirmed");
  const platPhrase = said("platform");
  if (platPhrase) bp.context.environment = fld(capitalize(platPhrase), "confirmed");
  const lenPhrase = said("length");
  if (lenPhrase && !bp.requirements.constraints.some((c) => normalizeForCompare(c.text).includes(normalizeForCompare(lenPhrase)))) {
    bp.output.structure = fld(`Length: ${lenPhrase}`, "confirmed");
  } else if (lenPhrase) {
    bp.output.structure = fld("Length: as set in the constraints", "confirmed");
  }

  /* --- from answers (confirmed) --- */
  const outcome = given("outcome");
  if (outcome) {
    bp.execution.objective = fld(`${objectiveText.replace(/[.!?\s]+$/, "")}. Desired outcome: ${outcome}`, "confirmed");
    addUnique(bp.quality.successConditions, outcome, "confirmed");
  }
  const audience = given("audience");
  if (audience) bp.context.audience = fld(audience, "confirmed");
  const level = given("expertise_level");
  if (level) bp.context.audience = fld(`${bp.context.audience.text ? bp.context.audience.text + ". " : ""}Experience level: ${level}`, "confirmed");
  const platform = given("platform");
  if (platform) bp.context.environment = fld(platform, "confirmed");
  const background = given("background");
  if (background) {
    bp.overview.background = fld(background, "confirmed");
    bp.context.existingSituation = fld(background, "confirmed");
  }
  const format = given("format");
  if (format) {
    addUnique(bp.execution.deliverables, format, "confirmed");
    bp.execution.outputFormat = fld(format, "confirmed");
  }
  const tone = given("tone");
  if (tone) bp.output.tone = fld(tone, "confirmed");
  const language = given("language");
  if (language) bp.output.language = fld(language, "confirmed");
  const length = given("length");
  if (length) bp.output.structure = fld(`Length: ${length}`, "confirmed");
  for (const c of splitListText(given("constraints") ?? "")) addUnique(bp.requirements.constraints, c, "confirmed");
  for (const c of splitListText(given("timeline") ?? "")) addUnique(bp.requirements.constraints, `Timeline: ${c}`, "confirmed");
  for (const c of splitListText(given("exclusions") ?? "")) {
    if (!/^nothing in particular$/i.test(c)) addUnique(bp.requirements.exclusions, c, "confirmed");
  }
  const tech = given("tech_stack");
  if (tech && !/^no preference$/i.test(tech)) addUnique(bp.requirements.nonFunctional, `Use: ${tech}`, "confirmed");
  for (const s of splitListText(given("scope") ?? "")) addUnique(bp.requirements.functional, s, "confirmed");
  for (const s of splitListText(given("edge_cases") ?? "")) addUnique(bp.quality.acceptanceCriteria, `Handles: ${s}`, "confirmed");
  for (const s of splitListText(given("success_criteria") ?? "")) addUnique(bp.quality.successConditions, s, "confirmed");
  for (const s of splitListText(given("examples") ?? "")) addUnique(bp.context.references, s, "confirmed");
  const data = given("data_source");
  if (data && !/^none yet$/i.test(data)) addUnique(bp.context.references, `Source material: ${data}`, "confirmed");

  /* --- "I don't know" -> labelled assumption; skipped important questions -> open question --- */
  for (const a of qa) {
    if (a.status === "unknown" && a.defaultAssumption) addUnique(bp.quality.assumptions, a.defaultAssumption, "assumption");
    if (a.status === "skipped" && (a.impactLevel === "critical" || a.impactLevel === "high")) {
      addUnique(bp.quality.openQuestions, a.question, "inferred");
    }
  }
  void unknown;

  /* --- unresolved missing info that was never asked becomes an open question --- */
  const covered = new Set(qa.map((q) => q.topic));
  for (const m of intent.missingInformation) {
    if (!covered.has(m.topic) && (m.impact === "critical" || m.impact === "high")) {
      addUnique(bp.quality.openQuestions, `Not yet specified: ${m.topic.replace(/_/g, " ")}`, "inferred");
    }
  }
  for (const c of intent.contradictions) addUnique(bp.quality.openQuestions, `Resolve: ${c.text}${c.between.length ? ` ("${c.between.join('" vs "')}")` : ""}`, "inferred");

  /* --- domain-specific extension: suggested, labelled inferred, fully editable --- */
  const industry = intent.industry ? INDUSTRIES.find((i) => i.id === intent.industry) : undefined;
  if (industry) bp.extensions.push({ id: newId("ext"), title: industry.extension.title, items: industry.extension.items.map((text) => ({ id: newId("bp"), text, source: "inferred" as const })) });

  /* --- inferred execution guidance (clearly labelled, deletable) --- */
  for (const a of APPROACH_BY_CATEGORY[primary]) addUnique(bp.execution.approach, a, "inferred");
  if (bp.execution.deliverables.length === 0) addUnique(bp.execution.tasks, "Complete the objective as described.", "inferred");
  else for (const d of bp.execution.deliverables.slice(0, 6)) addUnique(bp.execution.tasks, `Produce: ${d.text}`, d.source);
  if (bp.quality.acceptanceCriteria.length === 0) {
    addUnique(bp.quality.acceptanceCriteria, "Addresses every stated requirement and constraint.", "inferred");
  }
  linkDependencies(bp, intent);
  return seed ? mergeSeed(bp, seed) : bp;
}
