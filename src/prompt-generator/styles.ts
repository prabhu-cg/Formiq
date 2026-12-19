import type { DetailLevel } from "@/schemas";

/** Output styles. "standard" is stored for V1.0 compatibility and shown to users as "Balanced". */
export interface StyleSpec {
  id: DetailLevel;
  label: string;
  hint: string;
  /** Line added to the output-format section. */
  line: string | null;
  approach: boolean;
  references: boolean;
  /** Drop "could" priority items. */
  dropCould: boolean;
  /** Add reasoning scaffolding (restate, state assumptions, self-check). */
  scaffold: boolean;
}

export const STYLES: Record<DetailLevel, StyleSpec> = {
  concise: { id: "concise", label: "Concise", hint: "Only what is needed", line: "Level of detail: concise. Include only what is needed.", approach: false, references: false, dropCould: true, scaffold: false },
  standard: { id: "standard", label: "Balanced", hint: "Everything you decided, no extras", line: null, approach: true, references: true, dropCould: false, scaffold: false },
  detailed: { id: "detailed", label: "Detailed", hint: "Thorough, with reasoning", line: "Level of detail: detailed. Be thorough and explain reasoning where it helps.", approach: true, references: true, dropCould: false, scaffold: false },
  comprehensive: { id: "comprehensive", label: "Comprehensive", hint: "Detailed, plus restate, assume and self-check", line: "Level of detail: comprehensive. Cover every requirement and acceptance criterion explicitly.", approach: true, references: true, dropCould: false, scaffold: true },
};

export const STYLE_ORDER: DetailLevel[] = ["concise", "standard", "detailed", "comprehensive"];
export const styleLabel = (d: DetailLevel) => STYLES[d].label;
