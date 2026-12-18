import { ProjectSchema } from "@/schemas";
import type { Depth, GeneratedPrompt, Project, TargetFormat } from "@/schemas";
import { newId, nowIso } from "@/utils/id";
import { deriveProjectName, sanitizeInput, truncate } from "@/utils/text";
import { LIMITS } from "@/schemas";
import { STORES, deleteOne, getAll, getOne, putOne, clearStores } from "./db";
import { emitStorageChange } from "./events";

function parseProject(x: unknown): Project | null {
  const r = ProjectSchema.safeParse(x);
  return r.success ? r.data : null;
}

/** All valid projects, newest first. Records that fail validation are skipped, never thrown on. */
export async function listProjects(): Promise<Project[]> {
  const raw = await getAll(STORES.projects);
  return raw.map(parseProject).filter((p): p is Project => p !== null).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function getProject(id: string): Promise<Project | null> {
  const raw = await getOne(STORES.projects, id);
  return raw ? parseProject(raw) : null;
}

/** Validate and persist. Throws if the project does not match the schema, so bad data never reaches disk. */
export async function saveProject(project: Project, opts: { touch?: boolean; silent?: boolean } = {}): Promise<Project> {
  const next = opts.touch === false ? project : { ...project, updatedAt: nowIso() };
  const valid = ProjectSchema.parse(next);
  await putOne(STORES.projects, valid);
  if (!opts.silent) emitStorageChange();
  return valid;
}

export async function createProject(input: { description: string; depth: Depth; targetFormat: TargetFormat }): Promise<Project> {
  const description = sanitizeInput(input.description);
  if (description.length < LIMITS.descriptionMin) throw new Error("Description is too short.");
  if (description.length > LIMITS.descriptionMax) throw new Error("Description is too long.");
  const now = nowIso();
  const project: Project = {
    id: newId("p"),
    name: deriveProjectName(description),
    createdAt: now,
    updatedAt: now,
    originalDescription: description,
    stage: "understand",
    depth: input.depth,
    targetFormat: input.targetFormat,
    prompts: [],
  };
  return saveProject(project, { touch: false });
}

export async function renameProject(id: string, name: string): Promise<Project> {
  const p = await getProject(id);
  if (!p) throw new Error("Project not found.");
  const clean = truncate(sanitizeInput(name).replace(/\s+/g, " "), LIMITS.projectNameMax);
  if (!clean) throw new Error("Name cannot be empty.");
  const saved = await saveProject({ ...p, name: clean });
  return saved;
}

export async function duplicateProject(id: string): Promise<Project> {
  const p = await getProject(id);
  if (!p) throw new Error("Project not found.");
  const now = nowIso();
  const copy: Project = { ...structuredClone(p), id: newId("p"), name: truncate(`${p.name} (copy)`, LIMITS.projectNameMax), createdAt: now, updatedAt: now };
  return saveProject(copy, { touch: false });
}

export async function deleteProject(id: string): Promise<void> {
  await deleteOne(STORES.projects, id);
  emitStorageChange();
}

export interface LibraryEntry {
  projectId: string;
  projectName: string;
  prompt: GeneratedPrompt;
  isActive: boolean;
}

/** Every generated prompt across all projects, newest first. */
export async function listLibrary(): Promise<LibraryEntry[]> {
  const projects = await listProjects();
  return projects
    .flatMap((p) => p.prompts.map((prompt) => ({ projectId: p.id, projectName: p.name, prompt, isActive: p.activePromptId === prompt.id })))
    .sort((a, b) => b.prompt.createdAt.localeCompare(a.prompt.createdAt));
}

/** Delete every project, template and setting stored by Formiq, including the theme preference. */
export async function deleteAllData(): Promise<void> {
  await clearStores([STORES.projects, STORES.templates, STORES.settings]);
  try {
    if (typeof localStorage !== "undefined") for (const k of Object.keys(localStorage)) if (k.startsWith("formiq")) localStorage.removeItem(k);
  } catch {
    /* ignore */
  }
  emitStorageChange();
}
