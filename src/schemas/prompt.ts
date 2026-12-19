import { z } from "zod";
import { DetailLevelSchema, IdSchema, IsoDateSchema, LIMITS, TargetFormatSchema, Text } from "./common";
import { AiQualityReportSchema, QualityReportSchema } from "./quality";

export const VARIATION_KINDS = ["concise", "detailed", "technical", "creative", "execution"] as const;
export const VariationKindSchema = z.enum(VARIATION_KINDS);
export type VariationKind = z.infer<typeof VariationKindSchema>;

export const VERSION_KINDS = ["generated", "edited", "refined", "restored", "duplicated", "variation"] as const;
export const VersionKindSchema = z.enum(VERSION_KINDS);
export type VersionKind = z.infer<typeof VersionKindSchema>;

/** Everything needed to reproduce a version from its blueprint. */
export const GenerationSettingsSchema = z.object({
  profile: TargetFormatSchema,
  style: DetailLevelSchema,
  variation: VariationKindSchema.optional(),
});
export type GenerationSettings = z.infer<typeof GenerationSettingsSchema>;

/**
 * One saved version of a prompt. Versions are never overwritten: every change adds a new one.
 * V1.1 fields are optional so V1.0 prompts remain valid.
 */
export const GeneratedPromptSchema = z.object({
  id: IdSchema,
  target: TargetFormatSchema,
  text: z.string().min(1).max(LIMITS.promptMax),
  detail: DetailLevelSchema,
  createdAt: IsoDateSchema,
  /** The user edited the text by hand after generation. */
  edited: z.boolean(),
  /** The text was passed through the AI refinement step. */
  aiRefined: z.boolean(),
  /** Which provider refined it, when aiRefined. Never a secret. */
  refinedBy: z.string().max(60).optional(),
  /* V1.1 */
  kind: VersionKindSchema.optional(),
  name: Text(80).optional(),
  notes: Text(LIMITS.text).optional(),
  pinned: z.boolean().optional(),
  /** The text exactly as first composed, before any hand edits. */
  originalText: z.string().max(LIMITS.promptMax).optional(),
  blueprintRevision: z.number().int().min(1).optional(),
  settings: GenerationSettingsSchema.optional(),
  parentId: IdSchema.optional(),
  quality: QualityReportSchema.optional(),
  aiQuality: AiQualityReportSchema.optional(),
});
export type GeneratedPrompt = z.infer<typeof GeneratedPromptSchema>;
