import { z } from "zod";

/** Limits shared by schemas, UI and API validation. */
export const LIMITS = {
  descriptionMin: 8,
  descriptionMax: 4000,
  shortText: 300,
  text: 1200,
  longText: 4000,
  promptMax: 30000,
  listMax: 40,
  projectNameMax: 80,
  answerMax: 1500,
} as const;

export const CATEGORIES = [
  "writing",
  "business",
  "design",
  "development",
  "research",
  "marketing",
  "education",
  "data",
  "productivity",
  "creative",
  "general",
] as const;
export const CategorySchema = z.enum(CATEGORIES);
export type Category = z.infer<typeof CategorySchema>;

/** Where a piece of information came from (intent analysis). */
export const PROVENANCE = ["explicit", "inferred", "assumption", "unknown"] as const;
export const ProvenanceSchema = z.enum(PROVENANCE);
export type Provenance = z.infer<typeof ProvenanceSchema>;

/** Where a blueprint item came from. "confirmed" = stated or approved by the user. */
export const SOURCES = ["confirmed", "inferred", "assumption"] as const;
export const SourceSchema = z.enum(SOURCES);
export type Source = z.infer<typeof SourceSchema>;

export const DEPTHS = ["quick", "balanced", "thorough"] as const;
export const DepthSchema = z.enum(DEPTHS);
export type Depth = z.infer<typeof DepthSchema>;

export const COMPLEXITIES = ["simple", "moderate", "complex"] as const;
export const ComplexitySchema = z.enum(COMPLEXITIES);
export type Complexity = z.infer<typeof ComplexitySchema>;

export const TARGET_FORMATS = ["general", "chatgpt", "claude", "gemini"] as const;
export const TargetFormatSchema = z.enum(TARGET_FORMATS);
export type TargetFormat = z.infer<typeof TargetFormatSchema>;

export const DETAIL_LEVELS = ["concise", "standard", "detailed"] as const;
export const DetailLevelSchema = z.enum(DETAIL_LEVELS);
export type DetailLevel = z.infer<typeof DetailLevelSchema>;

/** Canonical information topics used to match missing info, questions and answers. */
export const TOPICS = [
  "outcome",
  "audience",
  "platform",
  "format",
  "length",
  "tone",
  "language",
  "constraints",
  "exclusions",
  "tech_stack",
  "scope",
  "examples",
  "success_criteria",
  "expertise_level",
  "timeline",
  "data_source",
  "edge_cases",
  "background",
] as const;
export const TopicSchema = z.enum(TOPICS);
export type Topic = z.infer<typeof TopicSchema>;

export const ImpactSchema = z.enum(["critical", "high", "medium", "low"]);
export type Impact = z.infer<typeof ImpactSchema>;

export const IdSchema = z.string().min(1).max(80);
export const IsoDateSchema = z.string().min(10).max(40);
export const Text = (max: number = LIMITS.text) => z.string().max(max);
export const ConfidenceSchema = z.number().min(0).max(1);
