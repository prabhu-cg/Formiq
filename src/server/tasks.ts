import type { ZodType } from "zod";
import {
  AnalyzeRequestSchema,
  BlueprintRequestSchema,
  BlueprintResponseSchema,
  IntentAnalysisSchema,
  QualityRequestSchema,
  QuestionsRequestSchema,
  QuestionsResponseSchema,
  RefineRequestSchema,
  RefineResponseSchema,
  AiQualityResultSchema,
} from "@/schemas";
import type { Feature } from "@/entitlements/plans";
import { buildQualityPrompt } from "@/quality/ai";
import { buildAnalyzePrompt } from "@/intent/prompts";
import { buildQuestionsPrompt } from "@/discovery/prompts";
import { buildBlueprintPrompt } from "@/blueprint/prompts";
import { buildRefinePrompt } from "@/prompt-generator/refine";
import type { TaskName } from "@/providers/types";
import { sanitizeInput } from "@/utils/text";

export interface TaskDef {
  name: TaskName;
  request: ZodType;
  response: ZodType;
  maxTokens: number;
  build: (input: never) => { system: string; user: string };
  /** Normalise untrusted request fields before prompt building. */
  clean?: (input: never) => unknown;
  /** Plan feature required to run this task at all. */
  requires?: Feature;
  /** Plan feature required by this particular request (e.g. thorough question depth). */
  gate?: (input: never) => Feature | null;
}

const cleanDesc = <T extends { description: string }>(i: T): T => ({ ...i, description: sanitizeInput(i.description) });

export const TASKS: Record<string, TaskDef> = {
  analyze: {
    name: "analyze",
    request: AnalyzeRequestSchema,
    response: IntentAnalysisSchema,
    maxTokens: 3000,
    build: (i: { description: string }) => buildAnalyzePrompt(i.description),
    clean: cleanDesc as never,
  },
  questions: {
    name: "questions",
    request: QuestionsRequestSchema,
    response: QuestionsResponseSchema,
    maxTokens: 3500,
    build: buildQuestionsPrompt as never,
    clean: cleanDesc as never,
    gate: ((i: { depth: string }) => (i.depth === "thorough" ? "discovery_thorough" : i.depth === "custom" ? "discovery_custom" : null)) as never,
  },
  blueprint: {
    name: "blueprint",
    request: BlueprintRequestSchema,
    response: BlueprintResponseSchema,
    maxTokens: 6000,
    build: buildBlueprintPrompt as never,
    clean: cleanDesc as never,
  },
  quality: {
    name: "quality",
    request: QualityRequestSchema,
    response: AiQualityResultSchema,
    maxTokens: 2500,
    build: buildQualityPrompt as never,
    requires: "quality_ai",
  },
  refine: {
    name: "refine",
    request: RefineRequestSchema,
    response: RefineResponseSchema,
    maxTokens: 8000,
    build: buildRefinePrompt as never,
  },
};
