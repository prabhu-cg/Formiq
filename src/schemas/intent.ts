import { z } from "zod";
import {
  CategorySchema,
  ComplexitySchema,
  ConfidenceSchema,
  ImpactSchema,
  LIMITS,
  ProvenanceSchema,
  Text,
  TopicSchema,
} from "./common";

/** A single extracted statement with its provenance and confidence. */
export const IntentItemSchema = z.object({
  text: Text(LIMITS.text).min(1),
  provenance: ProvenanceSchema,
  confidence: ConfidenceSchema,
});
export type IntentItem = z.infer<typeof IntentItemSchema>;

export const MissingInfoSchema = z.object({
  topic: TopicSchema,
  why: Text(LIMITS.shortText),
  impact: ImpactSchema,
});
export type MissingInfo = z.infer<typeof MissingInfoSchema>;

export const AmbiguitySchema = z.object({
  text: Text(LIMITS.shortText).min(1),
  why: Text(LIMITS.shortText),
});

export const ContradictionSchema = z.object({
  text: Text(LIMITS.shortText).min(1),
  between: z.array(Text(LIMITS.shortText)).max(4).default([]),
  kind: z.enum(["wording", "numeric", "scope", "feasibility"]).optional(),
});

/** One requirement that has to happen before, or because of, another. */
export const DependencySchema = z.object({
  from: Text(LIMITS.shortText).min(1),
  to: Text(LIMITS.shortText).min(1),
  why: Text(LIMITS.shortText),
});
export type Dependency = z.infer<typeof DependencySchema>;

export const KnownTopicSchema = z.object({
  topic: TopicSchema,
  provenance: ProvenanceSchema,
});

/** Structured result of intent analysis. The original description is stored separately and never altered. */
export const IntentAnalysisSchema = z.object({
  summary: Text(LIMITS.text),
  primaryObjective: IntentItemSchema,
  primaryCategory: CategorySchema,
  secondaryCategories: z.array(CategorySchema).max(3),
  categoryConfidence: ConfidenceSchema,
  audience: IntentItemSchema.nullable(),
  deliverables: z.array(IntentItemSchema).max(12),
  complexity: ComplexitySchema,
  constraints: z.array(IntentItemSchema).max(LIMITS.listMax),
  knownRequirements: z.array(IntentItemSchema).max(LIMITS.listMax),
  knownTopics: z.array(KnownTopicSchema).max(24),
  missingInformation: z.array(MissingInfoSchema).max(24),
  ambiguities: z.array(AmbiguitySchema).max(12),
  contradictions: z.array(ContradictionSchema).max(8),
  /** V1.1 (optional so V1.0 analyses stay valid) */
  industry: Text(40).nullable().optional(),
  complexitySignals: z.array(Text(LIMITS.shortText)).max(10).optional(),
  dependencies: z.array(DependencySchema).max(10).optional(),
});
export type IntentAnalysis = z.infer<typeof IntentAnalysisSchema>;
