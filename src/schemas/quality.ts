import { z } from "zod";
import { IsoDateSchema, LIMITS, SeveritySchema, Text } from "./common";

/** "coverage" is kept so reports saved by V1.0 still parse. */
export const QUALITY_DIMENSIONS = [
  "clarity",
  "context",
  "specificity",
  "constraints",
  "consistency",
  "deliverables",
  "output",
  "ambiguity",
  "contradictions",
  "feasibility",
] as const;
export const QualityDimensionKeySchema = z.enum([...QUALITY_DIMENSIONS, "coverage"]);
export type QualityDimensionKey = z.infer<typeof QualityDimensionKeySchema>;

export const QualityCheckSchema = z.object({
  label: Text(LIMITS.shortText),
  passed: z.boolean(),
  points: z.number(),
  maxPoints: z.number(),
});

export const QualityDimensionSchema = z.object({
  key: QualityDimensionKeySchema,
  label: Text(60),
  score: z.number().min(0).max(100),
  weight: z.number().min(0).max(100),
  explanation: Text(LIMITS.text),
  checks: z.array(QualityCheckSchema).max(20),
  /** V1.1: how worried to be about this dimension. */
  severity: SeveritySchema.optional(),
});
export type QualityDimension = z.infer<typeof QualityDimensionSchema>;

export const QualityWarningSchema = z.object({
  id: z.string().max(80),
  dimension: QualityDimensionKeySchema,
  message: Text(LIMITS.shortText),
  explanation: Text(LIMITS.text),
  severity: SeveritySchema,
});
export type QualityWarning = z.infer<typeof QualityWarningSchema>;

export const RecommendationSchema = z.object({
  text: Text(LIMITS.shortText).min(1),
  dimension: QualityDimensionKeySchema,
  /** Blueprint section where the fix belongs, so the UI can link there. */
  section: z.enum(["overview", "context", "requirements", "execution", "quality", "output"]).optional(),
  priority: z.enum(["high", "medium", "low"]),
});
export type Recommendation = z.infer<typeof RecommendationSchema>;

/** Layer A: fixed rules. Same blueprint, same score. */
export const QualityReportSchema = z.object({
  /** Always "instruction-quality": this is not a prediction of AI output quality. */
  kind: z.literal("instruction-quality"),
  rulesVersion: z.string().max(20),
  overall: z.number().min(0).max(100),
  band: z.enum(["strong", "good", "needs-work", "weak"]),
  dimensions: z.array(QualityDimensionSchema).min(8).max(12),
  missingInformation: z.array(Text(LIMITS.shortText)).max(30),
  suggestions: z.array(Text(LIMITS.shortText)).max(30),
  recommendations: z.array(RecommendationSchema).max(30).optional(),
  warnings: z.array(QualityWarningSchema).max(40),
  evaluatedAt: IsoDateSchema,
});
export type QualityReport = z.infer<typeof QualityReportSchema>;

/** Layer B: a model's contextual reading of the instructions. Stored and shown separately from layer A. */
export const AI_QUALITY_DIMENSIONS = ["clarity", "relevance", "instruction_quality", "completeness"] as const;
export const AiQualityReportSchema = z.object({
  kind: z.literal("ai-assisted"),
  provider: z.string().max(60),
  providerKind: z.enum(["mock", "live"]),
  evaluatedAt: IsoDateSchema,
  overall: z.number().min(0).max(100),
  dimensions: z
    .array(z.object({ key: z.enum(AI_QUALITY_DIMENSIONS), label: Text(60), score: z.number().min(0).max(100), explanation: Text(LIMITS.text) }))
    .min(1)
    .max(6),
  recommendations: z.array(Text(LIMITS.shortText)).max(10),
  caveats: z.array(Text(LIMITS.shortText)).max(6),
});
export type AiQualityReport = z.infer<typeof AiQualityReportSchema>;

/** The AI model's raw answer (the server adds provider metadata). */
export const AiQualityResultSchema = z.object({
  overall: z.number().min(0).max(100),
  dimensions: AiQualityReportSchema.shape.dimensions,
  recommendations: z.array(Text(LIMITS.shortText)).max(10),
});
