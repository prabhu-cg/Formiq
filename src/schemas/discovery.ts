import { z } from "zod";
import {
  DepthSchema,
  IdSchema,
  ImpactSchema,
  IsoDateSchema,
  LIMITS,
  Text,
  TopicSchema,
} from "./common";

export const QuestionOptionSchema = z.object({
  id: IdSchema,
  label: Text(160).min(1),
});

/**
 * A discovery question. Free-text is always allowed; options and suggestions are optional aids.
 * `impact` (1-10) drives prioritisation. `minDepth` is the lowest depth at which it may be asked.
 */
export const QuestionSchema = z.object({
  id: IdSchema,
  topic: TopicSchema,
  text: Text(LIMITS.shortText).min(1),
  why: Text(LIMITS.shortText),
  options: z.array(QuestionOptionSchema).max(8).default([]),
  multiple: z.boolean().default(false),
  suggestedAnswer: Text(LIMITS.shortText).optional(),
  /** What to assume when the user answers "I don't know". Always recorded as an assumption. */
  defaultAssumption: Text(LIMITS.shortText).optional(),
  placeholder: Text(160).optional(),
  impact: z.number().min(1).max(10),
  impactLevel: ImpactSchema,
  minDepth: DepthSchema.default("balanced"),
  /** Internal ranking signals (0-1). Never shown to the user. Default to 1 when absent. */
  relevance: z.number().min(0).max(1).optional(),
  confidence: z.number().min(0).max(1).optional(),
  /** A fuller answer to "why does this matter?", shown only when the user asks. */
  explanation: Text(700).optional(),
  /** Set when the question was added because of an earlier answer. */
  conditionalOn: z.object({ questionId: IdSchema, reason: Text(LIMITS.shortText) }).optional(),
});
export type Question = z.infer<typeof QuestionSchema>;
export type QuestionOption = z.infer<typeof QuestionOptionSchema>;

export const QuestionPlanSchema = z.object({
  questions: z.array(QuestionSchema).max(24),
});
export type QuestionPlan = z.infer<typeof QuestionPlanSchema>;

export const ANSWER_STATUSES = ["answered", "skipped", "unknown"] as const;
export const AnswerStatusSchema = z.enum(ANSWER_STATUSES);
export type AnswerStatus = z.infer<typeof AnswerStatusSchema>;

export const AnswerSchema = z.object({
  questionId: IdSchema,
  status: AnswerStatusSchema,
  value: Text(LIMITS.answerMax),
  optionIds: z.array(IdSchema).max(8).default([]),
  answeredAt: IsoDateSchema,
});
export type Answer = z.infer<typeof AnswerSchema>;

/** Settings for the "custom" discovery depth. */
export const CustomDiscoverySchema = z.object({
  maxQuestions: z.number().int().min(1).max(20),
  /** Topics to cover. Empty means any topic. */
  topics: z.array(TopicSchema).max(30),
  minImpact: ImpactSchema,
});
export type CustomDiscovery = z.infer<typeof CustomDiscoverySchema>;
export const DEFAULT_CUSTOM_DISCOVERY: CustomDiscovery = { maxQuestions: 6, topics: [], minImpact: "medium" };

export const DiscoverySessionSchema = z.object({
  depth: DepthSchema,
  custom: CustomDiscoverySchema.optional(),
  /** Every question that may be asked, including ones already answered. */
  pool: z.array(QuestionSchema).max(80),
  /** Question ids in the order they were presented. */
  asked: z.array(IdSchema).max(80),
  answers: z.record(z.string(), AnswerSchema),
  /** Index into the navigable sequence (asked + upcoming). */
  cursor: z.number().int().min(0).max(200),
  moreRequests: z.number().int().min(0).max(10),
  finished: z.boolean(),
  startedAt: IsoDateSchema,
  updatedAt: IsoDateSchema,
});
export type DiscoverySession = z.infer<typeof DiscoverySessionSchema>;
