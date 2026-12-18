import type { Blueprint, DetailLevel, SectionKey, TargetFormat } from "@/schemas";
import { normalizeForCompare } from "@/utils/text";

/**
 * Deterministic prompt composition from an approved blueprint.
 * Only content present in the blueprint is used; empty sections are omitted and
 * near-duplicate lines are dropped so the prompt stays tight and non-repetitive.
 */

type Kind = "text" | "bullets" | "numbered";
type SectionId =
  | "role" | "objective" | "context" | "requirements" | "constraints" | "instructions"
  | "deliverables" | "output_format" | "acceptance" | "assumptions" | "clarification";

interface Section {
  id: SectionId;
  kind: Kind;
  lines: string[];
}

export const TARGET_LABELS: Record<TargetFormat, string> = {
  general: "General AI prompt",
  chatgpt: "ChatGPT-ready",
  claude: "Claude-ready",
  gemini: "Gemini-ready",
};

export const TARGET_NOTES: Record<TargetFormat, string> = {
  general: "Plain headings that work in any chat assistant.",
  chatgpt: "Markdown headings and lists, a common convention for ChatGPT.",
  claude: "XML-style tags, which Anthropic's prompting guidance recommends for separating sections.",
  gemini: "Persona, task, context and format labels, following Google's prompting guidance.",
};

const TITLES: Record<TargetFormat, Record<SectionId, string>> = {
  general: { role: "ROLE", objective: "OBJECTIVE", context: "CONTEXT", requirements: "REQUIREMENTS", constraints: "CONSTRAINTS", instructions: "INSTRUCTIONS", deliverables: "DELIVERABLES", output_format: "OUTPUT FORMAT", acceptance: "ACCEPTANCE CRITERIA", assumptions: "WORKING ASSUMPTIONS", clarification: "IF INFORMATION IS MISSING" },
  chatgpt: { role: "Role", objective: "Objective", context: "Context", requirements: "Requirements", constraints: "Constraints", instructions: "Instructions", deliverables: "Deliverables", output_format: "Output format", acceptance: "Acceptance criteria", assumptions: "Working assumptions", clarification: "If information is missing" },
  claude: { role: "role", objective: "objective", context: "context", requirements: "requirements", constraints: "constraints", instructions: "instructions", deliverables: "deliverables", output_format: "output_format", acceptance: "acceptance_criteria", assumptions: "assumptions", clarification: "clarification_rules" },
  gemini: { role: "Persona", objective: "Task", context: "Context", requirements: "Requirements", constraints: "Constraints", instructions: "Steps", deliverables: "Deliverables", output_format: "Format", acceptance: "Success criteria", assumptions: "Assumptions", clarification: "If unclear" },
};

const GROUP_FOR_SECTION: Record<SectionKey, SectionId[]> = {
  overview: [],
  context: ["context"],
  requirements: ["requirements", "constraints"],
  execution: ["instructions", "deliverables"],
  quality: ["acceptance", "assumptions"],
  output: ["output_format"],
};

const DETAIL_LINE: Record<DetailLevel, string | null> = {
  concise: "Level of detail: concise. Include only what is needed.",
  standard: null,
  detailed: "Level of detail: detailed. Be thorough and explain reasoning where it helps.",
};

export function roleSentence(text: string): string {
  const t = text.trim();
  if (!t) return "";
  const s = t.replace(/^act as\b/i, "You are").replace(/^you are\b/i, "You are");
  return /[.!?]$/.test(s) ? s : `${s}.`;
}

function labelled(label: string, text: string): string {
  return text.trim() ? `${label}: ${text.trim()}` : "";
}

export function buildSections(bp: Blueprint, detail: DetailLevel = bp.output.detailLevel): Section[] {
  const seen = new Set<string>();
  const clean = (lines: string[]): string[] => {
    const out: string[] = [];
    for (const raw of lines) {
      const l = raw.trim();
      if (!l) continue;
      const key = normalizeForCompare(l);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      out.push(l);
    }
    return out;
  };
  const items = (list: { text: string }[]) => list.map((i) => i.text);
  const concise = detail === "concise";

  const objective = bp.execution.objective.text.trim() || bp.overview.objective.text.trim();
  const sections: Record<SectionId, Section> = {
    role: { id: "role", kind: "text", lines: clean([roleSentence(bp.execution.role.text)]) },
    objective: { id: "objective", kind: "text", lines: clean([objective]) },
    context: {
      id: "context",
      kind: "bullets",
      lines: clean([
        labelled("Background", bp.overview.background.text),
        labelled("Current situation", bp.context.existingSituation.text),
        labelled("Audience", bp.context.audience.text),
        labelled("Platform or environment", bp.context.environment.text),
        ...(concise ? [] : items(bp.context.references).map((r) => `Reference: ${r}`)),
      ]),
    },
    requirements: {
      id: "requirements",
      kind: "bullets",
      lines: clean([...items(bp.requirements.functional), ...items(bp.requirements.nonFunctional), ...items(bp.requirements.preferences)]),
    },
    constraints: {
      id: "constraints",
      kind: "bullets",
      lines: clean([...items(bp.requirements.constraints), ...items(bp.requirements.exclusions).map((e) => (/^(do not|don'?t|avoid|never|without|no\b)/i.test(e) ? e : `Avoid: ${e}`))]),
    },
    instructions: {
      id: "instructions",
      kind: "numbered",
      lines: clean([...(concise ? [] : items(bp.execution.approach)), ...items(bp.execution.tasks)]),
    },
    deliverables: { id: "deliverables", kind: "bullets", lines: clean(items(bp.execution.deliverables)) },
    output_format: {
      id: "output_format",
      kind: "bullets",
      lines: clean([
        labelled("Format", bp.execution.outputFormat.text),
        bp.output.structure.text.trim(),
        labelled("Tone", bp.output.tone.text),
        labelled("Language", bp.output.language.text),
        DETAIL_LINE[detail] ?? "",
      ]),
    },
    acceptance: {
      id: "acceptance",
      kind: "bullets",
      lines: clean([...items(bp.quality.acceptanceCriteria), ...items(bp.quality.successConditions).map((s) => `Success: ${s}`)]),
    },
    assumptions: { id: "assumptions", kind: "bullets", lines: clean(items(bp.quality.assumptions)) },
    clarification: { id: "clarification", kind: "bullets", lines: [] },
  };

  const open = items(bp.quality.openQuestions);
  sections.clarification.lines = open.length
    ? [
        "Before starting, ask the user to confirm these open points, one at a time:",
        ...open.map((o) => `  ${o}`),
        "If the user cannot answer, continue using the working assumptions and say which ones you relied on.",
      ]
    : ["If a requirement is unclear or information needed to meet the acceptance criteria is missing, ask a short clarifying question before proceeding. Do not invent details."];

  const order: SectionId[] = ["role", "objective"];
  for (const key of bp.sectionOrder) order.push(...GROUP_FOR_SECTION[key]);
  order.push("clarification");
  return order.map((id) => sections[id]).filter((s) => s.lines.length > 0);
}

function renderLines(s: Section): string {
  if (s.kind === "text") return s.lines.join("\n");
  if (s.kind === "numbered") return s.lines.map((l, i) => `${i + 1}. ${l}`).join("\n");
  return s.lines.map((l) => (/^\s{2}/.test(l) ? `  - ${l.trim()}` : l.endsWith(":") ? l : `- ${l}`)).join("\n");
}

export function composePrompt(bp: Blueprint, target: TargetFormat, detail: DetailLevel = bp.output.detailLevel): string {
  const sections = buildSections(bp, detail);
  const titles = TITLES[target];
  const blocks = sections.map((s) => {
    const body = renderLines(s);
    switch (target) {
      case "claude":
        return `<${titles[s.id]}>\n${body}\n</${titles[s.id]}>`;
      case "chatgpt":
        return `## ${titles[s.id]}\n${body}`;
      case "gemini":
        return `**${titles[s.id]}**\n${body}`;
      default:
        return `${titles[s.id]}\n${body}`;
    }
  });
  return blocks.join("\n\n").trim();
}
