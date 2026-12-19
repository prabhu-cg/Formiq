import { z } from "zod";
import { BlueprintSchema, SectionKeySchema } from "./blueprint";
import {
  DepthSchema,
  LIMITS,
  TargetFormatSchema,
  TopicSchema,
} from "./common";
import { AnswerStatusSchema, CustomDiscoverySchema, QuestionPlanSchema } from "./discovery";
import { IntentAnalysisSchema } from "./intent";
import { AiQualityResultSchema } from "./quality";

const Description = z.string().trim().min(LIMITS.descriptionMin).max(LIMITS.descriptionMax);

export const AnalyzeRequestSchema = z.object({ description: Description });
export type AnalyzeRequest = z.infer<typeof AnalyzeRequestSchema>;

export const QuestionsRequestSchema = z.object({
  description: Description,
  intent: IntentAnalysisSchema,
  depth: DepthSchema,
  custom: CustomDiscoverySchema.optional(),
  /** Topics and texts already answered or asked, so none are repeated. */
  alreadyAsked: z
    .array(z.object({ topic: TopicSchema, text: z.string().max(LIMITS.shortText) }))
    .max(80),
  count: z.number().int().min(1).max(12),
});
export type QuestionsRequest = z.infer<typeof QuestionsRequestSchema>;
export const QuestionsResponseSchema = QuestionPlanSchema;

export const QaPairSchema = z.object({
  topic: TopicSchema,
  question: z.string().max(LIMITS.shortText),
  status: AnswerStatusSchema,
  value: z.string().max(LIMITS.answerMax),
  defaultAssumption: z.string().max(LIMITS.shortText).optional(),
  impactLevel: z.enum(["critical", "high", "medium", "low"]).optional(),
});
export type QaPair = z.infer<typeof QaPairSchema>;

export const BlueprintRequestSchema = z.object({
  description: Description,
  intent: IntentAnalysisSchema,
  qa: z.array(QaPairSchema).max(80),
  /** When set, the caller only intends to use this section of the result. */
  section: SectionKeySchema.optional(),
});
export type BlueprintRequest = z.infer<typeof BlueprintRequestSchema>;
export const BlueprintResponseSchema = BlueprintSchema;

export const RefineRequestSchema = z.object({
  prompt: z.string().min(1).max(LIMITS.promptMax),
  target: TargetFormatSchema,
  blueprint: BlueprintSchema,
});
export type RefineRequest = z.infer<typeof RefineRequestSchema>;
export const RefineResponseSchema = z.object({
  prompt: z.string().min(1).max(LIMITS.promptMax),
  notes: z.array(z.string().max(LIMITS.shortText)).max(10).default([]),
});

/** Request for the AI-assisted quality layer. Layer A (deterministic) never goes through the server. */
export const QualityRequestSchema = z.object({
  blueprint: BlueprintSchema,
  prompt: z.string().min(1).max(LIMITS.promptMax),
  target: TargetFormatSchema,
});
export type QualityRequest = z.infer<typeof QualityRequestSchema>;
export const QualityResponseSchema = AiQualityResultSchema;

export const UsageInfoSchema = z.object({
  /** Credits this call cost. 0 when the operation was not metered (e.g. the mock provider). */
  cost: z.number().min(0),
  metered: z.boolean(),
  plan: z.string().max(20),
  /** Credits left in the current window, or null when unlimited. */
  remaining: z.number().nullable(),
  allowance: z.number().nullable(),
});
export type UsageInfo = z.infer<typeof UsageInfoSchema>;

export const ApiMetaSchema = z.object({
  provider: z.string(),
  kind: z.enum(["mock", "live"]),
  usage: UsageInfoSchema.optional(),
});
export type ApiMeta = z.infer<typeof ApiMetaSchema>;

export const API_ERROR_CODES = [
  "invalid_request",
  "forbidden",
  "rate_limited",
  "usage_limit",
  "plan_required",
  "abuse_suspected",
  "not_configured",
  "provider_error",
  "provider_timeout",
  "invalid_model_output",
  "internal",
] as const;
export type ApiErrorCode = (typeof API_ERROR_CODES)[number];

export type ApiSuccess<T> = { ok: true; data: T; meta: ApiMeta };
export type ApiFailure = {
  ok: false;
  error: { code: ApiErrorCode; message: string; retryAfterSec?: number; feature?: string; resetsAt?: string };
};
export type ApiResult<T> = ApiSuccess<T> | ApiFailure;
