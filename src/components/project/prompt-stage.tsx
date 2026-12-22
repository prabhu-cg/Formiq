"use client";

import { NativeSelect } from "@/components/ui/native-select";
import { Check, ChevronDown, Copy, Download, FileText, Loader2, Pencil, RefreshCw, SpellCheck, X } from "lucide-react";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ConfirmDialog, MockNotice, formatDate } from "@/components/common/blocks";
import { useSettings } from "@/hooks/use-projects";
import { useEntitlements } from "@/entitlements/client";
import { FEATURE_INFO } from "@/entitlements/plans";
import { Segmented } from "@/components/common/segmented";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Textarea } from "@/components/ui/textarea";
import { STYLES, STYLE_ORDER, TARGET_LABELS, TARGET_NOTES, addVersion, composeVersion, deleteVersion, downloadFile, duplicateVersion, exportFileName, getProfile, listProfiles, makeRoom, makeVersion, removable, restoreVersion, saveEdit as saveEditVersion, setActiveVersion, toMarkdown, toText, updateVersionMeta } from "@/prompt-generator";
import { refinePromptWithAi } from "@/prompt-generator/service";
import { assessQuality } from "@/quality/score";
import { LIMITS, type AiQualityReport, type DetailLevel, type GeneratedPrompt, type Project, type SectionKey, type TargetFormat, type VariationKind } from "@/schemas";
import { AiError } from "@/utils/ai-client";
import { copyText } from "@/utils/clipboard";
import { cn } from "@/lib/utils";
import { AiQualityCard } from "./ai-quality-card";
import { QualityPanel } from "./quality-panel";
import { VariationsPanel } from "./variations-panel";
import { VersionsPanel } from "./versions-panel";

type Update = (fn: (p: Project) => Project) => void;

export function PromptStage({ project, update, onGoBlueprint, onCommit, onRefine }: { project: Project; update: Update; onGoBlueprint: (section?: SectionKey) => void; onCommit: (v: GeneratedPrompt) => void; onRefine?: () => void }) {
  const { can, limit } = useEntitlements();
  const { settings } = useSettings();
  const router = useRouter();
  const [pending, setPending] = useState<GeneratedPrompt | null>(null);
  const bp = project.blueprint!;
  const active = project.prompts.find((p) => p.id === project.activePromptId) ?? project.prompts[0];
  const [view, setView] = useState<"prompt" | "quality">("prompt");
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [copied, setCopied] = useState(false);
  const [refining, setRefining] = useState(false);
  const [notes, setNotes] = useState<{ lines: string[]; mock: boolean } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const report = useMemo(() => assessQuality(bp, active.text, project.intent), [bp, active.text, project.intent]);
  /** Add through the plan's history limit. If full, ask before deleting anything. */
  function add(r: ReturnType<typeof addVersion>) {
    if (r.status === "added") return update(() => r.project);
    setPending(r.version);
  }

  const regenerate = (target: TargetFormat = active.target, detail: DetailLevel = active.detail) => {
    setEditing(false);
    setNotes(null);
    onCommit(composeVersion(bp, project.intent, target, detail, { parent: active }));
  };

  const hidden = new Set(settings.hiddenProfiles ?? []);
  const profiles = listProfiles().filter((p) => !hidden.has(p.id) || p.id === active.target);
  const lockedMsg = (f: keyof typeof FEATURE_INFO) => toast.info(`${FEATURE_INFO[f].label} is part of Pro`, { description: FEATURE_INFO[f].blurb, action: { label: "See plans", onClick: () => router.push("/app/upgrade") } });

  async function copy() {
    const ok = await copyText(active.text);
    if (!ok) return toast.error("Couldn't copy automatically. Select the text and copy it.");
    setCopied(true);
    toast.success("Prompt copied");
    setTimeout(() => setCopied(false), 1800);
  }

  async function refine() {
    setRefining(true);
    setError(null);
    try {
      const { data, meta } = await refinePromptWithAi(active.text, active.target, bp);
      onCommit(makeVersion({ bp, intent: project.intent, text: data.prompt, target: active.target, style: active.detail, kind: "refined", parent: active, aiRefined: true, refinedBy: meta.provider }));
      setNotes({ lines: data.notes, mock: meta.kind === "mock" });
    } catch (e) {
      setError(e instanceof AiError ? e.userMessage : "Couldn't refine the prompt. Your current prompt is unchanged.");
    } finally {
      setRefining(false);
    }
  }

  function saveEdit() {
    const t = draft.trim().slice(0, LIMITS.promptMax);
    if (!t) return;
    if (t === active.text) return setEditing(false);
    add(saveEditVersion(project, active.id, t, limit("versionHistory"), bp, project.intent));
    setEditing(false);
    toast.success("Saved as a new version. The previous one is unchanged.");
  }

  const exportAs = (kind: "md" | "txt") => {
    if (kind === "md") downloadFile(exportFileName(project, active, "md"), toMarkdown(project, active, report), "text/markdown");
    else downloadFile(exportFileName(project, active, "txt"), toText(active), "text/plain");
  };

  return (
    <div className="mx-auto w-full max-w-[78rem] px-4 py-6 sm:px-6 lg:px-10 lg:py-9">
      <div className="mb-4 lg:hidden">
        <Segmented label="Prompt view" value={view} onChange={setView} options={[{ value: "prompt", label: "Prompt" }, { value: "quality", label: `Quality ${report.overall}` }]} className="w-full [&>button]:flex-1" />
      </div>
      <div className="grid gap-x-12 gap-y-8 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <section aria-label="Your prompt" className={cn("min-w-0", view !== "prompt" && "max-lg:hidden")}>
          <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
            <div>
              <h2 className="text-xl">Your prompt</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                {TARGET_LABELS[active.target]} · {active.edited ? "edited by you" : active.aiRefined ? "refined with AI" : "built from your blueprint"} · <time dateTime={active.createdAt}>{formatDate(active.createdAt)}</time>
              </p>
            </div>
          </header>

          {!project.discovery && onRefine && (
            <p role="status" className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border bg-muted px-3.5 py-2.5 text-sm">
              <span className="font-semibold">Built without questions, so gaps are filled with assumptions.</span>
              <button type="button" onClick={onRefine} className="font-bold text-primary-text underline">Answer a few to sharpen it</button>
            </p>
          )}

          {!bp.approved && (
            <p role="status" className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border bg-warn-bg px-3.5 py-2.5 text-sm text-warn">
              <span className="font-semibold">The blueprint has changed since this prompt was written.</span>
              <button type="button" onClick={() => onGoBlueprint()} className="font-bold underline">Review and approve it again</button>
            </p>
          )}

          <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-3">
            <div className="grid gap-1">
              <label htmlFor="profile" className="text-sm font-semibold">Written for</label>
              <NativeSelect
                id="profile"
                value={active.target}
                onChange={(e) => {
                  const p = getProfile(e.target.value);
                  if (p.requires && !can(p.requires)) return void lockedMsg(p.requires);
                  if (e.target.value !== active.target) regenerate(e.target.value);
                }}
                
              >
                {(["chat", "general", "coding", "builder"] as const).flatMap((g) => {
                  const list = profiles.filter((p) => (g === "general" ? p.group === "general" : p.group === g));
                  return list.length ? [<optgroup key={g} label={{ chat: "Chat assistants", general: "Any AI", coding: "Coding assistants", builder: "Website builders" }[g]}>{list.map((p) => <option key={p.id} value={p.id}>{p.label}{p.requires && !can(p.requires) ? " (Pro)" : ""}</option>)}</optgroup>] : [];
                })}
              </NativeSelect>
            </div>
            <div className="grid gap-1">
              <span className="text-sm font-semibold" id="style-l">Style</span>
              <Segmented
                label="Style"
                value={active.detail}
                onChange={(d) => {
                  if (d === active.detail) return;
                  if (d === "comprehensive" && !can("model_advanced")) return void lockedMsg("model_advanced");
                  regenerate(active.target, d);
                }}
                options={STYLE_ORDER.map((d) => ({ value: d, label: STYLES[d].label + (d === "comprehensive" && !can("model_advanced") ? " (Pro)" : "") }))}
              />
            </div>
          </div>
          <p className="mt-2 max-w-[var(--measure)] text-xs text-muted-foreground">
            {TARGET_NOTES[active.target]} {STYLES[active.detail].hint}. This changes layout only. Formiq hasn&rsquo;t tested how any specific model performs with it.
          </p>

          {!editing && (
            <div className="mt-5 flex flex-wrap items-center gap-2">
              <Button size="lg" onClick={() => void copy()}>
                {copied ? <Check data-icon="inline-start" /> : <Copy data-icon="inline-start" />}
                {copied ? "Copied" : "Copy prompt"}
              </Button>
              <Button variant="outline" onClick={() => (setDraft(active.text), setEditing(true))}><Pencil data-icon="inline-start" /> Edit</Button>
              <Button variant="outline" onClick={() => regenerate()} title="Rebuild from the blueprint">
                <RefreshCw data-icon="inline-start" /> Regenerate
              </Button>
              <Button variant="outline" onClick={() => void refine()} disabled={refining} title="Ask the AI to tighten wording without changing your requirements">
                {refining ? <Loader2 className="animate-spin" data-icon="inline-start" /> : <SpellCheck data-icon="inline-start" />}
                Refine with AI
              </Button>
              <DropdownMenu>
                <DropdownMenuTrigger render={<Button variant="outline" />}>
                  <Download data-icon="inline-start" /> Export <ChevronDown data-icon="inline-end" />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" className="w-52">
                  <DropdownMenuItem onClick={() => exportAs("md")}><FileText /> Markdown (.md)</DropdownMenuItem>
                  <DropdownMenuItem onClick={() => exportAs("txt")}><FileText /> Plain text (.txt)</DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          )}

          <div className="mt-4">
            {editing ? (
              <div>
                <label htmlFor="prompt-edit" className="sr-only">Edit prompt</label>
                <Textarea id="prompt-edit" value={draft} onChange={(e) => setDraft(e.target.value)} rows={18} maxLength={LIMITS.promptMax} className="prompt-text min-h-96 w-full" autoFocus />
                <div className="mt-2 flex flex-wrap gap-2">
                  <Button onClick={saveEdit} disabled={!draft.trim()}><Check data-icon="inline-start" /> Save edit</Button>
                  <Button variant="ghost" onClick={() => setEditing(false)}><X data-icon="inline-start" /> Cancel</Button>
                  <span className="tabular ml-auto self-center text-xs text-muted-foreground">{draft.length.toLocaleString()} characters</span>
                </div>
              </div>
            ) : (
              <pre tabIndex={0} aria-label="Generated prompt text" className="prompt-text max-h-[30rem] min-h-48 overflow-auto rounded-2xl border bg-panel p-4 break-words whitespace-pre-wrap">{active.text}</pre>
            )}
          </div>

          {error && <p role="alert" className="mt-3 text-sm font-medium text-destructive">{error}</p>}
          {notes && (
            <div role="status" className="mt-3 rounded-xl border bg-panel p-3 text-sm">
              <p className="font-semibold">AI refinement applied. Your previous version is kept below.</p>
              {notes.lines.length > 0 && <ul className="mt-1 list-disc space-y-0.5 pl-5 text-muted-foreground">{notes.lines.map((n, i) => <li key={i}>{n}</li>)}</ul>}
              {notes.mock && <MockNotice className="mt-2" />}
              <p className="mt-2 text-xs text-muted-foreground">Read it before using it. AI can reword things in ways you didn&rsquo;t intend.</p>
            </div>
          )}

          <VariationsPanel
            bp={bp}
            profile={active.target}
            style={active.detail}
            onSave={(kind: VariationKind) => {
              add(addVersion(project, composeVersion(bp, project.intent, active.target, active.detail, { variation: kind, parent: active }), limit("versionHistory")));
              toast.success("Saved as a new version");
            }}
          />

          <VersionsPanel
            project={project}
            active={active}
            onUse={(id) => update((p) => setActiveVersion(p, id))}
            onRestore={(id) => add(restoreVersion(project, id, limit("versionHistory"), bp, project.intent))}
            onDuplicate={(id) => add(duplicateVersion(project, id, limit("versionHistory"), bp, project.intent))}
            onDelete={(id) => update((p) => deleteVersion(p, id))}
            onMeta={(id, patch) => update((p) => updateVersionMeta(p, id, patch))}
          />

          <ConfirmDialog
            open={pending !== null}
            onOpenChange={(o) => !o && setPending(null)}
            title="Version history is full"
            description={removable(project).length > 0 ? `This plan keeps up to ${limit("versionHistory")} versions. To save this one, the oldest version that is not pinned, named or in use will be deleted. Nothing is deleted unless you confirm.` : "Every version is pinned, named or in use. Delete one yourself from the list, or upgrade for a longer history."}
            confirmLabel={removable(project).length > 0 ? "Delete oldest and save" : "OK"}
            destructive={removable(project).length > 0}
            onConfirm={() => {
              if (!pending || removable(project).length === 0) return;
              const r = addVersion(makeRoom(project).project, pending, limit("versionHistory"));
              if (r.status === "added") update(() => r.project);
            }}
          />
        </section>

        <aside aria-label="Quality assessment" className={cn("min-w-0 lg:border-l lg:pl-10", view !== "quality" && "max-lg:hidden")}>
          <QualityPanel report={report} onGoBlueprint={onGoBlueprint} />
          <div className="mt-6">
            <AiQualityCard blueprint={bp} version={active} onSave={(r: AiQualityReport) => update((p) => ({ ...p, aiQuality: r, prompts: p.prompts.map((x) => (x.id === active.id ? { ...x, aiQuality: r } : x)) }))} />
          </div>
        </aside>
      </div>
    </div>
  );
}
