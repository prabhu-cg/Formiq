import type { Blueprint, BlueprintItem, DetailLevel, Priority, SectionKey, TargetFormat, VariationKind } from "@/schemas";
import { normalizeForCompare, truncate } from "@/utils/text";
import { orderByDependencies, PRIORITY_LABEL, PRIORITY_RANK } from "@/blueprint/edit";
import { getProfile, TARGET_LABELS, TARGET_NOTES, type SectionId, type TargetProfile } from "./profiles";
import { STYLES, type StyleSpec } from "./styles";
import { VARIATIONS, type VariationSpec } from "./variations";

export { TARGET_LABELS, TARGET_NOTES };

/**
 * Deterministic prompt composition from an approved blueprint, driven by a target profile, an output style and an
 * optional structural variation. Only content present in the blueprint is used (plus declared, labelled process
 * instructions); empty sections are omitted and near-duplicate lines are dropped.
 */

type Kind = "text" | "bullets" | "numbered" | "checklist";

export interface Section {
  id: SectionId;
  title: string;
  kind: Kind;
  lines: string[];
}

export interface Composition {
  sections: Section[];
  /** Instructions added by the style or variation that are not in the blueprint. */
  added: string[];
  profile: TargetProfile;
  style: StyleSpec;
  variation?: VariationSpec;
}

const GROUP_FOR_SECTION: Record<SectionKey, SectionId[]> = {
  overview: [],
  context: ["context"],
  requirements: ["requirements", "constraints", "extensions"],
  execution: ["instructions", "deliverables"],
  quality: ["acceptance", "assumptions"],
  output: ["output_format"],
};

export function roleSentence(text: string, style: TargetProfile["roleStyle"] = "you-are"): string {
  const t = text.trim();
  if (!t) return "";
  const s = style === "working-style" ? t.replace(/^act as\b/i, "Work as").replace(/^you are\b/i, "Work as") : t.replace(/^act as\b/i, "You are").replace(/^you are\b/i, "You are");
  return /[.!?]$/.test(s) ? s : `${s}.`;
}

const labelled = (label: string, text: string) => (text.trim() ? `${label}: ${text.trim()}` : "");
const short = (t: string) => truncate(t.replace(/\s+/g, " ").trim(), 48);

export function composeSections(bp: Blueprint, opts: { profile?: TargetFormat; style?: DetailLevel; variation?: VariationKind } = {}): Composition {
  const profile = getProfile(opts.profile ?? "general");
  const variation = opts.variation ? VARIATIONS[opts.variation] : undefined;
  const style = STYLES[variation?.style ?? opts.style ?? bp.output.detailLevel];
  const added: string[] = [];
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
  const title = (id: SectionId) => variation?.titles?.[id] ?? profile.titles[id];

  /* requirement-like items: priority order, labels, groups, numbering and dependency notes */
  const keep = (it: BlueprintItem) => {
    if (it.priority === "could" && style.dropCould) return false;
    if (variation?.minPriority && it.priority && PRIORITY_RANK[it.priority] > PRIORITY_RANK[variation.minPriority as Priority]) return false;
    return true;
  };
  const anyPriority = [...bp.requirements.functional, ...bp.requirements.nonFunctional, ...bp.requirements.preferences].some((i) => i.priority);
  const sortP = (items: BlueprintItem[]) => (anyPriority ? [...items].sort((a, b) => (a.priority ? PRIORITY_RANK[a.priority] : 3) - (b.priority ? PRIORITY_RANK[b.priority] : 3)) : items);
  const reqGroups = variation?.nonFunctionalFirst ? [bp.requirements.nonFunctional, bp.requirements.functional, bp.requirements.preferences] : [bp.requirements.functional, bp.requirements.nonFunctional, bp.requirements.preferences];
  const ordered = reqGroups.flatMap((g) => sortP(g.filter(keep)));
  const ids = new Map(ordered.map((it, i) => [it.id, `R${i + 1}`]));
  const byId = new Map(ordered.map((i) => [i.id, i]));
  const reqLine = (it: BlueprintItem): string => {
    const parts: string[] = [];
    if (variation?.traceable) parts.push(`${ids.get(it.id)}: `);
    if (it.priority) parts.push(`${PRIORITY_LABEL[it.priority]}: `);
    if (it.group) parts.push(`${it.group} \u203a `);
    parts.push(it.text);
    const deps = (it.dependsOn ?? []).map((d) => (variation?.traceable ? ids.get(d) : byId.get(d) ? short(byId.get(d)!.text) : undefined)).filter(Boolean);
    if (deps.length) parts.push(variation?.traceable ? ` (requires ${deps.join(", ")})` : ` (after: ${deps.join("; ")})`);
    return parts.join("");
  };

  const objective = bp.execution.objective.text.trim() || bp.overview.objective.text.trim();
  const tasks = (variation?.orderTasks || bp.execution.tasks.some((t) => t.dependsOn?.length) ? orderByDependencies(bp.execution.tasks) : bp.execution.tasks);
  const taskLines = tasks.map((t) => (t.dependsOn?.length ? `${t.text} (after: ${t.dependsOn.map((d) => bp.execution.tasks.find((x) => x.id === d)?.text).filter(Boolean).map((x) => short(x!)).join("; ")})` : t.text));
  const acceptance = [...bp.quality.acceptanceCriteria.map((i) => i.text), ...bp.quality.successConditions.map((s) => `Success: ${s.text}`)];
  const acceptanceLines = (variation?.limitAcceptance ? acceptance.slice(0, variation.limitAcceptance) : acceptance).map((l, i) => (variation?.traceable ? `AC${i + 1}: ${l}` : l));

  const sections: Partial<Record<SectionId, Section>> = {};
  const put = (id: SectionId, kind: Kind, lines: string[]) => {
    const extra = variation?.add?.[id] ?? [];
    extra.forEach((x) => added.push(x));
    const cleaned = clean([...lines, ...extra]);
    if (cleaned.length) sections[id] = { id, title: title(id), kind: profile.checklist?.includes(id) ? "checklist" : kind, lines: cleaned };
  };

  put("role", "text", [roleSentence(bp.execution.role.text, profile.roleStyle)]);
  put("objective", "text", [objective]);
  put("context", "bullets", [
    labelled("Background", bp.overview.background.text),
    labelled("Current situation", bp.context.existingSituation.text),
    labelled("Audience", bp.context.audience.text),
    labelled("Platform or environment", bp.context.environment.text),
    ...(style.references ? bp.context.references.map((r) => `Reference: ${r.text}`) : []),
  ]);
  put("requirements", "bullets", ordered.map(reqLine));
  put("constraints", "bullets", [
    ...bp.requirements.constraints.map((c) => c.text),
    ...bp.requirements.exclusions.map((e) => (/^(do not|don'?t|avoid|never|without|no\b)/i.test(e.text) ? e.text : `Avoid: ${e.text}`)),
  ]);
  const scaffoldBefore = style.scaffold ? ["Before answering, restate the objective in one sentence and list the assumptions you will rely on."] : [];
  const scaffoldAfter = style.scaffold ? ["After answering, check the result against each acceptance criterion and say which are met."] : [];
  scaffoldBefore.concat(scaffoldAfter).forEach((x) => added.push(x));
  put("instructions", "numbered", [...scaffoldBefore, ...(style.approach ? bp.execution.approach.map((a) => a.text) : []), ...taskLines, ...scaffoldAfter]);
  put("deliverables", "bullets", bp.execution.deliverables.map((d) => d.text));
  put("output_format", "bullets", [
    labelled("Format", bp.execution.outputFormat.text),
    bp.output.structure.text.trim(),
    labelled("Tone", bp.output.tone.text),
    labelled("Language", bp.output.language.text),
    style.line ?? "",
  ]);
  put("acceptance", "bullets", acceptanceLines);
  put("assumptions", "bullets", bp.quality.assumptions.map((a) => a.text));

  const open = bp.quality.openQuestions.map((q) => q.text);
  const clarify =
    open.length > 0
      ? ["Before starting, ask the user to confirm these open points, one at a time:", ...open.map((o) => `  ${o}`), "If the user cannot answer, continue using the working assumptions and say which ones you relied on."]
      : profile.clarification === "codebase"
        ? ["If the codebase or the requirements are unclear, ask a short question before changing anything. Do not guess at files or behaviour you cannot see."]
        : profile.clarification === "brief"
          ? ["If the brief leaves something open, state the default you are assuming instead of leaving it blank, and list those assumptions at the end."]
          : ["If a requirement is unclear or information needed to meet the acceptance criteria is missing, ask a short clarifying question before proceeding. Do not invent details."];
  put("clarification", "bullets", clarify);

  const extensionSections: Section[] = bp.extensions
    .map((e) => ({ id: "extensions" as const, title: e.title, kind: "bullets" as const, lines: clean(e.items.map((i) => i.text)) }))
    .filter((s) => s.lines.length > 0);

  const base: SectionId[] = ["role", "objective"];
  for (const key of bp.sectionOrder) base.push(...GROUP_FOR_SECTION[key]);
  base.push("clarification");
  let order: SectionId[] = variation?.order ?? profile.order ?? base;
  for (const id of base) if (!order.includes(id)) order = [...order, id];
  const drop = new Set(variation?.drop ?? []);
  const out: Section[] = [];
  for (const id of order) {
    if (drop.has(id)) continue;
    if (id === "extensions") out.push(...extensionSections);
    else if (sections[id]) out.push(sections[id]!);
  }
  return { sections: out, added: [...new Set(added)], profile, style, variation };
}

const slug = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "") || "section";

function body(s: Section): string {
  if (s.kind === "text") return s.lines.join("\n");
  if (s.kind === "numbered") return s.lines.map((l, i) => `${i + 1}. ${l}`).join("\n");
  if (s.kind === "checklist") return s.lines.map((l) => `- [ ] ${l}`).join("\n");
  return s.lines.map((l) => (/^\s{2}/.test(l) ? `  - ${l.trim()}` : l.endsWith(":") ? l : `- ${l}`)).join("\n");
}

export function renderSections(c: Composition): string {
  return c.sections
    .map((s) => {
      const b = body(s);
      switch (c.profile.renderer) {
        case "xml": {
          const tag = s.id === "extensions" ? slug(s.title) : s.title;
          return `<${tag}>\n${b}\n</${tag}>`;
        }
        case "markdown":
          return `## ${s.title}\n${b}`;
        case "labelled":
          return `**${s.title}**\n${b}`;
        default:
          return `${s.id === "extensions" ? s.title.toUpperCase() : s.title}\n${b}`;
      }
    })
    .join("\n\n")
    .trim();
}

export function composePrompt(bp: Blueprint, target: TargetFormat, detail: DetailLevel = bp.output.detailLevel, variation?: VariationKind): string {
  return renderSections(composeSections(bp, { profile: target, style: detail, variation }));
}

/** Kept for callers that only need the sections. */
export const buildSections = (bp: Blueprint, detail: DetailLevel = bp.output.detailLevel, target: TargetFormat = "general") => composeSections(bp, { profile: target, style: detail }).sections;
