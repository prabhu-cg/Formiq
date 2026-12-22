"use client";

import { ChevronLeft, Copy, FolderX, LayoutTemplate, MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { ConfirmDialog, EmptyState, ErrorNotice } from "@/components/common/blocks";
import { LinkButton } from "@/components/common/link-button";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import * as E from "@/blueprint/edit";
import { generateBlueprint } from "@/blueprint/service";
import { addMoreQuestions, createSession, finish, isComplete, setDepth, toQaPairs } from "@/discovery/engine";
import { useEntitlements } from "@/entitlements/client";
import { mergeSeed } from "@/blueprint/seed";
import { templateSeed } from "@/blueprint/template-lookup";
import { addVersion, composeVersion, getProfile, isKnownProfile, makeRoom, removable } from "@/prompt-generator";
import { DEFAULT_CUSTOM_DISCOVERY, type Blueprint, type CustomDiscovery, type GeneratedPrompt } from "@/schemas";
import { newId } from "@/utils/id";
import { allowedDepth } from "@/components/workspace/composer";
import { fetchInitialQuestions, fetchMoreQuestions } from "@/discovery/service";
import { useProject } from "@/hooks/use-project";
import { analyzeDescription } from "@/intent/service";
import { LIMITS, type Depth, type IntentAnalysis, type Project, type SectionKey, type Stage } from "@/schemas";
import { duplicateProject, deleteProject } from "@/storage/projects";
import { saveTemplate } from "@/storage/settings";
import { AiError } from "@/utils/ai-client";
import { nowIso } from "@/utils/id";
import { sanitizeInput, truncate } from "@/utils/text";
import { BlueprintStage } from "./blueprint-stage";
import { DiscoveryStage } from "./discovery-stage";
import { PromptStage } from "./prompt-stage";
import { StageNav, stageAvailable } from "./stage-nav";
import { UnderstandStage } from "./understand-stage";

type Busy = "analyze" | "questions" | "blueprint" | null;
const msg = (e: unknown, fallback: string) => (e instanceof AiError ? e.userMessage : fallback);

function RenameDialog({ open, onOpenChange, name, onSave }: { open: boolean; onOpenChange: (o: boolean) => void; name: string; onSave: (n: string) => void }) {
  const [v, setV] = useState(name);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (v.trim()) {
              onSave(v);
              onOpenChange(false);
            }
          }}
        >
          <DialogHeader>
            <DialogTitle>Rename project</DialogTitle>
            <DialogDescription>Only the name changes.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-1.5">
            <Label htmlFor="pn">Project name</Label>
            <Input id="pn" value={v} onChange={(e) => setV(e.target.value)} maxLength={LIMITS.projectNameMax} autoFocus />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" disabled={!v.trim()}>Save name</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function ProjectPage({ id }: { id: string }) {
  const router = useRouter();
  const { load, saveState, update, flush, discardPending } = useProject(id);
  const [busy, setBusy] = useState<Busy>(null);
  const [error, setError] = useState<string | null>(null);
  const [regenerating, setRegenerating] = useState<SectionKey | null>(null);
  const [approving, setApproving] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [rebuildAsk, setRebuildAsk] = useState(false);
  const analyzeStarted = useRef(false);
  const { can, limit } = useEntitlements();
  const [full, setFull] = useState<{ version: GeneratedPrompt } | null>(null);

  const project = load.status === "ready" ? load.project : null;

  /** The newest in-memory project (state captured by a closure can be a render behind). */
  function latest(): Project {
    let cur!: Project;
    update((p) => ((cur = p), p));
    return cur ?? project!;
  }

  /* ---- 1. analyse the idea ---- */
  /** `then` carries on automatically so the user never has to click through the summary. */
  async function analyze(p: Project, then?: "questions" | "prompt") {
    setBusy("analyze");
    setError(null);
    let ok = false;
    try {
      const { data, meta } = await analyzeDescription(p.originalDescription);
      update((cur) => ({ ...cur, intent: data, intentProvider: { provider: meta.provider, kind: meta.kind }, stage: cur.stage === "idea" ? "understand" : cur.stage }));
      ok = true;
    } catch (e) {
      setError(msg(e, "Something went wrong while analysing your idea."));
    } finally {
      setBusy(null);
    }
    if (ok && then === "questions") await startQuestions();
    if (ok && then === "prompt") await buildBlueprint(undefined, true);
  }

  useEffect(() => {
    if (project && !project.intent && !analyzeStarted.current) {
      analyzeStarted.current = true;
      // "?fast=1" comes from "Just give me the prompt": skip the questions and assume the gaps.
      const fast = new URLSearchParams(window.location.search).get("fast") === "1";
      if (fast) window.history.replaceState(null, "", window.location.pathname);
      void Promise.resolve().then(() => analyze(project, fast ? "prompt" : "questions"));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project?.id, Boolean(project?.intent)]);

  if (load.status === "loading") {
    return (
      <div className="mx-auto max-w-[56rem] space-y-4 px-4 py-8 sm:px-6" aria-busy="true">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-11 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }
  if (load.status === "missing") {
    return (
      <div className="mx-auto max-w-[46rem] px-4 py-10 sm:px-6">
        <EmptyState icon={FolderX} title="This project isn't on this device" action={<LinkButton href="/app/projects">Go to My Projects</LinkButton>}>
          It may have been deleted, or it was created in another browser. If you have a backup file, restore it from Settings.
        </EmptyState>
      </div>
    );
  }
  if (load.status === "error" || !project) {
    return (
      <div className="mx-auto max-w-[46rem] px-4 py-10 sm:px-6">
        <ErrorNotice title="Couldn't open this project" onRetry={() => router.refresh()}>
          {load.status === "error" ? load.message : "Unknown error."}
        </ErrorNotice>
      </div>
    );
  }

  /* ---- stage resolution (never show a stage whose data is missing) ---- */
  let stage: Exclude<Stage, "idea"> = project.stage === "idea" ? "understand" : project.stage;
  if (stage === "prompt" && !(project.blueprint && project.prompts.length)) stage = project.blueprint ? "blueprint" : project.discovery ? "discovery" : "understand";
  if (stage === "blueprint" && !project.blueprint) stage = project.discovery ? "discovery" : "understand";
  if (stage === "discovery" && !project.discovery) stage = "understand";
  const view = { ...project, stage } as Project;

  const goStage = (s: Stage) => {
    if (!stageAvailable(project, s)) return;
    setError(null);
    update((p) => ({ ...p, stage: s }));
  };

  /* ---- 2. questions ---- */
  /** Build the blueprint. With `thenPrompt`, also approve it and write the first prompt in one go. */
  async function buildBlueprint(sessionOverride?: Project["discovery"], thenPrompt = false) {
    const p = latest();
    if (!p.intent) return;
    setBusy("blueprint");
    setError(null);
    try {
      const session = sessionOverride ?? p.discovery;
      const { data, meta } = await generateBlueprint(p.originalDescription, p.intent, session ? toQaPairs(session) : []);
      // Template content is added as "inferred" and never overrides what the user said.
      const { seed } = await templateSeed(p.templateId);
      const bp = seed ? mergeSeed(data, seed) : data;
      const blueprintProvider = { provider: meta.provider, kind: meta.kind };
      if (thenPrompt) {
        let overflow: GeneratedPrompt | null = null;
        update((cur) => {
          const r = withPrompt({ ...cur, blueprint: bp, blueprintProvider }, bp);
          if (r.status === "added") return r.project;
          overflow = r.version;
          return { ...r.base, stage: "blueprint" };
        });
        if (overflow) setFull({ version: overflow });
      } else {
        update((cur) => ({ ...cur, blueprint: bp, blueprintProvider, stage: "blueprint" }));
      }
      window.scrollTo({ top: 0 });
    } catch (e) {
      setError(msg(e, "Couldn't build the blueprint. Your answers are saved. Please try again."));
    } finally {
      setBusy(null);
    }
  }

  async function startQuestions() {
    const p = latest();
    if (!p.intent) return;
    const intent = p.intent as IntentAnalysis;
    if (p.discovery) {
      // Resuming keeps whatever depth the session was started with, even one a plan no longer includes.
      update((cur) => ({ ...cur, stage: "discovery", discovery: cur.discovery ? setDepth(cur.discovery, cur.depth, nowIso(), cur.customDiscovery) : cur.discovery }));
      return;
    }
    const depth = allowedDepth(p.depth, can);
    if (depth !== p.depth) {
      toast.info("That discovery depth is part of Pro, so Balanced is being used instead.");
      update((cur) => ({ ...cur, depth }));
    }
    const custom: CustomDiscovery | undefined = depth === "custom" ? (p.customDiscovery ?? DEFAULT_CUSTOM_DISCOVERY) : undefined;
    setBusy("questions");
    setError(null);
    try {
      const { data } = await fetchInitialQuestions(p.originalDescription, intent, depth, undefined, custom);
      const { focus } = await templateSeed(p.templateId);
      // A template tells discovery which topics matter most for this kind of project; it never skips discovery.
      const pool = focus.length ? data.questions.map((q) => (focus.includes(q.topic) ? { ...q, impact: Math.min(10, q.impact + 1), relevance: 1 } : q)) : data.questions;
      let session = createSession(depth, pool, nowIso(), custom);
      if (isComplete(session, intent)) {
        session = finish(session, nowIso());
        update((cur) => ({ ...cur, discovery: session }));
        toast.info("Your description already covers what matters. Building your prompt.");
        setBusy(null);
        await buildBlueprint(session, true);
        return;
      }
      update((cur) => ({ ...cur, discovery: session, stage: "discovery" }));
    } catch (e) {
      setError(msg(e, "Couldn't get the questions. Please try again."));
    } finally {
      setBusy(null);
    }
  }

  async function moreQuestions(): Promise<number> {
    const p = project!;
    if (!p.discovery || !p.intent) return 0;
    setBusy("questions");
    setError(null);
    let added = 0;
    try {
      const reqDepth = p.discovery.depth === "custom" && can("discovery_custom") ? "custom" : can("discovery_thorough") ? "thorough" : "balanced";
      const { data } = await fetchMoreQuestions(p.originalDescription, p.intent, p.discovery, undefined, reqDepth);
      update((cur) => {
        if (!cur.discovery) return cur;
        const r = addMoreQuestions(cur.discovery, data.questions, nowIso());
        added = r.added;
        return { ...cur, discovery: r.session };
      });
    } catch (e) {
      setError(msg(e, "Couldn't get more questions. Please try again."));
      added = -1;
    } finally {
      setBusy(null);
    }
    return Math.max(added, 0) || (added === -1 ? 1 : 0);
  }

  // First build goes straight to the prompt; rebuilding an existing blueprint asks first and returns to review.
  const requestBuild = () => (project.blueprint ? setRebuildAsk(true) : void buildBlueprint(undefined, true));

  /* ---- 3. blueprint ---- */
  async function regenerateSection(section: SectionKey) {
    const p = project!;
    if (!p.intent || !p.blueprint) return;
    setRegenerating(section);
    setError(null);
    try {
      const { data } = await generateBlueprint(p.originalDescription, p.intent, p.discovery ? toQaPairs(p.discovery) : [], section);
      update((cur) => (cur.blueprint ? { ...cur, blueprint: E.mergeRegeneratedSection(cur.blueprint, data, section) } : cur));
      toast.success("Section regenerated. Your confirmed lines were kept.");
    } catch (e) {
      setError(msg(e, "Couldn't regenerate that section. It's unchanged."));
    } finally {
      setRegenerating(null);
    }
  }

  /** Add a version, respecting the plan's history limit. When full, the user decides what to delete. */
  function commitVersion(v: GeneratedPrompt) {
    const r = addVersion(project!, v, limit("versionHistory"));
    if (r.status === "added") update(() => r.project);
    else setFull({ version: v });
  }

  /** Approve a blueprint and compose its prompt. Pure: returns the project to save, or the version that did not fit. */
  function withPrompt(cur: Project, blueprint: Blueprint): { status: "added"; project: Project } | { status: "full"; version: GeneratedPrompt; base: Project } {
    const revision = (cur.blueprintHistory.at(-1)?.revision ?? 0) + 1;
    const bp = E.approve(blueprint, revision);
    const snapshot = { id: newId("snap"), revision, at: nowIso(), blueprint: structuredClone(bp) };
    const history = [...cur.blueprintHistory, snapshot].slice(-limit("blueprintSnapshots"));
    const profile = isKnownProfile(cur.targetFormat) && !(getProfile(cur.targetFormat).requires && !can(getProfile(cur.targetFormat).requires!)) ? cur.targetFormat : "general";
    const style = bp.output.detailLevel === "comprehensive" && !can("model_advanced") ? "detailed" : bp.output.detailLevel;
    const version = composeVersion(bp, cur.intent, profile, style);
    const base = { ...cur, blueprint: bp, blueprintHistory: history, stage: "prompt" as const };
    const r = addVersion(base, version, limit("versionHistory"));
    return r.status === "added" ? { status: "added", project: r.project } : { status: "full", version, base };
  }

  function approveAndGenerate() {
    setApproving(true);
    const cur = project!;
    if (!cur.blueprint) return setApproving(false);
    const r = withPrompt(cur, cur.blueprint);
    if (r.status === "added") update(() => r.project);
    else {
      update(() => ({ ...r.base, stage: cur.prompts.length ? "prompt" : "blueprint" }));
      setFull({ version: r.version });
    }
    window.scrollTo({ top: 0 });
    setApproving(false);
  }

  const saveLabel = saveState === "saving" ? "Saving…" : saveState === "error" ? "Couldn't save" : "Saved on this device";

  return (
    <div>
      <div className="border-b bg-background">
        <div className="mx-auto flex max-w-[78rem] items-center gap-3 px-4 pt-4 pb-2.5 sm:px-6 lg:px-10">
          <Link href="/app/projects" aria-label="Back to My Projects" className="grid size-8 shrink-0 place-items-center rounded-md border text-muted-foreground hover:bg-[var(--state-hover)]">
            <ChevronLeft className="size-4" aria-hidden />
          </Link>
          <h1 className="min-w-0 flex-1 truncate text-lg leading-tight">{project.name}</h1>
          <span role="status" className={`tabular hidden text-xs sm:inline ${saveState === "error" ? "font-semibold text-destructive" : "text-muted-foreground"}`}>{saveLabel}</span>
          {saveState === "error" && <Button size="sm" variant="outline" onClick={() => void flush()}>Retry save</Button>}
          <DropdownMenu>
            <DropdownMenuTrigger render={<Button variant="ghost" size="icon" aria-label="Project actions" />}>
              <MoreHorizontal />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuItem onClick={() => setRenaming(true)}><Pencil /> Rename</DropdownMenuItem>
              <DropdownMenuItem
                onClick={async () => {
                  try {
                    await flush();
                    const c = await duplicateProject(project.id);
                    toast.success("Duplicated", { action: { label: "Open copy", onClick: () => router.push(`/app/project/${c.id}`) } });
                  } catch (e) {
                    toast.error((e as Error).message);
                  }
                }}
              >
                <Copy /> Duplicate
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={async () => {
                  try {
                    await saveTemplate(truncate(project.name, 60), sanitizeInput(project.originalDescription));
                    toast.success("Saved to Templates");
                  } catch (e) {
                    toast.error((e as Error).message);
                  }
                }}
              >
                <LayoutTemplate /> Save idea as a starting point
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive" onClick={() => setDeleting(true)}><Trash2 /> Delete…</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
      <StageNav project={view} onGo={goStage} />

      {stage === "understand" && (
        <UnderstandStage
          project={project}
          busy={busy}
          error={error}
          onRetry={() => void analyze(project, "questions")}
          onPatchIntent={(patch) => update((p) => (p.intent ? { ...p, intent: { ...p.intent, ...patch } } : p))}
          onStart={() => void startQuestions()}
          onDepth={(d: Depth) => update((p) => ({ ...p, depth: d }))}
          onCustom={(c: CustomDiscovery) => update((p) => ({ ...p, depth: "custom", customDiscovery: c }))}
          onReanalyze={() => void analyze(project)}
        />
      )}
      {stage === "discovery" && project.intent && project.discovery && (
        <DiscoveryStage project={project} update={update} busy={busy} error={error} onBuild={requestBuild} onMore={moreQuestions} />
      )}
      {stage === "blueprint" && project.blueprint && (
        <BlueprintStage project={project} update={update} regenerating={regenerating} error={error} onRegenerate={(s) => void regenerateSection(s)} onApprove={approveAndGenerate} onGoPrompt={() => goStage("prompt")} approving={approving} />
      )}
      {stage === "prompt" && project.blueprint && project.prompts.length > 0 && <PromptStage project={project} update={update} onGoBlueprint={(sec) => { goStage("blueprint"); if (sec) setTimeout(() => document.getElementById(`bp-${sec}`)?.scrollIntoView({ behavior: "smooth", block: "start" }), 200); }} onCommit={commitVersion} onRefine={() => goStage(project.discovery ? "discovery" : "understand")} />}

      <RenameDialog key={String(renaming)} open={renaming} onOpenChange={setRenaming} name={project.name} onSave={(n) => update((p) => ({ ...p, name: truncate(sanitizeInput(n).replace(/\s+/g, " "), LIMITS.projectNameMax) }))} />
      <ConfirmDialog
        open={deleting}
        onOpenChange={setDeleting}
        title={`Delete “${truncate(project.name, 40)}”?`}
        description="This removes the project, its answers, blueprint and prompts from this device. It can't be undone."
        confirmLabel="Delete project"
        destructive
        onConfirm={async () => {
          discardPending();
          await deleteProject(project.id);
          toast.success("Project deleted");
          router.push("/app/projects");
        }}
      />
      <ConfirmDialog
        open={full !== null}
        onOpenChange={(o) => !o && setFull(null)}
        title="Version history is full"
        description={
          removable(project).length > 0
            ? `This plan keeps up to ${limit("versionHistory")} versions per project. To save this one, the oldest version that isn't pinned, named or in use will be deleted. Nothing is removed unless you confirm. You could also pin or name versions you want to keep, or upgrade for a longer history.`
            : "Every version is pinned, named or in use, so nothing can be removed automatically. Delete a version yourself from the version list, or upgrade for a longer history."
        }
        confirmLabel={removable(project).length > 0 ? "Delete oldest and save" : "OK"}
        destructive={removable(project).length > 0}
        onConfirm={() => {
          if (!full || removable(project).length === 0) return;
          const room = makeRoom(project);
          const r = addVersion(room.project, full.version, limit("versionHistory"));
          if (r.status === "added") update(() => r.project);
        }}
      />
      <ConfirmDialog
        open={rebuildAsk}
        onOpenChange={setRebuildAsk}
        title="Rebuild the blueprint?"
        description="You already have a blueprint for this project. Rebuilding replaces it, including any edits you made. To keep your edits, cancel and open the Blueprint step instead."
        confirmLabel="Rebuild blueprint"
        destructive
        onConfirm={() => buildBlueprint(undefined, false)}
      />
    </div>
  );
}
