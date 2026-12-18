import { z } from "zod";
import { BlueprintSchema } from "./blueprint";
import {
  DepthSchema,
  IdSchema,
  IsoDateSchema,
  LIMITS,
  TargetFormatSchema,
} from "./common";
import { DiscoverySessionSchema } from "./discovery";
import { IntentAnalysisSchema } from "./intent";
import { GeneratedPromptSchema } from "./prompt";
import { QualityReportSchema } from "./quality";

export const STAGES = ["idea", "understand", "discovery", "blueprint", "prompt"] as const;
export const StageSchema = z.enum(STAGES);
export type Stage = z.infer<typeof StageSchema>;

export const ProviderInfoSchema = z.object({
  provider: z.string().max(60),
  kind: z.enum(["mock", "live"]),
});
export type ProviderInfo = z.infer<typeof ProviderInfoSchema>;

export const ProjectSchema = z.object({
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
  theme: z.enum(["system", "light", "dark"]).default("system"),
  defaultDepth: DepthSchema.default("balanced"),
  defaultTarget: TargetFormatSchema.default("general"),
  onboardingDismissed: z.boolean().default(false),
});
export type Settings = z.infer<typeof SettingsSchema>;

export const BACKUP_FORMAT = "formiq-backup" as const;
export const BackupSchema = z.object({
  format: z.literal(BACKUP_FORMAT),
  version: z.literal(1),
  exportedAt: IsoDateSchema,
  projects: z.array(z.unknown()).max(1000),
  templates: z.array(z.unknown()).max(500).default([]),
  settings: z.unknown().optional(),
});
export type Backup = z.infer<typeof BackupSchema>;
