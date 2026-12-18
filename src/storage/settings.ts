import { SettingsSchema, TemplateSchema } from "@/schemas";
import type { Settings, UserTemplate } from "@/schemas";
import { newId, nowIso } from "@/utils/id";
import { sanitizeInput, truncate } from "@/utils/text";
import { LIMITS } from "@/schemas";
import { STORES, deleteOne, getAll, getOne, putOne } from "./db";
import { emitStorageChange } from "./events";

export const THEME_KEY = "formiq-theme";

export async function getSettings(): Promise<Settings> {
  const raw = (await getOne(STORES.settings, "app")) as { key: string; value: unknown } | undefined;
  const r = SettingsSchema.safeParse(raw?.value ?? {});
  return r.success ? r.data : SettingsSchema.parse({});
}

export async function saveSettings(patch: Partial<Settings>): Promise<Settings> {
  const next = SettingsSchema.parse({ ...(await getSettings()), ...patch });
  await putOne(STORES.settings, { key: "app", value: next });
  try {
    localStorage.setItem(THEME_KEY, next.theme);
  } catch {
    /* ignore */
  }
  emitStorageChange();
  return next;
}

export async function listTemplates(): Promise<UserTemplate[]> {
  const raw = await getAll(STORES.templates);
  return raw
    .map((x) => TemplateSchema.safeParse(x))
    .flatMap((r) => (r.success ? [r.data] : []))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function saveTemplate(title: string, description: string): Promise<UserTemplate> {
  const t = TemplateSchema.parse({
    id: newId("t"),
    title: truncate(sanitizeInput(title).replace(/\s+/g, " "), 80) || "Untitled starting point",
    description: sanitizeInput(description).slice(0, LIMITS.descriptionMax),
    createdAt: nowIso(),
  });
  await putOne(STORES.templates, t);
  emitStorageChange();
  return t;
}

export async function deleteTemplate(id: string): Promise<void> {
  await deleteOne(STORES.templates, id);
  emitStorageChange();
}
