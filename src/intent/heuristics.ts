import type {
  Category,
  Impact,
  IntentAnalysis,
  IntentItem,
  MissingInfo,
  Provenance,
  Topic,
} from "@/schemas";
import { CATEGORIES } from "@/schemas";
import { sanitizeInput, splitSentences, truncate, wordCount } from "@/utils/text";

/**
 * Deterministic, rule-based intent analysis. It extracts only what the text says (explicit)
 * and never fabricates requirements. Used by the mock provider and unit-tested directly.
 */

type Scored = Exclude<Category, "general">;

export const CATEGORY_KEYWORDS: Record<Scored, string[]> = {
  writing: ["write", "essay", "article", "blog", "post", "draft", "edit", "proofread", "rewrite", "email", "letter", "copy", "newsletter", "summary", "summarize", "report", "caption", "speech", "cover letter", "resume", "press release"],
  business: ["business", "startup", "strategy", "revenue", "pitch", "investor", "proposal", "market", "competitor", "swot", "okr", "kpi", "customer", "sales", "pricing", "stakeholder", "roadmap", "b2b", "company", "operations"],
  design: ["design", "ui", "ux", "logo", "brand", "wireframe", "mockup", "prototype", "layout", "figma", "typography", "color palette", "landing page", "visual", "poster", "icon"],
  development: ["code", "app", "api", "function", "bug", "debug", "refactor", "script", "database", "backend", "frontend", "react", "python", "javascript", "typescript", "deploy", "software", "program", "algorithm", "sql", "website", "web app", "test", "unit test", "cli"],
  research: ["research", "study", "literature", "sources", "compare", "analysis", "investigate", "review", "findings", "evidence", "survey", "explain", "overview", "trends", "benchmark"],
  marketing: ["marketing", "campaign", "seo", "ad", "ads", "social media", "linkedin", "instagram", "audience", "brand awareness", "conversion", "funnel", "slogan", "tagline", "promote", "launch", "engagement", "influencer"],
  education: ["teach", "teacher", "quiz", "lesson", "curriculum", "students", "learn", "course", "quiz", "tutor", "explain to", "syllabus", "exam", "homework", "training", "workshop", "lecture", "study plan"],
  data: ["data", "dataset", "csv", "spreadsheet", "chart", "dashboard", "statistics", "sql query", "excel", "analytics", "regression", "forecast", "visualization", "pandas", "metrics", "clean data"],
  productivity: ["plan", "schedule", "organize", "workflow", "habit", "routine", "checklist", "to-do", "todo", "prioritize", "productivity", "meeting", "agenda", "template", "automate", "calendar", "time management"],
  creative: ["story", "poem", "novel", "character", "lyrics", "song", "fiction", "screenplay", "script for", "worldbuilding", "creative", "fantasy", "joke", "narrative", "game idea", "plot"],
};

function kwRegex(kw: string): RegExp {
  const esc = kw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`\\b${esc}(?:s|es|ed|ing)?\\b`, "gi");
}
const KW_CACHE = new Map<string, RegExp>();
function countKw(text: string, kw: string): number {
  let re = KW_CACHE.get(kw);
  if (!re) {
    re = kwRegex(kw);
    KW_CACHE.set(kw, re);
  }
  re.lastIndex = 0;
  return (text.match(re) ?? []).length;
}

export interface Classification {
  primary: Category;
  secondary: Category[];
  confidence: number;
  scores: Record<string, number>;
}

export function classify(text: string): Classification {
  const scores: Record<string, number> = {};
  for (const cat of CATEGORIES) {
    if (cat === "general") continue;
    let s = 0;
    for (const kw of CATEGORY_KEYWORDS[cat as Scored]) s += Math.min(countKw(text, kw), 2) * (kw.includes(" ") ? 1.5 : 1);
    scores[cat] = s;
  }
  const ranked = Object.entries(scores)
    .filter(([, s]) => s > 0)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  if (ranked.length === 0) return { primary: "general", secondary: [], confidence: 0.3, scores };
  const [top, topScore] = ranked[0];
  const second = ranked[1]?.[1] ?? 0;
  const confidence = Math.max(0.35, Math.min(0.95, topScore / (topScore + second + 1.5)));
  const secondary = ranked
    .slice(1)
    .filter(([, s]) => s >= Math.max(2, topScore * 0.25))
    .slice(0, 3)
    .map(([c]) => c as Category);
  return { primary: top as Category, secondary, confidence, scores };
}

/* ---------- topic detection (what the user already told us) ---------- */

const TOPIC_PATTERNS: Partial<Record<Topic, RegExp>> = {
  audience: /\b(?:for|to|targeting|aimed at|audience(?: is)?|geared (?:to|toward))\s+(?:my |our |the |a |an |some )?(?:\w+\s){0,3}?(beginners?|kids?|children|teens?|students?|teachers?|customers?|clients?|developers?|engineers?|managers?|executives?|founders?|investors?|readers?|users?|team|employees|parents|professionals|experts|seniors|recruiters?|candidates?|subscribers?|followers|general public|boss|manager|colleagues?|stakeholders?|patients?|buyers?)\b/i,
  outcome: /\b(so that|in order to|my goal|the goal|goal is|aim(?:ing)? to|objective|to (?:increase|reduce|improve|help|get|win|convince|persuade|sell|learn|understand|launch|grow|attract|drive|boost))\b/i,
  platform: /\b(linkedin|twitter|instagram|tiktok|youtube|facebook|email|newsletter|website|wordpress|shopify|ios|android|web app|mobile app|slack|notion|excel|google sheets|powerpoint|keynote|figma|reddit|substack|medium)\b/i,
  length: /\b\d+\s*(?:words?|characters?|pages?|slides?|minutes?|sentences?|paragraphs?|bullets?|lines?)\b|\b(short|brief|concise|long-form|in-depth|detailed|one-?pager|comprehensive|tl;?dr)\b/i,
  tone: /\b(formal|informal|casual|friendly|professional|witty|humorous|funny|playful|serious|warm|persuasive|empathetic|authoritative|conversational|upbeat|neutral|inspiring|tone)\b/i,
  language: /\b(?:in|into)\s+(english|spanish|french|german|hindi|japanese|chinese|portuguese|italian|arabic|korean|dutch|russian)\b|\btranslate\b|\bbilingual\b/i,
  constraints: /\b(must|has to|have to|need to|no more than|at most|at least|under \d|within \d|budget|limit(?:ed)? to|maximum|minimum|only use)\b/i,
  exclusions: /\b(don'?t|do not|avoid|without|never|exclude|excluding|no (?:jargon|fluff|buzzwords|code|clich[eé]s?))\b/i,
  tech_stack: /\b(python|javascript|typescript|react|node\.?js|django|flask|rust|golang|java|swift|kotlin|sql|postgres(?:ql)?|mongodb|tailwind|next\.?js|vue|angular|laravel|php|c\+\+|c#|\.net|html|css|docker|aws|firebase|supabase|rails|ruby)\b/i,
  examples: /\b(like|similar to|such as|for example|e\.g\.|inspired by|in the style of|reference|modeled on)\b|https?:\/\//i,
  success_criteria: /\b(success|measure|kpi|metric|conversion|convert|increase .{0,30} by|\d+\s?%|goal of \d)\b/i,
  expertise_level: /\b(beginner|intermediate|advanced|expert|novice|non-?technical|layperson|first[- ]time)\b/i,
  timeline: /\b(deadline|by (?:the )?(?:end of|next|tomorrow|friday|monday|tuesday|wednesday|thursday|saturday|sunday)|within \d+ (?:days?|weeks?|hours?|months?)|asap|this week|next week|q[1-4])\b/i,
  data_source: /\b(csv|spreadsheet|dataset|database|json|survey results|data from|table of|excel file|attached|my data)\b/i,
  edge_cases: /\b(edge cases?|error handling|corner cases?|failure modes?|fallback)\b/i,
  background: /\b(currently|right now|at the moment|we (?:are|have|run)|i (?:am|have|run|work|own|manage)|my (?:company|business|startup|team|project|site|store|app|class)|our (?:company|team|product|app|site|store))\b/i,
};

/** The user's own words for a topic they stated explicitly (e.g. "friendly" for tone), or null. */
export function explicitPhrase(text: string, topic: Topic): string | null {
  const re = TOPIC_PATTERNS[topic];
  const m = re ? text.match(re) : null;
  if (!m) return null;
  const phrase = (m[1] ?? m[0]).trim();
  return phrase || null;
}

export const DELIVERABLE_NOUNS = [
  "blog post", "article", "email", "newsletter", "landing page", "website", "web app", "mobile app", "app", "report", "business plan", "plan", "summary", "presentation", "slide deck", "logo", "poster", "script", "lesson plan", "quiz", "campaign", "dashboard", "api", "function", "script", "essay", "story", "poem", "social media post", "linkedin post", "tweet", "thread", "spreadsheet", "analysis", "strategy", "itinerary", "resume", "cover letter", "proposal", "pitch", "checklist", "schedule", "outline", "tagline", "slogan", "product description", "ad copy", "speech", "course", "curriculum", "wireframe", "sql query", "test suite", "unit tests", "documentation", "readme", "roadmap", "comparison", "table", "template",
];

const CREATE_VERB = /\b(write|draft|create|build|make|design|develop|generate|produce|need|want|prepare|compose|craft|plan|put together|come up with|give me|set up|implement|code|outline)\b/i;
const TOPIC_PREPOSITION = /\b(about|for|of|on|from|in|with|using|at|to)\s+(?:\S+\s+){0,3}$/i;

/**
 * Deliverables are things the user asks to be produced. A noun only counts when a creation verb
 * precedes it in the same sentence and it is not the topic of a preposition ("a post about our new app").
 */
export function detectDeliverables(text: string): string[] {
  const found: string[] = [];
  const nouns = [...new Set(DELIVERABLE_NOUNS)].sort((a, b) => b.length - a.length);
  for (const sentence of splitSentences(text)) {
    for (const noun of nouns) {
      const re = new RegExp(`\\b${noun.replace(/ /g, "\\s+")}s?\\b`, "ig");
      let m: RegExpExecArray | null;
      while ((m = re.exec(sentence))) {
        const before = sentence.slice(0, m.index);
        const window = before.split(/\s+/).slice(-10).join(" ");
        if (!CREATE_VERB.test(window) || TOPIC_PREPOSITION.test(before)) continue;
        if (!found.some((f) => f.includes(noun) || noun.includes(f))) found.push(noun);
        break;
      }
      if (found.length >= 5) return found;
    }
  }
  return found;
}

export function detectKnownTopics(text: string, deliverables: string[]): { topic: Topic; provenance: Provenance }[] {
  const out: { topic: Topic; provenance: Provenance }[] = [];
  for (const [topic, re] of Object.entries(TOPIC_PATTERNS) as [Topic, RegExp][]) {
    if (re.test(text)) out.push({ topic, provenance: "explicit" });
  }
  if (deliverables.length > 0) out.push({ topic: "format", provenance: "explicit" });
  return out;
}

/* ---------- which topics matter per category ---------- */

type TopicRule = [Topic, Impact, string];
export const CATEGORY_TOPICS: Record<Category, TopicRule[]> = {
  writing: [
    ["audience", "critical", "Writing changes a lot depending on who will read it."],
    ["format", "high", "The type of piece decides structure and length."],
    ["tone", "high", "Tone shapes word choice throughout."],
    ["outcome", "high", "Knowing what the piece should achieve keeps it focused."],
    ["length", "medium", "Length limits prevent over- or under-writing."],
    ["platform", "medium", "Where it will be published affects style and format."],
    ["exclusions", "low", "Things to avoid are cheaper to state than to fix."],
    ["examples", "low", "A sample helps match style."],
    ["language", "low", "Confirms the output language."],
  ],
  business: [
    ["outcome", "critical", "A business task needs a clear decision or result to aim at."],
    ["audience", "high", "The decision-makers or readers shape emphasis."],
    ["background", "high", "Current situation determines what advice is relevant."],
    ["success_criteria", "high", "Defines how the result will be judged."],
    ["format", "high", "Deliverable type (memo, deck, plan) drives structure."],
    ["constraints", "medium", "Budget, time or policy limits narrow the options."],
    ["timeline", "medium", "Deadlines change scope."],
    ["data_source", "low", "Existing figures prevent made-up numbers."],
  ],
  design: [
    ["audience", "critical", "Design decisions follow the intended users."],
    ["platform", "high", "Screen, print or social formats have different rules."],
    ["format", "high", "What exactly needs to be produced."],
    ["outcome", "high", "What the design must make people do or feel."],
    ["tone", "medium", "Visual style and mood."],
    ["constraints", "medium", "Brand rules, sizes, accessibility needs."],
    ["examples", "medium", "References communicate taste quickly."],
    ["exclusions", "low", "Styles or elements to avoid."],
  ],
  development: [
    ["tech_stack", "critical", "The language and framework define every code decision."],
    ["scope", "critical", "What must be built (and what must not) keeps the solution right-sized."],
    ["platform", "high", "Runtime or deployment target affects design."],
    ["outcome", "high", "The behaviour the finished solution must have."],
    ["format", "medium", "Code, design doc, review or tests?"],
    ["constraints", "medium", "Performance, compatibility or library limits."],
    ["success_criteria", "medium", "How correctness will be checked."],
    ["edge_cases", "low", "Failure and unusual inputs to handle."],
    ["expertise_level", "low", "Sets how much explanation to include."],
  ],
  research: [
    ["scope", "critical", "A research question needs boundaries to be answerable."],
    ["outcome", "high", "What decision or understanding the research supports."],
    ["format", "high", "Summary, report or comparison table."],
    ["data_source", "high", "Sources to use or avoid."],
    ["audience", "medium", "Reader expertise changes depth."],
    ["length", "medium", "Depth of the write-up."],
    ["timeline", "low", "Time period the research should cover."],
    ["expertise_level", "low", "How technical the explanation can be."],
  ],
  marketing: [
    ["audience", "critical", "Messaging only works for a specific audience."],
    ["outcome", "critical", "Campaign goal (awareness, signups, sales)."],
    ["platform", "high", "Channel dictates format and length."],
    ["tone", "high", "Brand voice."],
    ["format", "high", "Which assets to produce."],
    ["constraints", "medium", "Budget, compliance, brand rules."],
    ["success_criteria", "medium", "Metrics that define success."],
    ["examples", "low", "Reference campaigns or competitors."],
    ["length", "low", "Copy length."],
  ],
  education: [
    ["audience", "critical", "Learners' age and background decide everything."],
    ["outcome", "critical", "What learners should be able to do afterwards."],
    ["expertise_level", "high", "Prior knowledge level."],
    ["format", "high", "Lesson plan, quiz, explanation, course outline."],
    ["scope", "high", "Topics to cover."],
    ["length", "medium", "Session or material length."],
    ["success_criteria", "medium", "How learning will be assessed."],
    ["tone", "low", "Teaching voice."],
  ],
  data: [
    ["data_source", "critical", "The shape and origin of the data decide the method."],
    ["outcome", "critical", "The question the analysis should answer."],
    ["format", "high", "Insights, query, code, chart or dashboard spec."],
    ["tech_stack", "medium", "Tools to use (SQL, Python, Excel)."],
    ["audience", "medium", "Who will read the findings."],
    ["constraints", "medium", "Privacy, size or tool limits."],
    ["success_criteria", "medium", "What a good answer looks like."],
    ["scope", "low", "Time range or segments to include."],
  ],
  productivity: [
    ["outcome", "critical", "The result you want from the plan or system."],
    ["scope", "high", "What the plan should cover."],
    ["constraints", "high", "Time, tools and energy you actually have."],
    ["platform", "medium", "Tools you will use (calendar, Notion, paper)."],
    ["timeline", "medium", "Timeframe."],
    ["format", "medium", "Checklist, schedule, template."],
    ["background", "medium", "Your current routine or situation."],
  ],
  creative: [
    ["format", "critical", "Story, poem, script or something else."],
    ["tone", "high", "Mood and voice."],
    ["length", "high", "How long it should be."],
    ["audience", "medium", "Who it is for."],
    ["examples", "medium", "Works or styles to echo."],
    ["exclusions", "medium", "Themes or clichés to avoid."],
    ["outcome", "low", "The feeling it should leave."],
    ["language", "low", "Output language."],
  ],
  general: [
    ["outcome", "critical", "A clear goal tells the AI what a good answer is."],
    ["audience", "high", "Who the result is for."],
    ["format", "high", "What form the answer should take."],
    ["constraints", "medium", "Any limits or must-haves."],
    ["background", "medium", "Relevant context."],
    ["length", "low", "How long or detailed."],
    ["tone", "low", "Voice and style."],
  ],
};

const IMPACT_ORDER: Record<Impact, number> = { critical: 0, high: 1, medium: 2, low: 3 };

export function computeMissing(
  primary: Category,
  secondary: Category[],
  known: Set<Topic>,
): MissingInfo[] {
  const map = new Map<Topic, MissingInfo>();
  const add = (rules: TopicRule[], downgrade: boolean) => {
    for (const [topic, impact, why] of rules) {
      if (known.has(topic)) continue;
      const eff: Impact = downgrade && impact === "critical" ? "high" : impact;
      const prev = map.get(topic);
      if (!prev || IMPACT_ORDER[eff] < IMPACT_ORDER[prev.impact]) map.set(topic, { topic, impact: eff, why });
    }
  };
  add(CATEGORY_TOPICS[primary], false);
  for (const s of secondary) add(CATEGORY_TOPICS[s].filter(([, i]) => i !== "low"), true);
  return [...map.values()].sort((a, b) => IMPACT_ORDER[a.impact] - IMPACT_ORDER[b.impact]).slice(0, 14);
}

/* ---------- ambiguity & contradictions ---------- */

const VAGUE_TERMS = ["something", "stuff", "things", "thing", "somehow", "etc", "good", "better", "nice", "cool", "great", "awesome", "interesting", "maybe", "kind of", "sort of", "whatever", "some kind of", "a bit"];

export function detectAmbiguities(text: string): { text: string; why: string }[] {
  const out: { text: string; why: string }[] = [];
  const words = wordCount(text);
  if (words < 6) out.push({ text: "The description is very short", why: "There is little to infer from, so many details will need to be confirmed." });
  const seen = new Set<string>();
  for (const term of VAGUE_TERMS) {
    const re = new RegExp(`\\b${term.replace(/ /g, "\\s+")}\\b`, "i");
    if (re.test(text) && !seen.has(term)) {
      seen.add(term);
      out.push({ text: `"${term}" is open to interpretation`, why: "Vague wording can be read several ways; a concrete detail would remove the guesswork." });
    }
    if (out.length >= 5) break;
  }
  return out;
}

const ANTONYMS: [RegExp, RegExp, string][] = [
  [/\b(short|brief|concise|one-?pager|tl;?dr)\b/i, /\b(long|detailed|in-depth|comprehensive|exhaustive|thorough)\b/i, "length (short vs. detailed)"],
  [/\b(formal|professional|academic)\b/i, /\b(casual|informal|playful|slang|chatty)\b/i, "tone (formal vs. casual)"],
  [/\b(simple|basic|beginner)\b/i, /\b(advanced|expert|sophisticated|complex)\b/i, "complexity (simple vs. advanced)"],
  [/\b(cheap|low[- ]cost|budget|free)\b/i, /\b(premium|luxury|high[- ]end|enterprise-grade)\b/i, "price positioning (budget vs. premium)"],
  [/\b(quick|fast|asap|rapid)\b/i, /\b(thorough|exhaustive|meticulous|deep)\b/i, "pace (fast vs. thorough)"],
  [/\bno code\b|\bwithout (?:any )?code\b/i, /\bwrite (?:the )?code\b|\bimplement\b|\bscript\b/i, "code (none vs. required)"],
  [/\b(minimalist|minimal|clean)\b/i, /\b(feature[- ]rich|packed|maximalist|ornate)\b/i, "style (minimal vs. rich)"],
  [/\b(serious)\b/i, /\b(funny|humorous|witty|joke)\b/i, "tone (serious vs. humorous)"],
];

export function detectContradictions(text: string): { text: string; between: string[] }[] {
  const out: { text: string; between: string[] }[] = [];
  for (const [a, b, label] of ANTONYMS) {
    const ma = text.match(a);
    const mb = text.match(b);
    if (ma && mb) out.push({ text: `Possible conflict in ${label}`, between: [ma[0], mb[0]] });
  }
  return out.slice(0, 4);
}

/* ---------- extraction ---------- */

const REQUIREMENT_CUE = /\b(must|should|need(?:s)? to|has to|have to|want(?:s)? (?:it|to)|make sure|ensure|include|including|require[sd]?)\b/i;
const CONSTRAINT_CUE = /\b(no more than|at most|at least|under \d|within \d|max(?:imum)?|min(?:imum)?|limit|budget|deadline|by (?:the )?\w+day|don'?t|do not|avoid|without|never|only|exactly|\d+\s*(?:words?|pages?|slides?|minutes?|characters?|%|\$|usd|eur))\b/i;

function item(text: string, provenance: Provenance, confidence: number): IntentItem {
  return { text: truncate(text.trim(), 300), provenance, confidence };
}

function objectiveFrom(text: string): string {
  const first = splitSentences(text)[0] ?? text;
  return truncate(first.replace(/\s+/g, " ").trim(), 240);
}

function complexityOf(text: string, deliverables: string[], cats: number): IntentAnalysis["complexity"] {
  const words = wordCount(text);
  const bigWords = /\b(end-to-end|full[- ]stack|platform|system|architecture|multiple|several|entire|complete|comprehensive|integration)\b/i.test(text);
  if (words > 120 || deliverables.length >= 3 || (bigWords && words > 25) || cats >= 3) return "complex";
  if (words < 20 && deliverables.length <= 1 && !bigWords) return "simple";
  return "moderate";
}

export function analyzeIntent(rawDescription: string): IntentAnalysis {
  const text = sanitizeInput(rawDescription);
  const cls = classify(text);
  const deliverables = detectDeliverables(text);
  const knownTopicsList = detectKnownTopics(text, deliverables);
  const known = new Set(knownTopicsList.map((k) => k.topic));
  const missing = computeMissing(cls.primary, cls.secondary, known);
  const words = wordCount(text);

  const sentences = splitSentences(text);
  const audienceMatch = text.match(TOPIC_PATTERNS.audience!);
  const audience = audienceMatch ? item(audienceMatch[0].replace(/^(for|to|targeting|aimed at)\s+/i, ""), "explicit", 0.75) : null;

  const constraints: IntentItem[] = [];
  const requirements: IntentItem[] = [];
  sentences.forEach((s, idx) => {
    const clauses = s.split(/,\s*(?:and\s+)?(?=(?:don'?t|do not|avoid|without|no more|under|within|make sure|it (?:must|should)))/i);
    for (const c of clauses) {
      if (CONSTRAINT_CUE.test(c)) constraints.push(item(c, "explicit", 0.85));
      else if (REQUIREMENT_CUE.test(c) || (idx > 0 && c.split(/\s+/).length > 3)) requirements.push(item(c, "explicit", 0.8));
    }
  });

  const cats = 1 + cls.secondary.length;
  const objective = item(objectiveFrom(text), "explicit", words < 4 ? 0.5 : 0.9);

  const categoryLabel = cls.primary === "general" ? "general" : cls.primary;
  const important = missing.filter((m) => m.impact === "critical" || m.impact === "high").length;
  const gap = important === 0 ? "Nothing important looks missing." : important === 1 ? "One important detail is not stated yet." : `${important} important details are not stated yet.`;
  const summary = `Reads as a ${categoryLabel} task${cls.secondary.length ? ` that also touches ${cls.secondary.join(" and ")}` : ""}${deliverables.length ? `, aiming to produce: ${deliverables.slice(0, 3).join(", ")}` : ""}. ${gap}`;

  return {
    summary,
    primaryObjective: objective,
    primaryCategory: cls.primary,
    secondaryCategories: cls.secondary,
    categoryConfidence: Number(cls.confidence.toFixed(2)),
    audience,
    deliverables: deliverables.map((d) => item(d, "explicit", 0.8)),
    complexity: complexityOf(text, deliverables, cats),
    constraints: constraints.slice(0, 12),
    knownRequirements: requirements.slice(0, 12),
    knownTopics: knownTopicsList,
    missingInformation: missing,
    ambiguities: detectAmbiguities(text),
    contradictions: detectContradictions(text),
  };
}
