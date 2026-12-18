import { z } from "zod";
import { IsoDateSchema, LIMITS, Text } from "./common";

export const QUALITY_DIMENSIONS = [
  "clarity",
  "context",
  "specificity",
  "coverage",
  "constraints",
  "output",
  "ambiguity",
  "contradictions",
] as const;
export const QualityDimensionKeySchema = z.enum(QUALITY_DIMENSIONS);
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
});
export type QualityDimension = z.infer<typeof QualityDimensionSchema>;

export const QualityWarningSchema = z.object({
  id: z.string().max(80),
  dimension: QualityDimensionKeySchema,
  message: Text(LIMITS.shortText),
  explanation: Text(LIMITS.text),
  severity: z.enum(["info", "warning", "critical"]),
});
export type QualityWarning = z.infer<typeof QualityWarningSchema>;

export const QualityReportSchema = z.object({
  /** Always "instruction-quality": this is not a prediction of AI output quality. */
  kind: z.literal("instruction-quality"),
  rulesVersion: z.string().max(20),
  overall: z.number().min(0).max(100),
  band: z.enum(["strong", "good", "needs-work", "weak"]),
  dimensions: z.array(QualityDimensionSchema).length(8),
  missingInformation: z.array(Text(LIMITS.shortText)).max(30),
  suggestions: z.array(Text(LIMITS.shortText)).max(30),
  warnings: z.array(QualityWarningSchema).max(40),
  evaluatedAt: IsoDateSchema,
});
export type QualityReport = z.infer<typeof QualityReportSchema>;
