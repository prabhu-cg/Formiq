import type { GeneratedPrompt, Project, QualityReport } from "@/schemas";
import { safeFileName } from "@/utils/text";
import { TARGET_LABELS } from "./compose";

export function toText(prompt: GeneratedPrompt): string {
  return prompt.text.endsWith("\n") ? prompt.text : prompt.text + "\n";
}

/** Longest run of backticks in text, so the fence we choose can never be closed early. */
function fenceFor(text: string): string {
  const runs = text.match(/`+/g) ?? [];
  const longest = runs.reduce((m, r) => Math.max(m, r.length), 0);
  return "`".repeat(Math.max(3, longest + 1));
}

export function toMarkdown(project: Pick<Project, "name" | "originalDescription">, prompt: GeneratedPrompt, quality?: QualityReport): string {
  const fence = fenceFor(prompt.text);
  const lines = [
    `# ${project.name}`,
    "",
    `- **Target:** ${TARGET_LABELS[prompt.target]}`,
    `- **Generated:** ${prompt.createdAt.slice(0, 10)}`,
    `- **Created with:** Formiq`,
    "",
    "## Prompt",
    "",
    `${fence}text`,
    prompt.text,
    fence,
  ];
  if (quality) {
    lines.push("", "## Instruction quality assessment", "", `Overall: **${Math.round(quality.overall)}/100** (${quality.band.replace("-", " ")}). This measures how complete and clear the instructions are; it does not predict AI output quality.`, "");
    for (const d of quality.dimensions) lines.push(`- ${d.label}: ${Math.round(d.score)}/100`);
    if (quality.suggestions.length) lines.push("", "### Suggestions", "", ...quality.suggestions.map((s) => `- ${s}`));
  }
  lines.push("", "## Original description", "", ...project.originalDescription.split("\n").map((l) => `> ${l}`), "");
  return lines.join("\n");
}

export function exportFileName(project: Pick<Project, "name">, prompt: GeneratedPrompt, ext: "md" | "txt"): string {
  return `${safeFileName(project.name)}-${prompt.target}.${ext}`;
}

/** Trigger a browser download. Client-only. */
export function downloadFile(filename: string, content: string, mime: string): void {
  const blob = new Blob([content], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
