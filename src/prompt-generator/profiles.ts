import type { Feature } from "@/entitlements/plans";

/**
 * Target profiles describe HOW a prompt is laid out for a kind of tool. They are data, not code paths: the core
 * composer never mentions a specific model. Add a target by calling `registerProfile`; nothing else changes.
 *
 * Profiles describe layout conventions only. Formiq makes no claim about how any particular model, assistant or
 * builder performs with them, and the labels here say so.
 */

export type SectionId =
  | "role" | "objective" | "context" | "requirements" | "constraints" | "instructions"
  | "deliverables" | "output_format" | "acceptance" | "assumptions" | "extensions" | "clarification";

export type Renderer = "plain" | "markdown" | "xml" | "labelled";
export type ProfileGroup = "general" | "chat" | "coding" | "builder";

export interface TargetProfile {
  id: string;
  label: string;
  group: ProfileGroup;
  /** One honest sentence about the layout. Never a performance claim. */
  description: string;
  renderer: Renderer;
  titles: Record<SectionId, string>;
  /** Section order. Anything not listed is appended in the blueprint's own order. */
  order?: SectionId[];
  /** Sections rendered as "- [ ] ..." checklists. */
  checklist?: SectionId[];
  /** How the role line reads. */
  roleStyle: "you-are" | "working-style" | "persona";
  /** Wording of the "if something is missing" rule. */
  clarification: "ask" | "codebase" | "brief";
  /** Requires this plan feature (e.g. model_advanced). */
  requires?: Feature;
}

const base = (o: Partial<Record<SectionId, string>>): Record<SectionId, string> => ({
  role: "Role", objective: "Objective", context: "Context", requirements: "Requirements", constraints: "Constraints", instructions: "Instructions",
  deliverables: "Deliverables", output_format: "Output format", acceptance: "Acceptance criteria", assumptions: "Working assumptions", extensions: "Considerations", clarification: "If information is missing", ...o,
});

const upper = (t: Record<SectionId, string>): Record<SectionId, string> => Object.fromEntries(Object.entries(t).map(([k, v]) => [k, v.toUpperCase()])) as Record<SectionId, string>;

const PROFILES = new Map<string, TargetProfile>();

export function registerProfile(p: TargetProfile): void {
  PROFILES.set(p.id, p);
  TARGET_LABELS[p.id] = p.label;
  TARGET_NOTES[p.id] = p.description;
}

/** Live lookups used across the UI. They are kept in sync by registerProfile. */
export const TARGET_LABELS: Record<string, string> = {};
export const TARGET_NOTES: Record<string, string> = {};

export const FALLBACK_PROFILE = "general";
export const getProfile = (id: string): TargetProfile => PROFILES.get(id) ?? PROFILES.get(FALLBACK_PROFILE)!;
export const isKnownProfile = (id: string): boolean => PROFILES.has(id);
export const listProfiles = (): TargetProfile[] => [...PROFILES.values()];

registerProfile({
  id: "general", label: "General AI prompt", group: "general", renderer: "plain", roleStyle: "you-are", clarification: "ask",
  description: "Plain headings that work in any chat assistant.",
  titles: upper(base({ assumptions: "Working assumptions", clarification: "If information is missing" })),
});
registerProfile({
  id: "chatgpt", label: "ChatGPT-ready", group: "chat", renderer: "markdown", roleStyle: "you-are", clarification: "ask",
  description: "Markdown headings and lists, a common convention for ChatGPT.",
  titles: base({}),
});
registerProfile({
  id: "claude", label: "Claude-ready", group: "chat", renderer: "xml", roleStyle: "you-are", clarification: "ask",
  description: "XML-style tags, which Anthropic's prompting guidance recommends for separating sections.",
  titles: base({ role: "role", objective: "objective", context: "context", requirements: "requirements", constraints: "constraints", instructions: "instructions", deliverables: "deliverables", output_format: "output_format", acceptance: "acceptance_criteria", assumptions: "assumptions", extensions: "considerations", clarification: "clarification_rules" }),
});
registerProfile({
  id: "gemini", label: "Gemini-ready", group: "chat", renderer: "labelled", roleStyle: "persona", clarification: "ask",
  description: "Persona, task, context and format labels, following Google's prompting guidance.",
  titles: base({ role: "Persona", objective: "Task", instructions: "Steps", output_format: "Format", acceptance: "Success criteria", assumptions: "Assumptions", clarification: "If unclear" }),
});
registerProfile({
  id: "coding", label: "Coding assistant", group: "coding", renderer: "markdown", roleStyle: "working-style", clarification: "codebase", requires: "model_advanced",
  description: "Task first, then stack, constraints and testable acceptance checks as a checklist. A layout for tools that work on code; no assumption is made about any specific product.",
  titles: base({ role: "Working style", objective: "Task", context: "Context and stack", requirements: "Requirements", constraints: "Constraints and limits", instructions: "Implementation steps", deliverables: "Deliverables", output_format: "Response format", acceptance: "Acceptance checks", assumptions: "Assumptions to confirm", extensions: "Domain considerations", clarification: "Before you change anything" }),
  order: ["objective", "context", "requirements", "constraints", "instructions", "acceptance", "deliverables", "output_format", "extensions", "assumptions", "role", "clarification"],
  checklist: ["acceptance"],
});
registerProfile({
  id: "website-builder", label: "AI website builder", group: "builder", renderer: "markdown", roleStyle: "working-style", clarification: "brief", requires: "model_advanced",
  description: "A site brief: goal, audience, brand, pages and sections, features and content. A layout for tools that generate sites; no assumption is made about any specific product.",
  titles: base({ role: "Builder approach", objective: "Goal of the site", context: "Audience and brand", requirements: "Features and behaviour", constraints: "Design and technical constraints", instructions: "Build steps", deliverables: "Pages and sections", output_format: "Output", acceptance: "Done when", assumptions: "Assumed defaults", extensions: "Industry notes", clarification: "If the brief is unclear" }),
  order: ["objective", "context", "deliverables", "requirements", "constraints", "output_format", "instructions", "acceptance", "extensions", "assumptions", "role", "clarification"],
});
