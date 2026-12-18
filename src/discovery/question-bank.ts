import type { Category, Depth, Impact, IntentAnalysis, Question, Topic } from "@/schemas";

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

export function createQuestion(topic: Topic, category: Category, impact: Impact): Question {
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
  const push = (topic: Topic, impact: Impact) => {
    if (out.length >= count || asked.has(topic) || explicit.has(topic) || used.has(topic)) return;
    used.add(topic);
    out.push(createQuestion(topic, intent.primaryCategory, impact));
  };
  for (const m of intent.missingInformation) push(m.topic, m.impact);
  if (out.length < count) for (const topic of DEEPENING_TOPICS) push(topic, "low");
  return out;
}
