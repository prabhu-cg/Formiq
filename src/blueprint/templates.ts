import type { Blueprint, BlueprintTemplate, Category, DetailLevel, Priority, Source, Topic } from "@/schemas";
import { newId } from "@/utils/id";
import { blankBlueprint, mergeSeed } from "./seed";
import { reidentify } from "./edit";

/**
 * Curated starter templates. A template gives a head start (an idea to begin from, a skeleton blueprint and the
 * topics discovery should ask about first). It never replaces discovery: everything it adds is marked "inferred",
 * and the questions still run.
 */

interface Seed {
  id: string;
  title: string;
  category: Exclude<Category, "general">;
  premium?: boolean;
  tags: string[];
  idea: string;
  focus: Topic[];
  role?: string;
  audience?: string;
  tone?: string;
  structure?: string;
  outputFormat?: string;
  detail?: DetailLevel;
  must?: string[];
  should?: string[];
  constraints?: string[];
  exclusions?: string[];
  deliverables?: string[];
  tasks?: string[];
  approach?: string[];
  acceptance?: string[];
  success?: string[];
  assumptions?: string[];
}

const SEEDS: Seed[] = [
  /* ---- Business ---- */
  { id: "biz-plan", title: "One-page business plan", category: "business", tags: ["plan", "startup"], idea: "I need a one-page business plan for a new business I'm starting. I want to show it to a bank or a partner.", focus: ["audience", "outcome", "budget"], role: "a seasoned business strategist", outputFormat: "One-page plan with short headed sections", structure: "One page", must: ["Describe the customer problem and the solution", "State how the business makes money"], constraints: ["Keep it to one page"], exclusions: ["Invented market statistics"], deliverables: ["One-page business plan"], acceptance: ["A reader can state what the business sells, to whom and why they will pay"], success: ["The reader understands the opportunity in two minutes"] },
  { id: "biz-pitch", title: "Investor pitch narrative", category: "business", premium: true, tags: ["pitch", "investors"], idea: "Help me write the narrative for a 10 slide investor pitch for my company.", focus: ["stakeholders", "success_criteria", "risk"], role: "a startup advisor who has coached many pitches", audience: "Early-stage investors", outputFormat: "Slide-by-slide outline: title, key message, supporting points", detail: "detailed", must: ["Open with the problem", "Show traction using only figures I provide", "State the ask clearly"], should: ["Name the main risks and how they are handled"], constraints: ["10 slides", "No invented numbers"], deliverables: ["Slide-by-slide outline", "Speaker notes for each slide"], tasks: ["Draft the narrative arc", "Write each slide's key message", "Add speaker notes"], approach: ["State assumptions explicitly and flag any figure that needs a source"], acceptance: ["Each slide has one clear message", "Every number is one I supplied"], success: ["An investor can repeat the ask and why now"], assumptions: ["Standard seed-stage deck structure"] },
  /* ---- Design ---- */
  { id: "des-landing", title: "Landing page brief", category: "design", tags: ["web", "ux"], idea: "I need a design brief for a landing page for my product.", focus: ["audience", "outcome", "brand_voice"], role: "a senior product designer", outputFormat: "Design brief with goals, audience, page structure and visual direction", must: ["State the single action the page should drive", "Describe the page sections in order"], constraints: ["Must work on mobile"], exclusions: ["Stock-photo clichés"], deliverables: ["Page structure", "Visual direction", "Copy notes per section"], acceptance: ["A designer could start work from the brief alone"] },
  { id: "des-system", title: "Design system starter", category: "design", premium: true, tags: ["design system", "tokens"], idea: "Help me plan a small design system for my product: colours, type, spacing and core components.", focus: ["tech_stack", "platform", "examples"], role: "a design-systems lead", detail: "detailed", outputFormat: "Structured spec with tokens, rules and component list", must: ["Define colour roles, not just colours", "Specify a type scale and spacing scale", "List core components with their states"], should: ["Include accessibility contrast targets"], constraints: ["Light and dark themes"], deliverables: ["Token tables", "Component inventory", "Usage rules"], tasks: ["Define foundations", "List components and states", "Write usage rules"], acceptance: ["Every component lists hover, focus, disabled and error states", "Colour roles meet contrast requirements"], assumptions: ["WCAG AA is the accessibility target"] },
  /* ---- Development ---- */
  { id: "dev-feature", title: "Build a small feature", category: "development", tags: ["code", "feature"], idea: "I want to add a new feature to my app. Help me design and build it.", focus: ["tech_stack", "scope", "edge_cases"], role: "a senior software engineer", outputFormat: "Short design, then code, then how to test it", must: ["Explain the approach briefly before the code", "Handle errors explicitly"], constraints: ["Match the existing code style"], exclusions: ["New dependencies unless justified"], deliverables: ["Working code", "Tests", "Notes on trade-offs"], tasks: ["Clarify assumptions", "Outline the design", "Write the code", "Write tests"], acceptance: ["Existing behaviour is unchanged", "Edge cases have tests"] },
  { id: "dev-review", title: "Thorough code review", category: "development", premium: true, tags: ["review", "quality"], idea: "Review this code for correctness, security and maintainability.", focus: ["tech_stack", "risk", "success_criteria"], role: "a meticulous code reviewer", detail: "detailed", outputFormat: "Findings grouped by severity, each with location, problem and a suggested fix", must: ["Separate bugs from style suggestions", "Explain the failure scenario for every bug"], should: ["Note anything that needs a test"], constraints: ["Do not rewrite code that is fine"], exclusions: ["Praise padding", "Nitpicks the formatter would fix"], deliverables: ["Prioritised findings list", "Summary verdict"], acceptance: ["Every finding includes a concrete scenario or example"], success: ["I know exactly what to fix first"] },
  /* ---- Writing ---- */
  { id: "wri-email", title: "Important email", category: "writing", tags: ["email", "communication"], idea: "I need to write an important email and want it to land well.", focus: ["audience", "tone", "outcome"], role: "a clear, considerate professional writer", outputFormat: "Subject line plus email body", structure: "Short", must: ["State the purpose in the first two lines", "End with one clear next step"], exclusions: ["Jargon", "Filler phrases"], deliverables: ["Subject line", "Email body"], acceptance: ["The reader knows what is being asked within 10 seconds"] },
  { id: "wri-article", title: "Long-form article", category: "writing", premium: true, tags: ["article", "blog"], idea: "I want to write a well-structured article on a topic I know well.", focus: ["audience", "outcome", "examples"], role: "an experienced editor and feature writer", detail: "detailed", outputFormat: "Outline first, then the full draft with headings", structure: "800 to 1,200 words", must: ["Open with a concrete hook", "Use subheadings that tell the story on their own"], should: ["Include one example or anecdote per section"], exclusions: ["Clichés", "Unsupported claims"], deliverables: ["Outline", "Full draft", "Three headline options"], tasks: ["Propose an outline for approval", "Write the draft", "Offer headline options"], acceptance: ["Every section earns its place", "No claim without support I provided"] },
  /* ---- Research ---- */
  { id: "res-brief", title: "Research brief", category: "research", tags: ["research", "summary"], idea: "I need a clear overview of a topic so I can make a decision.", focus: ["scope", "outcome", "audience"], role: "a careful researcher who separates fact from opinion", outputFormat: "Summary, key findings, open questions", must: ["Say where evidence is weak or conflicting"], exclusions: ["Unsourced statistics"], deliverables: ["Short summary", "Key findings", "What remains uncertain"], acceptance: ["Findings are separated from opinion"] },
  { id: "res-compare", title: "Option comparison", category: "research", premium: true, tags: ["comparison", "decision"], idea: "Compare a few options and recommend one for my situation.", focus: ["success_criteria", "constraints", "budget"], role: "an analyst who gives balanced recommendations", detail: "detailed", outputFormat: "Comparison table, then a recommendation with reasons and caveats", must: ["Compare every option on the same criteria", "State the criteria and their weights up front"], should: ["Name what would change the recommendation"], deliverables: ["Criteria list", "Comparison table", "Recommendation"], tasks: ["Agree the criteria", "Score each option", "Recommend and explain"], acceptance: ["The recommendation follows from the table"], assumptions: ["All criteria weighted equally unless told otherwise"] },
  /* ---- Marketing ---- */
  { id: "mkt-post", title: "Social post", category: "marketing", tags: ["social", "copy"], idea: "I want a social media post that gets people to take one action.", focus: ["audience", "platform", "brand_voice"], role: "a marketing copywriter", outputFormat: "Three post options, each with a one-line hook", structure: "Short", must: ["Lead with the benefit to the reader", "Include one clear call to action"], exclusions: ["Hype words", "Hashtag stuffing"], deliverables: ["Three post options"], acceptance: ["The call to action is unmissable"] },
  { id: "mkt-campaign", title: "Launch campaign plan", category: "marketing", premium: true, tags: ["campaign", "launch"], idea: "Plan a launch campaign for a new product across a few channels.", focus: ["audience", "budget", "success_criteria"], role: "a marketing strategist", detail: "detailed", outputFormat: "Campaign plan: goal, audience, channels, timeline, messages, measures", must: ["Tie every channel to the goal", "Give each channel a message and a measure"], should: ["Propose a simple timeline"], constraints: ["Respect the stated budget"], exclusions: ["Channels the budget can't support"], deliverables: ["Campaign plan", "Message per channel", "Success measures"], tasks: ["Define the goal and audience", "Pick channels", "Draft messages", "Set measures"], acceptance: ["Every channel has an owner-agnostic measure"], assumptions: ["A four-week campaign window"] },
  /* ---- Education ---- */
  { id: "edu-lesson", title: "Lesson plan", category: "education", tags: ["lesson", "teaching"], idea: "I need a lesson plan for a class I'm teaching.", focus: ["audience", "expertise_level", "outcome"], role: "an experienced teacher and instructional designer", outputFormat: "Lesson plan with objectives, timed activities and a check for understanding", must: ["State measurable learning objectives", "Include a check for understanding"], deliverables: ["Lesson plan", "Materials list"], acceptance: ["Every activity maps to an objective"] },
  { id: "edu-course", title: "Course outline", category: "education", premium: true, tags: ["course", "curriculum"], idea: "Design a short course on a subject I know well.", focus: ["audience", "expertise_level", "success_criteria"], role: "a curriculum designer", detail: "detailed", outputFormat: "Course outline by module: goals, topics, activities, assessment", must: ["Sequence topics from simple to complex", "Define how learning is assessed"], should: ["Include one hands-on activity per module"], deliverables: ["Module-by-module outline", "Assessment plan"], tasks: ["Set course goals", "Sequence modules", "Design assessments"], acceptance: ["Each module has a measurable outcome"], assumptions: ["Self-paced delivery"] },
  /* ---- Productivity ---- */
  { id: "pro-week", title: "Weekly planning routine", category: "productivity", tags: ["planning", "routine"], idea: "Help me design a weekly planning routine that I'll actually keep.", focus: ["constraints", "scope", "background"], role: "a practical productivity coach", outputFormat: "A routine with times, steps and a short checklist", must: ["Keep each step small and specific"], constraints: ["Under 30 minutes a week"], exclusions: ["Apps I'd have to pay for"], deliverables: ["Weekly routine", "Checklist"], acceptance: ["Someone could follow it without further explanation"] },
  { id: "pro-meeting", title: "Meeting system", category: "productivity", premium: true, tags: ["meetings", "team"], idea: "Create an agenda and follow-up system so our meetings end with decisions.", focus: ["team_size", "stakeholders", "success_criteria"], role: "a facilitator who improves team meetings", detail: "detailed", outputFormat: "Agenda template, decision log format and follow-up message", must: ["Every agenda item states the decision needed", "Record owners and dates for actions"], constraints: ["30 minutes"], deliverables: ["Agenda template", "Decision log", "Follow-up message template"], tasks: ["Design the agenda", "Design the decision log", "Draft the follow-up"], acceptance: ["A meeting can end with no action left unowned"], assumptions: ["A recurring weekly meeting"] },
  /* ---- Creative ---- */
  { id: "cre-story", title: "Short story", category: "creative", tags: ["fiction", "story"], idea: "Write a short story with a strong ending.", focus: ["tone", "length", "examples"], role: "a skilled fiction writer", outputFormat: "A complete short story", structure: "About 1,000 words", must: ["Give the main character a clear want", "Land the ending on an image, not a summary"], exclusions: ["Clichéd openings"], deliverables: ["Complete short story"], acceptance: ["The ending feels earned"] },
  { id: "cre-world", title: "Character and world sheet", category: "creative", premium: true, tags: ["worldbuilding", "character"], idea: "Help me develop a character and the world they live in for a story.", focus: ["tone", "examples", "scope"], role: "a worldbuilding editor", detail: "detailed", outputFormat: "Character sheet and world overview with open questions", must: ["Give the character a contradiction", "Describe three rules of the world that create story pressure"], should: ["Suggest two story hooks"], exclusions: ["Generic chosen-one plots"], deliverables: ["Character sheet", "World overview", "Story hooks"], tasks: ["Build the character", "Define world rules", "Propose hooks"], acceptance: ["Each world rule creates a possible conflict"], assumptions: ["Prose fiction rather than a game setting"] },
];

function seedToBlueprint(s: Seed): Blueprint {
  const bp = blankBlueprint(s.title, s.category);
  const inf = (text: string, priority?: Priority) => ({ id: newId("bp"), text, source: "inferred" as Source, ...(priority ? { priority } : {}) });
  const f = (text?: string) => ({ text: text ?? "", source: "inferred" as Source });
  bp.execution.role = f(s.role ? `Act as ${s.role}.` : "");
  bp.context.audience = f(s.audience);
  bp.output.tone = f(s.tone);
  bp.output.structure = f(s.structure);
  bp.execution.outputFormat = f(s.outputFormat);
  bp.output.detailLevel = s.detail ?? "standard";
  bp.requirements.functional = [...(s.must ?? []).map((t) => inf(t, "must")), ...(s.should ?? []).map((t) => inf(t, "should"))];
  bp.requirements.constraints = (s.constraints ?? []).map((t) => inf(t));
  bp.requirements.exclusions = (s.exclusions ?? []).map((t) => inf(t));
  bp.execution.deliverables = (s.deliverables ?? []).map((t) => inf(t));
  bp.execution.tasks = (s.tasks ?? []).map((t) => inf(t));
  bp.execution.approach = (s.approach ?? []).map((t) => inf(t));
  bp.quality.acceptanceCriteria = (s.acceptance ?? []).map((t) => inf(t));
  bp.quality.successConditions = (s.success ?? []).map((t) => inf(t));
  bp.quality.assumptions = (s.assumptions ?? []).map((t) => ({ ...inf(t), source: "assumption" as Source }));
  return bp;
}

/** The built-in catalogue, as templates. Computed, never stored. */
export function curatedTemplates(): BlueprintTemplate[] {
  return SEEDS.map((s) => ({
    id: `tpl_${s.id}`,
    title: s.title,
    description: s.idea,
    category: s.category,
    tags: s.tags,
    premium: Boolean(s.premium),
    builtIn: true,
    idea: s.idea,
    blueprint: seedToBlueprint(s),
    focusTopics: s.focus,
    createdAt: "2026-12-01T00:00:00.000Z",
  }));
}

export const templateCategories = (): Category[] => [...new Set(SEEDS.map((s) => s.category))];

/** Snapshot the current blueprint as a reusable template. Approval state and project-specific text are not carried over. */
export function blueprintToTemplate(bp: Blueprint, meta: { title: string; idea: string; tags?: string[] }): Omit<BlueprintTemplate, "id" | "createdAt" | "builtIn" | "premium"> {
  const copy = reidentify(structuredClone(bp));
  copy.approved = false;
  delete copy.approvedAt;
  copy.dismissedConflicts = [];
  copy.revision = 1;
  return { title: meta.title, description: meta.idea, category: bp.overview.category, tags: meta.tags ?? [], idea: meta.idea, blueprint: copy, focusTopics: [] };
}

/** Apply a template to an existing blueprint. Never overwrites what is already there. */
export function applyTemplate(bp: Blueprint, tpl: BlueprintTemplate): Blueprint {
  return tpl.blueprint ? mergeSeed(bp, tpl.blueprint) : bp;
}

