import type { Blueprint, DetailLevel, TargetFormat, VariationKind } from "@/schemas";
import { normalizeForCompare, wordCount } from "@/utils/text";
import { composeSections, renderSections } from "./compose";
import { VARIATIONS } from "./variations";

/** Line-level comparison of two prompt texts. Pure and deterministic. */

export interface LineDiff {
  added: string[];
  removed: string[];
  unchanged: number;
}

const norm = (l: string) => normalizeForCompare(l.replace(/^(?:[-*]\s+(?:\[.\]\s+)?|\d+\.\s+|#{1,3}\s+)/, ""));
const meaningful = (t: string) => t.split("\n").map((l) => l.trim()).filter((l) => l.length > 0);

/** Longest-common-subsequence diff over normalised lines (markup and numbering are ignored). */
export function diffLines(a: string, b: string): LineDiff {
  const A = meaningful(a);
  const B = meaningful(b);
  const na = A.map(norm);
  const nb = B.map(norm);
  const n = A.length;
  const m = B.length;
  const dp: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) dp[i][j] = na[i] === nb[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const removed: string[] = [];
  const added: string[] = [];
  let i = 0;
  let j = 0;
  let unchanged = 0;
  while (i < n && j < m) {
    if (na[i] === nb[j]) {
      unchanged++;
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) removed.push(A[i++]);
    else added.push(B[j++]);
  }
  while (i < n) removed.push(A[i++]);
  while (j < m) added.push(B[j++]);
  return { added, removed, unchanged };
}

const HEADING = /^(?:#{1,3}\s+(.+)|<([a-z_][\w-]*)>|\*\*([^*]+)\*\*|([A-Z][A-Z &]{3,}))$/;
export function sectionNames(text: string): string[] {
  const out: string[] = [];
  for (const l of meaningful(text)) {
    const m = l.match(HEADING);
    const name = m && (m[1] ?? m[2] ?? m[3] ?? m[4]);
    if (name) out.push(name.replace(/_/g, " ").trim().toLowerCase());
  }
  return out;
}

const CONSTRAINT = /\b(avoid|do not|don'?t|never|must not|under \d|at most|no more than|maximum|limit|exactly|only)\b/i;

export interface PromptComparison {
  words: { a: number; b: number };
  lines: { a: number; b: number };
  sectionsAdded: string[];
  sectionsRemoved: string[];
  added: string[];
  removed: string[];
  constraintsAdded: string[];
  constraintsRemoved: string[];
  identical: boolean;
}

export function comparePrompts(a: string, b: string): PromptComparison {
  const d = diffLines(a, b);
  const sa = new Set(sectionNames(a));
  const sb = new Set(sectionNames(b));
  return {
    words: { a: wordCount(a), b: wordCount(b) },
    lines: { a: meaningful(a).length, b: meaningful(b).length },
    sectionsAdded: [...sb].filter((s) => !sa.has(s)),
    sectionsRemoved: [...sa].filter((s) => !sb.has(s)),
    added: d.added,
    removed: d.removed,
    constraintsAdded: d.added.filter((l) => CONSTRAINT.test(l)),
    constraintsRemoved: d.removed.filter((l) => CONSTRAINT.test(l)),
    identical: d.added.length === 0 && d.removed.length === 0,
  };
}

/* ---------- variations ---------- */

export interface VariationSide {
  kind: VariationKind | null;
  label: string;
  useCase: string;
  summary: string;
  text: string;
  /** Instructions this variation adds that the blueprint does not contain. */
  addedInstructions: string[];
}

export interface VariationComparison {
  a: VariationSide;
  b: VariationSide;
  diff: PromptComparison;
}

export function buildVariation(bp: Blueprint, profile: TargetFormat, kind: VariationKind | null, style?: DetailLevel): VariationSide {
  const c = composeSections(bp, { profile, style, variation: kind ?? undefined });
  const v = kind ? VARIATIONS[kind] : null;
  return {
    kind,
    label: v?.label ?? "Standard",
    useCase: v?.useCase ?? "The default layout for this target.",
    summary: v?.summary ?? "Everything in the blueprint, laid out for the chosen target.",
    text: renderSections(c),
    addedInstructions: c.added,
  };
}

/** Compare two variations of the SAME blueprint. Differences are structural: sections, constraints and added instructions. */
export function compareVariations(bp: Blueprint, profile: TargetFormat, a: VariationKind | null, b: VariationKind | null, style?: DetailLevel): VariationComparison {
  const A = buildVariation(bp, profile, a, style);
  const B = buildVariation(bp, profile, b, style);
  return { a: A, b: B, diff: comparePrompts(A.text, B.text) };
}
