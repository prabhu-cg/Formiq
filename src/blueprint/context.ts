import type { Blueprint, ContextProfile } from "@/schemas";
import { addItem, setField } from "./edit";

/**
 * Apply a saved context profile (audience, environment, tone, language, constraints, notes). The user wrote the
 * profile, so what it contributes counts as confirmed. By default it only fills what is empty; nothing the user
 * already set in this project is overwritten.
 */
export function applyContext(bp: Blueprint, ctx: ContextProfile, mode: "fill" | "replace" = "fill"): Blueprint {
  let out = bp;
  const put = (path: Parameters<typeof setField>[1], text: string, current: string) => {
    if (text.trim() && (mode === "replace" || !current.trim())) out = setField(out, path, text);
  };
  put("context.audience", ctx.audience, out.context.audience.text);
  put("context.environment", ctx.environment, out.context.environment.text);
  put("output.tone", ctx.tone, out.output.tone.text);
  put("output.language", ctx.language, out.output.language.text);
  put("overview.background", ctx.notes, out.overview.background.text);
  for (const c of ctx.constraints) out = addItem(out, "requirements.constraints", c, "confirmed");
  return out;
}
