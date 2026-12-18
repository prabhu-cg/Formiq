import { z } from "zod";
import {
  CategorySchema,
  ComplexitySchema,
  DetailLevelSchema,
  IdSchema,
  IsoDateSchema,
  LIMITS,
  SourceSchema,
  Text,
} from "./common";

/** One editable line in a blueprint list. */
export const BlueprintItemSchema = z.object({
  id: IdSchema,
  text: Text(LIMITS.text).min(1),
  source: SourceSchema,
});
export type BlueprintItem = z.infer<typeof BlueprintItemSchema>;

/** A single editable value. Empty text means "not provided". */
export const BlueprintFieldSchema = z.object({
  text: Text(LIMITS.text),
  source: SourceSchema,
});
export type BlueprintField = z.infer<typeof BlueprintFieldSchema>;

const Items = z.array(BlueprintItemSchema).max(LIMITS.listMax);

export const SECTION_KEYS = [
  "overview",
  "context",
  "requirements",
  "execution",
  "quality",
  "output",
] as const;
export const SectionKeySchema = z.enum(SECTION_KEYS);
export type SectionKey = z.infer<typeof SectionKeySchema>;

export const SECTION_LABELS: Record<SectionKey, string> = {
  overview: "Project overview",
  context: "Context",
  requirements: "Requirements",
  execution: "Execution instructions",
  quality: "Quality criteria",
  output: "Output preferences",
};

export const BlueprintSchema = z.object({
  version: z.literal(1),
  overview: z.object({
    name: Text(80).min(1),
    objective: BlueprintFieldSchema,
    category: CategorySchema,
    secondaryCategories: z.array(CategorySchema).max(3),
    complexity: ComplexitySchema,
    background: BlueprintFieldSchema,
  }),
  context: z.object({
    audience: BlueprintFieldSchema,
    environment: BlueprintFieldSchema,
    existingSituation: BlueprintFieldSchema,
    references: Items,
  }),
  requirements: z.object({
    functional: Items,
    nonFunctional: Items,
    constraints: Items,
    preferences: Items,
    exclusions: Items,
  }),
  execution: z.object({
    role: BlueprintFieldSchema,
    objective: BlueprintFieldSchema,
    approach: Items,
    tasks: Items,
    deliverables: Items,
    outputFormat: BlueprintFieldSchema,
  }),
  quality: z.object({
    acceptanceCriteria: Items,
    successConditions: Items,
    assumptions: Items,
    openQuestions: Items,
  }),
  output: z.object({
    tone: BlueprintFieldSchema,
    language: BlueprintFieldSchema,
    detailLevel: DetailLevelSchema,
    structure: BlueprintFieldSchema,
  }),
  sectionOrder: z.array(SectionKeySchema).length(6),
  approved: z.boolean(),
  approvedAt: IsoDateSchema.optional(),
});
export type Blueprint = z.infer<typeof BlueprintSchema>;
