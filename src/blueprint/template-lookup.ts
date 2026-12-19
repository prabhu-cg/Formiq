import type { Blueprint, BlueprintTemplate } from "@/schemas";
import { listBlueprintTemplates } from "@/storage/library";
import { curatedTemplates } from "./templates";

/** Find a template (curated or the user's own) by id. */
export async function findTemplate(id: string | undefined): Promise<BlueprintTemplate | null> {
  if (!id) return null;
  const curated = curatedTemplates().find((t) => t.id === id);
  if (curated) return curated;
  return (await listBlueprintTemplates()).find((t) => t.id === id) ?? null;
}

export async function templateSeed(id: string | undefined): Promise<{ seed: Blueprint | null; focus: string[] }> {
  const t = await findTemplate(id);
  return { seed: t?.blueprint ?? null, focus: t?.focusTopics ?? [] };
}
