import type { Blueprint, DetailLevel, GeneratedPrompt, TargetFormat } from "@/schemas";
import { newId, nowIso } from "@/utils/id";
import { composePrompt } from "./compose";

export * from "./compose";
export * from "./export";

/** Create a prompt record from a blueprint. The blueprint itself is never modified. */
export function generatePrompt(bp: Blueprint, target: TargetFormat, detail: DetailLevel = bp.output.detailLevel): GeneratedPrompt {
  return {
    id: newId("pr"),
    target,
    text: composePrompt(bp, target, detail),
    detail,
    createdAt: nowIso(),
    edited: false,
    aiRefined: false,
  };
}
