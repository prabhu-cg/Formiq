import type { z } from "zod";
import type { AiQualityResultSchema } from "@/schemas";
export type AiQualityResult = z.infer<typeof AiQualityResultSchema>;
