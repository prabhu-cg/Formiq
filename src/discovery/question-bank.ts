import type { AnswerStatus, Category, Depth, Impact, IntentAnalysis, Question, Topic } from "@/schemas";

/**
 * Question templates per topic, with category-specific wording where it matters.
 * Used by the mock provider to produce a question plan; live providers return the same shape.
 * Ids are stable per topic (`q_<topic>`) so a question is never asked twice.
 */

interface Template {
  text: string | Partial<Record<Category, string>>;
  why: string;
  options?: string[] | Partial<Record<Category | "default", string[]>>;
  multiple?: boolean;
  suggested?: string;
  assume?: string;
  placeholder?: string;
}

const T: Record<Topic, Template> = {
  outcome: {
    text: {
      writing: "What should this piece achieve for the reader?",
      development: "What should the finished solution be able to do?",
      business: "What decision or result should this support?",
      marketing: "What is the goal — awareness, sign-ups, sales or something else?",
      education: "What should learners be able to do afterwards?",
      data: "What question should the analysis answer?",
      productivity: "What result do you want from this plan or system?",
    },
    why: "A clear outcome tells the AI what a good answer looks like.",
    placeholder: "e.g. Persuade readers to book a demo",
    assume: "Aim for the most useful, practical result for the stated task.",
  },
  audience: {
    text: {
      marketing: "Who is the target customer?",
      education: "Who are the learners?",
      design: "Who will use or see this?",
    },
    why: "Language, depth and examples change a lot depending on who it is for.",
    options: ["General public", "Customers or clients", "Colleagues or my team", "Executives or decision-makers", "Students or learners", "Technical specialists", "Just me"],
    multiple: true,
    assume: "A general, non-specialist audience.",
  },
  platform: {
    text: {
      development: "What kind of application or environment is this for?",
      productivity: "Which tools will you use for this?",
      marketing: "Which channel is this for?",
    },
    why: "Different platforms have different formats, limits and conventions.",
    options: {
      marketing: ["LinkedIn", "Instagram", "Email", "Website", "YouTube", "X / Twitter"],
      design: ["Web", "Mobile app", "Print", "Social media", "Presentation"],
      development: ["Web app", "Mobile app", "Backend / API", "Command-line / script", "Desktop"],
      productivity: ["Notion", "Excel / Google Sheets", "Slack", "Email", "Paper"],
      default: ["Email", "Website", "Document", "Presentation", "Social media"],
    },
    multiple: true,
    assume: "Platform-neutral output that can be adapted.",
  },
  format: {
    text: "What should the final deliverable be?",
    why: "The type of deliverable decides structure, length and what to include.",
    options: {
      writing: ["Article or blog post", "Email", "Report", "Script", "Social post", "Essay"],
      business: ["Plan or strategy document", "Presentation outline", "Report", "Email or memo", "Spreadsheet model"],
      development: ["Working code", "Design / architecture plan", "Code review", "Debugging help", "Tests"],
      research: ["Short summary", "Report with sources", "Comparison table", "Overview of the field"],
      data: ["Insights and findings", "SQL query", "Code", "Dashboard specification", "Chart recommendations"],
      marketing: ["Ad copy", "Social posts", "Email sequence", "Campaign plan", "Landing page copy"],
      education: ["Lesson plan", "Quiz", "Explanation", "Course outline", "Study guide"],
      creative: ["Short story", "Poem", "Script", "Character profile", "Song lyrics"],
      design: ["Design brief", "Wireframe description", "Brand guidelines", "Copy for a design"],
      default: ["Document", "List", "Table", "Step-by-step guide"],
    },
    assume: "A clearly structured document suited to the task.",
  },
  length: {
    text: "How long or detailed should it be?",
    why: "Length limits stop the answer being too thin or too bloated.",
    options: ["Very short (a few lines)", "Short (about a page)", "Medium", "Long and in-depth"],
    suggested: "Short (about a page)",
    assume: "A medium length, as short as possible while complete.",
  },
  tone: {
    text: { design: "What style or mood should it have?", creative: "What mood or voice should it have?" },
    why: "Tone shapes word choice throughout the result.",
    options: ["Professional", "Friendly and conversational", "Formal", "Persuasive", "Playful or witty", "Neutral and factual"],
    assume: "A clear, neutral and professional tone.",
  },
  language: {
    text: "Which language should the output be in?",
    why: "Confirms the output language so nothing is translated unexpectedly.",
    options: ["English", "Spanish", "French", "German", "Hindi"],
    suggested: "English",
    assume: "The same language as the description.",
  },
  constraints: {
    text: "Are there limits or must-haves — such as budget, deadline, word count or tools?",
    why: "Constraints rule out options that would not work for you.",
    placeholder: "e.g. Under 300 words, no paid tools",
    assume: "No limits beyond those already described.",
  },
  exclusions: {
    text: "Is there anything the result should avoid?",
    why: "Stating what to avoid is cheaper than fixing it afterwards.",
    options: ["Jargon", "Clichés and filler", "Mentioning competitors", "Technical detail", "Nothing in particular"],
    multiple: true,
    assume: "Avoid filler and unsupported claims.",
  },
  tech_stack: {
    text: "Which languages, frameworks or tools should be used?",
    why: "The tech stack determines the code, libraries and patterns used.",
    options: ["TypeScript / JavaScript", "Python", "Java / Kotlin", "Swift", "Go", "SQL", "No preference"],
    multiple: true,
    assume: "Widely used, well-supported tools, with the choice stated.",
  },
  scope: {
    text: {
      development: "Which features or steps must be included first, and what is out of scope?",
      research: "What exactly should the research cover, and what should it leave out?",
      education: "Which topics should be covered?",
    },
    why: "Boundaries keep the result right-sized.",
    placeholder: "In scope… / Out of scope…",
    assume: "Cover the core of the task only.",
  },
  examples: {
    text: "Do you have an example, reference or style to match?",
    why: "A reference communicates taste faster than adjectives.",
    placeholder: "Paste a link, a sample or describe it",
  },
  success_criteria: {
    text: "How will you judge whether the result is good?",
    why: "Defines what 'done' means so it can be checked.",
    options: ["Ready to use without edits", "Clear next steps", "Meets length or time limit", "Persuades readers to act", "Technically correct"],
    multiple: true,
    assume: "The result is complete, accurate and ready to use.",
  },
  expertise_level: {
    text: "What experience level is the audience?",
    why: "Sets how much to explain and which terms to use.",
    options: ["Beginner", "Intermediate", "Advanced", "Mixed"],
    assume: "Intermediate: explain key terms briefly.",
  },
  timeline: {
    text: "Is there a deadline or timeframe?",
    why: "Time limits change what is realistic to include.",
    placeholder: "e.g. Needed by Friday",
  },
  data_source: {
    text: "What data or source material will you provide?",
    why: "Working from your material avoids invented facts or numbers.",
    options: ["Spreadsheet or CSV", "Database", "Documents or text", "Survey results", "Public web sources", "None yet"],
    multiple: true,
  },
  edge_cases: {
    text: "Which unusual situations or failures must be handled?",
    why: "Edge cases are where most solutions break.",
    assume: "Handle invalid input and common failures gracefully.",
  },
  compliance: {
    text: "Are there rules, standards or regulations this has to follow?",
    why: "Regulated topics need the right cautions built in from the start.",
    options: ["GDPR / privacy law", "Healthcare privacy rules", "Financial regulation", "Accessibility standards", "Company policy", "None that I know of"],
    multiple: true,
    assume: "General good practice, with a reminder to check any rules that apply.",
  },
  jurisdiction: {
    text: "Which country or region does this apply to?",
    why: "Law, tax and norms differ by place.",
    options: ["United States", "United Kingdom", "European Union", "India", "Canada", "Australia", "Worldwide"],
    assume: "No specific region; avoid statements that depend on local law.",
  },
  integration: {
    text: "Does it need to work with existing tools, APIs or services?",
    why: "Existing systems decide what is possible and how it should be built.",
    placeholder: "e.g. Stripe for payments, an existing Postgres database",
    assume: "Stand-alone, with clearly defined places where integrations could be added.",
  },
  budget: {
    text: "Is there a budget or cost limit to respect?",
    why: "Money limits decide which options are realistic.",
    options: ["Very small or none", "Modest", "Flexible", "Not a concern"],
    assume: "Prefer low-cost options and say where money would change the answer.",
  },
  stakeholders: {
    text: "Who needs to be convinced or kept informed?",
    why: "People with the final say shape the tone and the evidence needed.",
    options: ["My manager", "Leadership team", "Clients or customers", "Investors", "A technical team", "Nobody else"],
    multiple: true,
    assume: "A single reader who wants the key points first.",
  },
  brand_voice: {
    text: "Whose voice should this be written in?",
    why: "A consistent voice is what makes copy sound like you rather than generic.",
    options: ["Me personally", "My company or brand", "A neutral voice"],
    placeholder: "Or describe the voice in a few words",
    assume: "A neutral, professional voice.",
  },
  risk: {
    text: "What could go wrong, or what must be avoided at all costs?",
    why: "Naming the worst case up front keeps it from being glossed over.",
    placeholder: "e.g. Must not sound like a hard sell",
    assume: "Flag material risks briefly rather than ignoring them.",
  },
  team_size: {
    text: "How big is the team that will use or maintain this?",
    why: "A solo effort and a team of ten need different amounts of structure.",
    options: ["Just me", "2 to 5 people", "6 to 20 people", "More than 20"],
    assume: "A small team, keeping process light.",
  },
  background: {
    text: "What is the current situation or background?",
    why: "Context helps the AI avoid generic advice.",
    placeholder: "A sentence or two is plenty",
  },
};

const IMPACT_SCORE: Record<Impact, number> = { critical: 9.5, high: 7.5, medium: 5, low: 2.5 };
const IMPACT_MIN_DEPTH: Record<Impact, Depth> = { critical: "quick", high: "balanced", medium: "balanced", low: "thorough" };

/** Topics worth asking about in deeper discovery even when the category does not list them. */
export const DEEPENING_TOPICS: Topic[] = ["success_criteria", "exclusions", "constraints", "examples", "background", "edge_cases", "timeline", "scope"];

function pick<V>(m: V | Partial<Record<Category | "default", V>> | undefined, category: Category): V | undefined {
  if (m === undefined) return undefined;
  if (typeof m === "object" && !Array.isArray(m)) {
    const rec = m as Partial<Record<Category | "default", V>>;
    return rec[category] ?? rec.default;
  }
  return m as V;
}

export function createQuestion(topic: Topic, category: Category, impact: Impact, signals: { relevance?: number; confidence?: number } = {}): Question {
  const t = T[topic];
  const text = typeof t.text === "string" ? t.text : (t.text[category] ?? DEFAULT_TEXT[topic]);
  const options = pick<string[]>(t.options as never, category) ?? [];
  return {
    id: `q_${topic}`,
    topic,
    text,
    why: t.why,
    options: options.slice(0, 8).map((label, i) => ({ id: `${topic}_${i + 1}`, label })),
    multiple: t.multiple ?? false,
    suggestedAnswer: t.suggested,
    defaultAssumption: t.assume,
    placeholder: t.placeholder,
    impact: IMPACT_SCORE[impact],
    impactLevel: impact,
    minDepth: IMPACT_MIN_DEPTH[impact],
    relevance: signals.relevance ?? 1,
    confidence: signals.confidence ?? 0.9,
  };
}

const DEFAULT_TEXT: Record<Topic, string> = Object.fromEntries(
  (Object.keys(T) as Topic[]).map((k) => [k, typeof T[k].text === "string" ? (T[k].text as string) : ((T[k].text as Record<string, string>).general ?? firstString(T[k].text))]),
) as Record<Topic, string>;

function firstString(v: string | Partial<Record<Category, string>>): string {
  if (typeof v === "string") return v;
  return Object.values(v)[0] ?? "";
}

// Fall back to a neutral wording where a category-specific one is not defined.
Object.assign(DEFAULT_TEXT, {
  outcome: "What outcome are you hoping for?",
  audience: "Who is this for?",
  platform: "Where will this be used or published?",
  tone: "What tone should it have?",
  scope: "What should be in scope, and what should be left out?",
});

export interface PlanInput {
  intent: IntentAnalysis;
  alreadyAsked: { topic: Topic; text: string }[];
  count: number;
}

/**
 * Pick the next batch of questions: unresolved missing topics first (by impact),
 * then deepening topics. Never repeats a topic that was already asked or is explicitly known.
 */
export function planQuestions({ intent, alreadyAsked, count }: PlanInput): Question[] {
  const asked = new Set(alreadyAsked.map((a) => a.topic));
  const explicit = new Set(intent.knownTopics.filter((k) => k.provenance === "explicit").map((k) => k.topic));
  const out: Question[] = [];
  const used = new Set<Topic>();
  const push = (topic: Topic, impact: Impact, signals: { relevance?: number; confidence?: number }) => {
    if (out.length >= count || asked.has(topic) || explicit.has(topic) || used.has(topic)) return;
    used.add(topic);
    out.push(createQuestion(topic, intent.primaryCategory, impact, signals));
  };
  // Topics the analysis found missing: highly relevant, and we are confident they are genuinely missing.
  for (const m of intent.missingInformation) push(m.topic, m.impact, { relevance: 1, confidence: 0.9 });
  // Deepening topics are generic, so they start less relevant and less certain.
  if (out.length < count) for (const topic of DEEPENING_TOPICS) push(topic, "low", { relevance: 0.6, confidence: 0.6 });
  return out;
}

/**
 * What an answer changes in the finished prompt, per topic. Used to answer "why does this matter?" without
 * calling an AI: the explanation is deterministic, free and always consistent with how the blueprint is built.
 */
export const TOPIC_EFFECT: Record<Topic, string> = {
  outcome: "It becomes the success condition in your prompt, so the AI knows what a good answer achieves.",
  audience: "It sets the vocabulary, depth and examples, and appears in the Context part of the prompt.",
  platform: "It sets the format and length conventions the AI should follow for where this will be used.",
  format: "It becomes the deliverable and output format, which decide the structure of the whole answer.",
  length: "It becomes a length limit in the output format, so the answer is neither thin nor bloated.",
  tone: "It sets the voice for everything the AI writes.",
  language: "It fixes the output language so nothing is translated unexpectedly.",
  constraints: "Each limit becomes a hard constraint in the prompt that the answer must respect.",
  exclusions: "Each item becomes an explicit 'avoid' line, which is far cheaper than fixing it afterwards.",
  tech_stack: "It decides the languages, libraries and patterns any code will use.",
  scope: "It draws the boundary of the work so the answer is right-sized.",
  examples: "A reference lets the AI match style and structure instead of guessing.",
  success_criteria: "It becomes an acceptance criterion you can check the result against.",
  expertise_level: "It sets how much to explain and which terms to use.",
  timeline: "It becomes a constraint that limits what is realistic to include.",
  data_source: "It tells the AI to work from your material instead of inventing facts or numbers.",
  edge_cases: "Each case becomes an acceptance check, so unusual situations are handled on purpose.",
  background: "It gives the AI the situation, so advice is specific rather than generic.",
  compliance: "It adds the cautions and disclaimers regulated topics need.",
  jurisdiction: "It stops the AI from assuming the wrong country's rules or conventions.",
  integration: "It tells the AI which existing systems the result has to fit into.",
  budget: "It makes the AI prefer options that fit your spending limits.",
  stakeholders: "It sets who the writing is aimed at and what evidence they will expect.",
  brand_voice: "It keeps the writing in one consistent voice.",
  risk: "It makes the AI treat the worst case as a requirement, not an afterthought.",
  team_size: "It scales how much process and structure the answer assumes.",
};

const IMPACT_PHRASE: Record<Impact, string> = {
  critical: "Critical: the result is much weaker without it.",
  high: "High impact: it noticeably changes the result.",
  medium: "Moderate impact: it improves the result.",
  low: "Small impact: nice to have.",
};

export interface QuestionExplanation {
  why: string;
  effect: string;
  importance: string;
  ifSkipped: string;
  ifUnknown: string;
  /** Present when this question was added because of an earlier answer. */
  followUp?: string;
}

export function explainQuestion(q: Question): QuestionExplanation {
  const important = q.impactLevel === "critical" || q.impactLevel === "high";
  return {
    why: q.explanation ?? q.why,
    effect: TOPIC_EFFECT[q.topic],
    importance: IMPACT_PHRASE[q.impactLevel],
    ifSkipped: important ? "It's left out of the prompt and listed as an open question, so the AI may ask you about it." : "It's simply left out of the prompt.",
    ifUnknown: q.defaultAssumption ? `Formiq assumes: "${q.defaultAssumption}" and marks it Assumed so you can change it.` : "A sensible default is used and marked Assumed.",
    followUp: q.conditionalOn?.reason,
  };
}

/* ---------- conditional follow-up questions ---------- */

export interface FollowUpRule {
  id: string;
  /** Fires when the question about `topic` was answered (or marked unknown) and, if given, the answer matches. */
  when: { topic: Topic; status?: AnswerStatus; matches?: RegExp };
  ask: { topic: Topic; impact: Impact; text: string; why: string; options?: string[]; multiple?: boolean; placeholder?: string; reason: string };
}

export const FOLLOW_UPS: FollowUpRule[] = [
  { id: "social-voice", when: { topic: "platform", matches: /linkedin|instagram|twitter|\bx\b|tiktok|facebook|youtube/i }, ask: { topic: "brand_voice", impact: "medium", text: "Is this for a personal profile or for a company or brand page?", why: "Personal and company posts sound very different.", options: ["Personal profile", "Company or brand page", "Both"], reason: "You picked a social platform." } },
  { id: "learners-level", when: { topic: "audience", matches: /student|learner|pupil|child|kids?|beginner/i }, ask: { topic: "expertise_level", impact: "high", text: "What level are the learners?", why: "Content for beginners and advanced learners is built differently.", options: ["Beginner", "Intermediate", "Advanced", "Mixed"], reason: "Your audience includes learners." } },
  { id: "unsure-audience", when: { topic: "audience", status: "unknown" }, ask: { topic: "expertise_level", impact: "medium", text: "If you're not sure who it's for, how technical should it be?", why: "Without a known audience, the level of detail is the safest thing to pin down.", options: ["Plain language", "Some technical terms", "Fully technical"], reason: "You weren't sure about the audience." } },
  { id: "leaders-decision", when: { topic: "audience", matches: /executive|decision|leader|board|manager/i }, ask: { topic: "success_criteria", impact: "high", text: "What decision should they be able to make after reading this?", why: "Decision-makers want a clear recommendation, not just information.", placeholder: "e.g. Approve the pilot budget", reason: "Your audience includes decision-makers." } },
  { id: "web-integration", when: { topic: "tech_stack", matches: /typescript|javascript|react|next|node|vue|angular|python|django|flask|java|go\b|ruby|php/i }, ask: { topic: "integration", impact: "medium", text: "Does it need to connect to existing APIs, databases or services?", why: "Existing systems decide how the new code is structured.", placeholder: "e.g. An existing Postgres database and Stripe", reason: "You chose a programming stack." } },
  { id: "conversion-metric", when: { topic: "outcome", matches: /sell|convert|conversion|sign.?up|book|buy|subscribe|donat|lead/i }, ask: { topic: "success_criteria", impact: "high", text: "What number or signal would tell you it worked?", why: "A measurable target keeps the writing focused on the result.", placeholder: "e.g. 50 sign-ups this month", reason: "Your goal involves getting people to act." } },
  { id: "deadline-timeline", when: { topic: "constraints", matches: /deadline|by (?:monday|tuesday|wednesday|thursday|friday|tomorrow|next|end of)|urgent|asap|launch/i }, ask: { topic: "timeline", impact: "medium", text: "When exactly does it have to be ready?", why: "A hard date changes what's realistic to include.", reason: "You mentioned a deadline." } },
  { id: "report-length", when: { topic: "format", matches: /report|plan|strategy|proposal|presentation|whitepaper|article/i }, ask: { topic: "length", impact: "medium", text: "Roughly how long should it be?", why: "Longer documents need a different structure from a one-pager.", options: ["One page", "A few pages", "Long and detailed"], reason: "You asked for a longer document type." } },
  { id: "data-tooling", when: { topic: "data_source", matches: /csv|spreadsheet|excel|database|sql|json/i }, ask: { topic: "tech_stack", impact: "medium", text: "Which tool should be used to analyse it?", why: "The method differs between a spreadsheet, SQL and code.", options: ["Excel / Google Sheets", "SQL", "Python", "No preference"], reason: "You have structured data to work with." } },
];
