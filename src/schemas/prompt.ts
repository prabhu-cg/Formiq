import { z } from "zod";
import { DetailLevelSchema, IdSchema, IsoDateSchema, LIMITS, TargetFormatSchema } from "./common";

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
});
export type GeneratedPrompt = z.infer<typeof GeneratedPromptSchema>;
