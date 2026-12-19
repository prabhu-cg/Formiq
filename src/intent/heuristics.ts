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
  compliance: /\b(gdpr|hipaa|ccpa|pci|sox|iso\s?\d{4,5}|compliance|regulat\w+|privacy law)\b/i,
  jurisdiction: /\b(in the (?:us|u\.s\.|uk|eu|united states|united kingdom|european union)|california|texas|new york|india|canada|australia|germany|jurisdiction|uk law|us law)\b/i,
  integration: /\b(integrat\w+|webhooks?|connect(?:s|ed)? to|sync(?:s|ed)? with|zapier|stripe|slack|salesforce|hubspot|rest api|graphql)\b/i,
  budget: /\b(budget|[$₹€£]\s?\d|\d+\s?(?:usd|eur|inr|gbp)|cost(?:s)?\b|cheap|free of charge)\b/i,
  stakeholders: /\b(stakeholders?|board of|investors?|executives?|leadership team|ceo|cfo|cto|steering committee)\b/i,
  brand_voice: /\b(brand voice|our voice|style guide|brand guidelines|voice and tone)\b/i,
  risk: /\b(risks?|downsides?|worst case|failure mode|what could go wrong)\b/i,
  team_size: /\b(team of \d+|\d+\s(?:people|employees|developers|engineers|designers)|solo (?:founder|developer)|just me|small team)\b/i,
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
    ["stakeholders", "medium", "Who has to be convinced shapes tone and evidence."],
    ["budget", "medium", "Money limits decide which options are realistic."],
    ["risk", "low", "Naming risks up front stops them being glossed over."],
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
    ["integration", "medium", "Existing services or APIs it must work with change the design."],
    ["edge_cases", "low", "Failure and unusual inputs to handle."],
    ["expertise_level", "low", "Sets how much explanation to include."],
    ["team_size", "low", "Who will maintain it affects how much structure it needs."],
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
    ["budget", "medium", "Spend decides channels and ambition."],
    ["brand_voice", "medium", "An existing voice keeps the copy consistent."],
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

/* ---------- industry awareness ---------- */

export interface Industry {
  id: string;
  label: string;
  keywords: string[];
  topics: TopicRule[];
  regulated: boolean;
  extension: { title: string; items: string[] };
}

export const INDUSTRIES: Industry[] = [
  {
    id: "healthcare", label: "Healthcare", regulated: true,
    keywords: ["patient", "patients", "clinic", "clinical", "hospital", "medical", "health", "doctor", "nurse", "therapy", "therapist", "pharmacy", "symptom", "diagnosis", "wellness"],
    topics: [["compliance", "critical", "Health content often falls under privacy and medical-advice rules."], ["jurisdiction", "high", "Health regulation differs by country."], ["audience", "high", "Patients, clinicians and the public need very different language."]],
    extension: { title: "Healthcare considerations", items: ["Do not give individualised medical advice; point to a qualified professional for decisions about care.", "Never include real patient data or identifiers.", "Use plain, non-alarming language a patient can follow."] },
  },
  {
    id: "finance", label: "Finance", regulated: true,
    keywords: ["bank", "banking", "invest", "investing", "investment", "loan", "mortgage", "tax", "accounting", "insurance", "fintech", "trading", "portfolio", "credit", "audit", "bookkeeping"],
    topics: [["compliance", "high", "Financial content is usually regulated."], ["jurisdiction", "high", "Rules and tax treatment differ by country."], ["risk", "medium", "Risks should be stated, not glossed over."]],
    extension: { title: "Finance considerations", items: ["State that this is general information, not personalised financial advice.", "Do not invent figures; use only the numbers provided and show any calculation.", "State the assumptions behind every projection."] },
  },
  {
    id: "legal", label: "Legal", regulated: true,
    keywords: ["contract", "lawyer", "attorney", "legal", "clause", "lawsuit", "litigation", "terms of service", "privacy policy", "nda", "trademark", "copyright", "gdpr"],
    topics: [["jurisdiction", "critical", "Law depends on where it applies."], ["compliance", "high", "Name the regulation or standard that applies."]],
    extension: { title: "Legal considerations", items: ["Say that this is not legal advice and should be reviewed by a qualified professional.", "State the jurisdiction assumed.", "Flag any clause or claim that carries legal risk instead of smoothing it over."] },
  },
  {
    id: "ecommerce", label: "E-commerce", regulated: false,
    keywords: ["store", "shop", "ecommerce", "e-commerce", "product page", "checkout", "cart", "shopify", "sku", "inventory", "dropship", "storefront"],
    topics: [["brand_voice", "medium", "Product copy needs one consistent voice."], ["platform", "medium", "Shopify, marketplace or own site changes the format."], ["budget", "low", "Promotion budget changes the plan."]],
    extension: { title: "E-commerce considerations", items: ["Use only product facts that were provided; do not invent specifications or claims.", "End each customer-facing piece with one clear call to action."] },
  },
  {
    id: "saas", label: "Software / SaaS", regulated: false,
    keywords: ["saas", "subscription", "onboarding", "churn", "mrr", "b2b software", "feature release", "changelog", "api documentation", "developer platform", "freemium"],
    topics: [["integration", "medium", "Integrations shape what is possible."], ["team_size", "low", "Team size sets how much process fits."], ["success_criteria", "high", "Product work needs a measurable signal."]],
    extension: { title: "Software product considerations", items: ["Describe the user's job to be done before describing features.", "Separate must-have behaviour from nice-to-have behaviour."] },
  },
  {
    id: "education", label: "Education", regulated: false,
    keywords: ["school", "classroom", "curriculum", "university", "lecture", "syllabus", "students", "teacher", "teaching", "lesson plan", "homework", "exam"],
    topics: [["expertise_level", "high", "Learner level decides everything."], ["success_criteria", "medium", "Learning goals should be checkable."]],
    extension: { title: "Education considerations", items: ["State measurable learning objectives.", "Keep content and examples age-appropriate for the learners."] },
  },
  {
    id: "nonprofit", label: "Non-profit", regulated: false,
    keywords: ["nonprofit", "non-profit", "charity", "donor", "donation", "fundraising", "volunteer", "ngo", "grant proposal"],
    topics: [["stakeholders", "medium", "Donors, board and beneficiaries each need different messages."], ["budget", "medium", "Limited budgets change what is realistic."]],
    extension: { title: "Non-profit considerations", items: ["Keep the focus on the people or cause served, with respectful language.", "Use only impact figures that were provided."] },
  },
  {
    id: "real_estate", label: "Real estate", regulated: false,
    keywords: ["real estate", "property", "listing", "landlord", "tenant", "rental", "realtor", "mortgage broker", "open house"],
    topics: [["jurisdiction", "medium", "Property rules are local."], ["audience", "high", "Buyers, sellers and renters respond to different things."]],
    extension: { title: "Real estate considerations", items: ["Use only property facts that were provided.", "Avoid language that could be read as discriminatory in housing."] },
  },
];

export function detectIndustry(text: string): Industry | null {
  let best: { ind: Industry; score: number } | null = null;
  for (const ind of INDUSTRIES) {
    const hits = ind.keywords.filter((k) => new RegExp(`\\b${k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/ /g, "\\s+")}\\b`, "i").test(text)).length;
    if (hits >= 1 && (!best || hits > best.score)) best = { ind, score: hits };
  }
  // One keyword is enough for strongly regulated fields; weaker industries need two.
  if (!best) return null;
  return best.ind.regulated || best.score >= 2 ? best.ind : null;
}

export function computeMissing(
  primary: Category,
  secondary: Category[],
  known: Set<Topic>,
  industry?: Industry | null,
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
  if (industry) add(industry.topics, false);
  return [...map.values()].sort((a, b) => IMPACT_ORDER[a.impact] - IMPACT_ORDER[b.impact]).slice(0, 16);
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

export const ANTONYMS: [RegExp, RegExp, string][] = [
  [/\b(short|brief|concise|one-?pager|tl;?dr)\b/i, /\b(long|detailed|in-depth|comprehensive|exhaustive|thorough)\b/i, "length (short vs. detailed)"],
  [/\b(formal|professional|academic)\b/i, /\b(casual|informal|playful|slang|chatty)\b/i, "tone (formal vs. casual)"],
  [/\b(simple|basic|beginner)\b/i, /\b(advanced|expert|sophisticated|complex)\b/i, "complexity (simple vs. advanced)"],
  [/\b(cheap|low[- ]cost|budget|free)\b/i, /\b(premium|luxury|high[- ]end|enterprise-grade)\b/i, "price positioning (budget vs. premium)"],
  [/\b(quick|fast|asap|rapid)\b/i, /\b(thorough|exhaustive|meticulous|deep)\b/i, "pace (fast vs. thorough)"],
  [/\bno code\b|\bwithout (?:any )?code\b/i, /\bwrite (?:the )?code\b|\bimplement\b|\bscript\b/i, "code (none vs. required)"],
  [/\b(minimalist|minimal|clean)\b/i, /\b(feature[- ]rich|packed|maximalist|ornate)\b/i, "style (minimal vs. rich)"],
  [/\b(serious)\b/i, /\b(funny|humorous|witty|joke)\b/i, "tone (serious vs. humorous)"],
];

const NUM = "(\\d[\\d,]*(?:\\.\\d+)?)";
const UNIT = "(words?|characters?|pages?|slides?|minutes?|sentences?|paragraphs?|bullets?|items?|lines?)";
const toNum = (s: string) => Number(s.replace(/,/g, ""));

/** Pull "at most N unit" and "at least N unit" limits out of free text. */
export function extractLimits(text: string): { max: { n: number; unit: string; text: string }[]; min: { n: number; unit: string; text: string }[] } {
  const max: { n: number; unit: string; text: string }[] = [];
  const min: { n: number; unit: string; text: string }[] = [];
  const maxRe = new RegExp(`\\b(?:under|below|less than|fewer than|no more than|at most|maximum(?: of)?|max(?:imum)?|up to|within|limit(?:ed)? to)\\s+${NUM}\\s*${UNIT}`, "gi");
  const minRe = new RegExp(`\\b(?:over|above|more than|at least|minimum(?: of)?|min(?:imum)?|no fewer than|no less than)\\s+${NUM}\\s*${UNIT}`, "gi");
  for (const m of text.matchAll(maxRe)) max.push({ n: toNum(m[1]), unit: m[2].toLowerCase().replace(/s$/, ""), text: m[0] });
  for (const m of text.matchAll(minRe)) min.push({ n: toNum(m[1]), unit: m[2].toLowerCase().replace(/s$/, ""), text: m[0] });
  return { max, min };
}

export function detectContradictions(text: string, deliverableCount = 0): { text: string; between: string[]; kind?: "wording" | "numeric" | "scope" | "feasibility" }[] {
  const out: { text: string; between: string[]; kind?: "wording" | "numeric" | "scope" | "feasibility" }[] = [];
  for (const [a, b, label] of ANTONYMS) {
    const ma = text.match(a);
    const mb = text.match(b);
    if (ma && mb) out.push({ text: `Possible conflict in ${label}`, between: [ma[0], mb[0]], kind: "wording" });
  }
  // Numeric: a ceiling that sits at or below a floor for the same unit.
  const { max, min } = extractLimits(text);
  for (const hi of max) for (const lo of min) {
    if (hi.unit === lo.unit && lo.n >= hi.n) out.push({ text: `The ${hi.unit} limits can't both be met`, between: [hi.text, lo.text], kind: "numeric" });
  }
  // Feasibility: a tiny word budget spread over several distinct deliverables.
  const words = max.find((m) => m.unit === "word");
  if (words && deliverableCount >= 3 && words.n / deliverableCount < 60) {
    out.push({ text: `${words.n} words is very tight for ${deliverableCount} separate deliverables`, between: [words.text, `${deliverableCount} deliverables`], kind: "feasibility" });
  }
  if (/\b(?:today|asap|urgent(?:ly)?|right now|within the hour)\b/i.test(text) && /\b(?:comprehensive|exhaustive|full-?stack|end-to-end|in-depth)\b/i.test(text) && deliverableCount >= 2) {
    out.push({ text: "An urgent deadline and a comprehensive scope pull in opposite directions", between: ["urgent", "comprehensive"], kind: "scope" });
  }
  return out.slice(0, 6);
}

/* ---------- requirement dependencies ---------- */

const DEP_PATTERNS: { re: RegExp; order: "before" | "after" | "needs" }[] = [
  { re: /([^.;\n]{6,100}?)\s+(?:before|prior to)\s+([^.;\n]{6,100})/i, order: "before" },
  { re: /([^.;\n]{6,100}?)\s+(?:after|once|as soon as)\s+([^.;\n]{6,100})/i, order: "after" },
  { re: /([^.;\n]{6,100}?)\s+(?:depends on|requires|relies on|needs)\s+([^.;\n]{6,100})/i, order: "needs" },
  { re: /(?:first|start by)\s+([^.;\n,]{6,100}?)[,;]?\s+then\s+([^.;\n]{6,100})/i, order: "before" },
];

/** "A before B", "B after A", "B depends on A", "first A then B": prerequisite -> dependent. */
export function detectDependencies(text: string): { from: string; to: string; why: string }[] {
  const out: { from: string; to: string; why: string }[] = [];
  for (const sentence of splitSentences(text)) {
    for (const { re, order } of DEP_PATTERNS) {
      const m = sentence.match(re);
      if (!m) continue;
      const clean = (x: string) => truncate(x.replace(/^(?:and|then|also|please)\s+/i, "").replace(/[,;]+$/, "").trim(), 120);
      const [a, b] = [clean(m[1]), clean(m[2])];
      const [from, to] = order === "before" ? [a, b] : [b, a];
      if (from && to && from.toLowerCase() !== to.toLowerCase() && !out.some((d) => d.from === from && d.to === to)) {
        out.push({ from, to, why: order === "before" ? "Stated as coming first." : order === "after" ? "Stated as happening afterwards." : "Stated as a dependency." });
      }
      break;
    }
    if (out.length >= 6) break;
  }
  return out;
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

const INTEGRATION_WORDS = /\b(api|apis|integrat\w+|sync|webhook|database|auth(?:entication)?|login|payments?|checkout|third[- ]party|migration|deploy\w*)\b/i;
const ORDER_WORDS = /\b(then|after|before|once|followed by|first|finally)\b/gi;
const SCALE_WORDS = /\b(end-to-end|full[- ]stack|platform|system|architecture|multiple|several|entire|complete|comprehensive|enterprise|multi-?tenant)\b/i;

/** Multi-signal complexity score. Every point is explained so the UI can say why a task counts as complex. */
export function scoreComplexity(text: string, deliverables: string[], categoryCount: number, constraintCount: number, industry: Industry | null): { level: IntentAnalysis["complexity"]; signals: string[]; score: number } {
  const words = wordCount(text);
  const signals: string[] = [];
  let score = 0;
  const add = (pts: number, why: string) => { score += pts; signals.push(why); };
  if (words > 150) add(3, "A long, detailed description");
  else if (words > 60) add(2, "A fairly detailed description");
  else if (words > 25) add(1, "More than a one-line request");
  if (deliverables.length >= 3) add(3, `${deliverables.length} separate deliverables`);
  else if (deliverables.length === 2) add(1, "Two deliverables");
  if (categoryCount >= 3) add(2, "Spans several kinds of work");
  else if (categoryCount === 2) add(1, "Touches two kinds of work");
  if (INTEGRATION_WORDS.test(text)) add(2, "Mentions integrations or external systems");
  const steps = (text.match(ORDER_WORDS) ?? []).length;
  if (steps >= 3) add(2, "Several steps that depend on order");
  else if (steps >= 1 && words > 25) add(1, "At least one ordering requirement");
  if (constraintCount >= 4) add(2, `${constraintCount} separate constraints`);
  else if (constraintCount >= 2) add(1, `${constraintCount} constraints to satisfy together`);
  if (SCALE_WORDS.test(text) && words > 25) add(1, "Wording that implies a large scope");
  if (industry?.regulated) add(2, `${industry.label} work usually carries compliance duties`);
  const level = score >= 7 ? "complex" : score >= 3 ? "moderate" : "simple";
  return { level, signals: signals.slice(0, 8), score };
}

export function analyzeIntent(rawDescription: string): IntentAnalysis {
  const text = sanitizeInput(rawDescription);
  const cls = classify(text);
  const deliverables = detectDeliverables(text);
  const knownTopicsList = detectKnownTopics(text, deliverables);
  const known = new Set(knownTopicsList.map((k) => k.topic));
  const industry = detectIndustry(text);
  const missing = computeMissing(cls.primary, cls.secondary, known, industry);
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
  const cx = scoreComplexity(text, deliverables, cats, constraints.length, industry);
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
    complexity: cx.level,
    constraints: constraints.slice(0, 12),
    knownRequirements: requirements.slice(0, 12),
    knownTopics: knownTopicsList,
    missingInformation: missing,
    ambiguities: detectAmbiguities(text),
    contradictions: detectContradictions(text, deliverables.length),
    industry: industry ? industry.id : null,
    complexitySignals: cx.signals,
    dependencies: detectDependencies(text),
  };
}
