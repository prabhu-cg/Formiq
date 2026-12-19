import type { Blueprint, DetailLevel, GeneratedPrompt, TargetFormat } from "@/schemas";
import { composeVersion } from "./versions";

export * from "./compose";
export * from "./export";
export * from "./profiles";
export * from "./styles";
export * from "./variations";
export * from "./diff";
export * from "./versions";

/** Create a prompt version from a blueprint. The blueprint itself is never modified. */
export function generatePrompt(bp: Blueprint, target: TargetFormat, detail: DetailLevel = bp.output.detailLevel): GeneratedPrompt {
  return composeVersion(bp, undefined, target, detail);
}
