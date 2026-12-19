import type { AiQualityReport, Blueprint, TargetFormat } from "@/schemas";
import { AiQualityResultSchema } from "@/schemas";
import { callAi } from "@/utils/ai-client";
import { nowIso } from "@/utils/id";

/** Run the AI-assisted quality layer. Pro only (enforced on the server). Stored separately from the deterministic report. */
export async function assessWithAi(blueprint: Blueprint, prompt: string, target: TargetFormat, signal?: AbortSignal): Promise<AiQualityReport> {
  const { data, meta } = await callAi("quality", { blueprint, prompt, target }, AiQualityResultSchema, signal);
  return {
    kind: "ai-assisted",
    provider: meta.provider,
    providerKind: meta.kind,
    evaluatedAt: nowIso(),
    overall: data.overall,
    dimensions: data.dimensions,
    recommendations: data.recommendations,
    caveats: [
      "This is one AI model's reading of your instructions. It can be wrong or inconsistent.",
      "It does not predict how good any AI response will be.",
      ...(meta.kind === "mock" ? ["Mock AI: a rule-based stand-in, not a live model."] : []),
    ],
  };
}
