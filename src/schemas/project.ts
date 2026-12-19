import { z } from "zod";
import { BlueprintSchema } from "./blueprint";
import {
  CategorySchema,
  DepthSchema,
  IdSchema,
  IsoDateSchema,
  LIMITS,
  TargetFormatSchema,
  Text,
} from "./common";
import { CustomDiscoverySchema, DiscoverySessionSchema } from "./discovery";
import { IntentAnalysisSchema } from "./intent";
import { GeneratedPromptSchema } from "./prompt";
import { AiQualityReportSchema, QualityReportSchema } from "./quality";

export const STAGES = ["idea", "understand", "discovery", "blueprint", "prompt"] as const;
export const StageSchema = z.enum(STAGES);
export type Stage = z.infer<typeof StageSchema>;

export const ProviderInfoSchema = z.object({
  provider: z.string().max(60),
  kind: z.enum(["mock", "live"]),
});
export type ProviderInfo = z.infer<typeof ProviderInfoSchema>;

/** A saved copy of an approved blueprint, used for comparison and to link prompt versions to a blueprint. */
export const BlueprintSnapshotSchema = z.object({
  id: IdSchema,
  revision: z.number().int().min(1),
  at: IsoDateSchema,
  label: Text(80).optional(),
  blueprint: BlueprintSchema,
});
export type BlueprintSnapshot = z.infer<typeof BlueprintSnapshotSchema>;

export const SCHEMA_VERSION = 2;

export const ProjectSchema = z.object({
  /** 1 = created by V1.0 (migrated on read). */
  schemaVersion: z.number().int().min(1).default(1),
  id: IdSchema,
  name: z.string().min(1).max(LIMITS.projectNameMax),
  createdAt: IsoDateSchema,
  updatedAt: IsoDateSchema,
  /** Verbatim user input. Never modified after creation. */
  originalDescription: z.string().min(1).max(LIMITS.descriptionMax),
  stage: StageSchema,
  depth: DepthSchema,
  targetFormat: TargetFormatSchema,
  intent: IntentAnalysisSchema.optional(),
  /** Which provider produced the intent analysis, so mock results are never mistaken for live ones. */
  intentProvider: ProviderInfoSchema.optional(),
  discovery: DiscoverySessionSchema.optional(),
  blueprint: BlueprintSchema.optional(),
  blueprintProvider: ProviderInfoSchema.optional(),
  prompts: z.array(GeneratedPromptSchema).max(50),
  activePromptId: IdSchema.optional(),
  quality: QualityReportSchema.optional(),
  /** V1.1 */
  aiQuality: AiQualityReportSchema.optional(),
  blueprintHistory: z.array(BlueprintSnapshotSchema).max(30).default([]),
  /** Started from a curated or saved blueprint template. */
  templateId: IdSchema.optional(),
  /** Settings for the "custom" discovery depth, kept so they survive before a session exists. */
  customDiscovery: CustomDiscoverySchema.optional(),
  /** Saved context profiles applied to this project. */
  contextIds: z.array(IdSchema).max(10).optional(),
});
export type Project = z.infer<typeof ProjectSchema>;

export const TemplateSchema = z.object({
  id: IdSchema,
  title: z.string().min(1).max(80),
  description: z.string().min(1).max(LIMITS.descriptionMax),
  createdAt: IsoDateSchema,
});
export type UserTemplate = z.infer<typeof TemplateSchema>;

export const SettingsSchema = z.object({
  theme: z.enum(["system", "light", "dark"]).default("light"),
  defaultDepth: DepthSchema.default("balanced"),
  defaultTarget: TargetFormatSchema.default("general"),
  onboardingDismissed: z.boolean().default(false),
  /** Profiles the user has hidden from the format picker. Configurable, never required. */
  hiddenProfiles: z.array(z.string().max(40)).max(20).default([]),
});
export type Settings = z.infer<typeof SettingsSchema>;

/** Reusable blueprint skeleton. Applied items are always marked "inferred", never "confirmed". */
export const BlueprintTemplateSchema = z.object({
  id: IdSchema,
  title: z.string().min(1).max(80),
  description: z.string().max(LIMITS.descriptionMax),
  category: CategorySchema,
  tags: z.array(Text(30)).max(8).default([]),
  premium: z.boolean().default(false),
  builtIn: z.boolean().default(false),
  /** Starting idea text that goes into the idea box. */
  idea: z.string().max(LIMITS.descriptionMax),
  blueprint: BlueprintSchema.optional(),
  /** Topics the discovery step should ask about first for this kind of project. */
  focusTopics: z.array(z.string().max(30)).max(10).default([]),
  createdAt: IsoDateSchema,
});
export type BlueprintTemplate = z.infer<typeof BlueprintTemplateSchema>;

export const ContextProfileSchema = z.object({
  id: IdSchema,
  name: z.string().min(1).max(60),
  audience: Text(LIMITS.text).default(""),
  environment: Text(LIMITS.text).default(""),
  tone: Text(LIMITS.shortText).default(""),
  language: Text(60).default(""),
  constraints: z.array(Text(LIMITS.text)).max(20).default([]),
  notes: Text(LIMITS.text).default(""),
  createdAt: IsoDateSchema,
});
export type ContextProfile = z.infer<typeof ContextProfileSchema>;

export const CollectionSchema = z.object({ id: IdSchema, name: z.string().min(1).max(60), createdAt: IsoDateSchema });
export type Collection = z.infer<typeof CollectionSchema>;

/** Library metadata overlaid on a prompt version. `key` is `${projectId}:${promptId}` or a LibraryItem id. */
export const LibraryMetaSchema = z.object({
  key: z.string().min(1).max(200),
  favorite: z.boolean().default(false),
  archived: z.boolean().default(false),
  tags: z.array(Text(30)).max(12).default([]),
  collectionIds: z.array(IdSchema).max(12).default([]),
  updatedAt: IsoDateSchema,
});
export type LibraryMeta = z.infer<typeof LibraryMetaSchema>;

/** A prompt that does not belong to a project (imported, or saved straight into the library). */
export const LibraryItemSchema = z.object({
  id: IdSchema,
  title: z.string().min(1).max(80),
  text: z.string().min(1).max(LIMITS.promptMax),
  target: TargetFormatSchema,
  category: CategorySchema.default("general"),
  source: z.enum(["import", "manual"]).default("import"),
  createdAt: IsoDateSchema,
});
export type LibraryItem = z.infer<typeof LibraryItemSchema>;

/** One metered AI operation, kept locally for the usage dashboard. No prompt text. */
export const UsageEventSchema = z.object({
  id: IdSchema,
  at: IsoDateSchema,
  task: z.string().max(30),
  credits: z.number().min(0).max(1000),
  provider: z.string().max(60),
  providerKind: z.enum(["mock", "live"]),
  metered: z.boolean(),
  ok: z.boolean(),
  durationMs: z.number().min(0).max(600000).optional(),
  tokens: z.number().min(0).max(10_000_000).optional(),
});
export type UsageEvent = z.infer<typeof UsageEventSchema>;

export const BACKUP_FORMAT = "formiq-backup" as const;
export const BackupSchema = z.object({
  format: z.literal(BACKUP_FORMAT),
  version: z.union([z.literal(1), z.literal(2)]),
  exportedAt: IsoDateSchema,
  projects: z.array(z.unknown()).max(1000),
  templates: z.array(z.unknown()).max(500).default([]),
  settings: z.unknown().optional(),
  /** Added in backup version 2 */
  blueprintTemplates: z.array(z.unknown()).max(500).default([]),
  contexts: z.array(z.unknown()).max(200).default([]),
  collections: z.array(z.unknown()).max(200).default([]),
  libraryMeta: z.array(z.unknown()).max(20000).default([]),
  libraryItems: z.array(z.unknown()).max(2000).default([]),
});
export type Backup = z.infer<typeof BackupSchema>;
