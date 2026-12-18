import { RefineResponseSchema, type RefineRequest } from "@/schemas";
import { system, wrapUntrusted } from "@/providers/prompt-kit";

export function buildRefinePrompt(r: RefineRequest) {
  return {
    system: system(
      `Task: tighten a prompt that was composed from a requirements blueprint, for the target "${r.target}".
- Keep every requirement, constraint and the section structure. Do not add requirements, facts or examples that are not in the blueprint.
- Remove repetition and filler, fix awkward wording, resolve any contradictory instructions by keeping the user-confirmed one.
- The prompt must remain self-contained and in the same language.
- Return {"prompt": string, "notes": string[]} where notes briefly list what you changed.`,
      RefineResponseSchema,
    ),
    user: `Prompt to refine:\n${wrapUntrusted("prompt", r.prompt)}\n\nBlueprint (source of truth, JSON):\n${wrapUntrusted("blueprint", JSON.stringify(r.blueprint))}`,
  };
}

/** Deterministic cleanup used by the mock provider: whitespace and duplicate-line normalisation only. */
export function refineDeterministic(r: RefineRequest): { prompt: string; notes: string[] } {
  const seen = new Set<string>();
  const lines: string[] = [];
  let removed = 0;
  for (const raw of r.prompt.replace(/[ \t]+$/gm, "").split("\n")) {
    const key = raw.trim().toLowerCase();
    const isStructural = key === "" || /^[#<\-*=\d]/.test(key) || key.endsWith(":");
    if (!isStructural && seen.has(key)) {
      removed++;
      continue;
    }
    if (!isStructural) seen.add(key);
    lines.push(raw);
  }
  const prompt = lines.join("\n").replace(/\n{3,}/g, "\n\n").trim();
  return { prompt, notes: [removed ? `Removed ${removed} duplicate line(s).` : "No changes were needed.", "Mock provider: whitespace and duplicates only."] };
}
