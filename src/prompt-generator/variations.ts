import type { VariationKind } from "@/schemas";
import type { DetailLevel } from "@/schemas";
import type { SectionId } from "./profiles";

/**
 * A variation is a STRUCTURAL transformation of the approved blueprint, not a rewording: it changes which
 * sections appear, in what order, how requirements are labelled, and which instructions are added. Every added
 * instruction is declared here so comparisons can list it honestly.
 */
export interface VariationSpec {
  id: VariationKind;
  label: string;
  /** When to reach for it. */
  useCase: string;
  /** One sentence on what is structurally different. */
  summary: string;
  style?: DetailLevel;
  drop?: SectionId[];
  /** Keep only requirements at or above this priority (items with no priority are always kept). */
  minPriority?: "must" | "should";
  /** Number requirements R1, R2… and acceptance checks AC1, AC2… */
  traceable?: boolean;
  /** Put non-functional requirements first. */
  nonFunctionalFirst?: boolean;
  orderTasks?: boolean;
  limitAcceptance?: number;
  titles?: Partial<Record<SectionId, string>>;
  order?: SectionId[];
  /** Instructions this variation adds that are not in the blueprint. */
  add?: Partial<Record<SectionId, string[]>>;
}

export const VARIATIONS: Record<VariationKind, VariationSpec> = {
  concise: {
    id: "concise", label: "Concise", style: "concise",
    useCase: "A quick, direct answer when the context is simple.",
    summary: "Keeps only Must and Should requirements, drops approach, references and long acceptance lists.",
    drop: ["assumptions"], minPriority: "should", limitAcceptance: 3,
  },
  detailed: {
    id: "detailed", label: "Detailed", style: "detailed",
    useCase: "When you want the AI to be thorough and show its reasoning.",
    summary: "Keeps everything, shows priorities and dependencies, and asks for reasoning on non-obvious choices.",
    add: { output_format: ["Explain the reasoning behind any non-obvious choice."] },
  },
  technical: {
    id: "technical", label: "Technical", style: "detailed",
    useCase: "Specs, code and analysis where you need traceability back to each requirement.",
    summary: "Numbers requirements and acceptance checks, puts quality needs first, and asks the answer to reference them.",
    traceable: true, nonFunctionalFirst: true, titles: { requirements: "Requirements (numbered)", acceptance: "Acceptance checks (numbered)" },
    add: { instructions: ["Reference requirement numbers (R1, R2…) in your answer.", "State clearly which requirements you could not meet and why."] },
  },
  creative: {
    id: "creative", label: "Creative", style: "standard",
    useCase: "Brainstorming, writing and design exploration, where range matters more than precision.",
    summary: "Leads with the goal, audience and tone, relabels requirements as guidance and constraints as boundaries, and asks for options first.",
    drop: ["assumptions"], titles: { requirements: "Guidance", constraints: "Boundaries" },
    order: ["objective", "context", "output_format", "requirements", "constraints", "instructions", "deliverables", "extensions", "acceptance", "role", "clarification"],
    add: { instructions: ["Offer two distinct directions in a sentence each, then develop the stronger one.", "Prefer specific, unexpected details over generic ones."] },
  },
  execution: {
    id: "execution", label: "Execution-focused", style: "standard",
    useCase: "When you want the AI to simply do the work in order, with no back-and-forth.",
    summary: "Orders the steps by their dependencies, leads with the steps and deliverables, and tells the AI to proceed rather than ask.",
    orderTasks: true, drop: ["assumptions"],
    order: ["objective", "instructions", "deliverables", "constraints", "requirements", "acceptance", "output_format", "extensions", "role", "clarification"],
    add: { instructions: ["Work through the steps in order and confirm each is done.", "Only ask a question if you cannot continue without the answer; otherwise proceed with a stated assumption."] },
  },
};

export const VARIATION_ORDER: VariationKind[] = ["concise", "detailed", "technical", "creative", "execution"];
