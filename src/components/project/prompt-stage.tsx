"use client";

import { Check, ChevronDown, Copy, Download, FileText, Loader2, Pencil, RefreshCw, SpellCheck, X } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { MockNotice, formatDate } from "@/components/common/blocks";
import { Segmented } from "@/components/common/segmented";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Textarea } from "@/components/ui/textarea";
import { TARGET_LABELS, TARGET_NOTES, downloadFile, exportFileName, generatePrompt, toMarkdown, toText } from "@/prompt-generator";
import { refinePromptWithAi } from "@/prompt-generator/service";
import { assessQuality } from "@/quality/score";
import { DETAIL_LEVELS, LIMITS, TARGET_FORMATS, type DetailLevel, type GeneratedPrompt, type Project, type TargetFormat } from "@/schemas";
import { AiError } from "@/utils/ai-client";
import { copyText } from "@/utils/clipboard";
import { newId, nowIso } from "@/utils/id";
import { cn } from "@/lib/utils";
import { QualityPanel } from "./quality-panel";

type Update = (fn: (p: Project) => Project) => void;

export function PromptStage({ project, update, onGoBlueprint }: { project: Project; update: Update; onGoBlueprint: () => void }) {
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
  const history = project.prompts.filter((p) => p.id !== active.id);
  const isPlain = !active.edited && !active.aiRefined;

  /** Add a new prompt version. Plain (untouched) generations are replaced; edited or refined ones are kept in history. */
  function commit(next: GeneratedPrompt, replaceActive: boolean) {
    update((p) => {
      const base = replaceActive ? p.prompts.filter((x) => x.id !== active.id) : p.prompts;
      return { ...p, prompts: [next, ...base].slice(0, 50), activePromptId: next.id, targetFormat: next.target, quality: assessQuality(p.blueprint!, next.text, p.intent), stage: "prompt" };
    });
  }

  const regenerate = (target: TargetFormat = active.target, detail: DetailLevel = active.detail) => {
    setEditing(false);
    setNotes(null);
    commit(generatePrompt(bp, target, detail), isPlain);
  };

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
      commit({ id: newId("pr"), target: active.target, text: data.prompt, detail: active.detail, createdAt: nowIso(), edited: false, aiRefined: true, refinedBy: meta.provider }, false);
      setNotes({ lines: data.notes, mock: meta.kind === "mock" });
    } catch (e) {
      setError(e instanceof AiError ? e.userMessage : "Couldn't refine the prompt. Your current prompt is unchanged.");
    } finally {
      setRefining(false);
    }
  }

  function saveEdit() {
    const t = draft.trim();
    if (!t) return;
    if (t === active.text) return setEditing(false);
    update((p) => ({
      ...p,
      prompts: p.prompts.map((x) => (x.id === active.id ? { ...x, text: t.slice(0, LIMITS.promptMax), edited: true } : x)),
      quality: assessQuality(p.blueprint!, t, p.intent),
    }));
    setEditing(false);
    toast.success("Edit saved");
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

          {!bp.approved && (
            <p role="status" className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border bg-warn-bg px-3.5 py-2.5 text-sm text-warn">
              <span className="font-semibold">The blueprint has changed since this prompt was written.</span>
              <button type="button" onClick={onGoBlueprint} className="font-bold underline">Review and approve it again</button>
            </p>
          )}

          <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-3">
            <Segmented label="Prompt format" value={active.target} onChange={(t) => t !== active.target && regenerate(t)} options={TARGET_FORMATS.map((t) => ({ value: t, label: t === "general" ? "General" : t === "chatgpt" ? "ChatGPT" : t === "claude" ? "Claude" : "Gemini" }))} />
            <Segmented label="Level of detail" value={active.detail} onChange={(d) => d !== active.detail && regenerate(active.target, d)} options={DETAIL_LEVELS.map((d) => ({ value: d, label: d[0].toUpperCase() + d.slice(1) }))} />
          </div>
          <p className="mt-2 max-w-[var(--measure)] text-xs text-muted-foreground">
            {TARGET_NOTES[active.target]} This changes layout only. Formiq hasn&rsquo;t tested how any specific model performs with it.
          </p>

          {!editing && (
            <div className="mt-5 flex flex-wrap items-center gap-2">
              <Button size="lg" className="h-9 px-4 font-bold" onClick={() => void copy()}>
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
              <pre tabIndex={0} aria-label="Generated prompt text" className="prompt-text max-h-[30rem] min-h-48 overflow-auto rounded-lg border bg-panel p-4 break-words whitespace-pre-wrap">{active.text}</pre>
            )}
          </div>

          {error && <p role="alert" className="mt-3 text-sm font-medium text-destructive">{error}</p>}
          {notes && (
            <div role="status" className="mt-3 rounded-lg border bg-panel p-3 text-sm">
              <p className="font-semibold">AI refinement applied. Your previous version is kept below.</p>
              {notes.lines.length > 0 && <ul className="mt-1 list-disc space-y-0.5 pl-5 text-muted-foreground">{notes.lines.map((n, i) => <li key={i}>{n}</li>)}</ul>}
              {notes.mock && <MockNotice className="mt-2" />}
              <p className="mt-2 text-xs text-muted-foreground">Read it before using it. AI can reword things in ways you didn&rsquo;t intend.</p>
            </div>
          )}

          {history.length > 0 && (
            <section aria-labelledby="hist-h" className="mt-10">
              <h3 id="hist-h" className="text-base font-bold">Earlier versions ({history.length})</h3>
              <ul className="ledger mt-1">
                {history.map((h) => (
                  <li key={h.id} className="flex items-start gap-3 py-3">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold">{TARGET_LABELS[h.target]}{h.edited ? " · edited" : ""}{h.aiRefined ? " · AI-refined" : ""}</p>
                      <p className="mt-0.5 line-clamp-1 text-sm text-muted-foreground">{h.text.replace(/\s+/g, " ")}</p>
                      <p className="mt-0.5 text-xs text-muted-foreground"><time dateTime={h.createdAt}>{formatDate(h.createdAt)}</time></p>
                    </div>
                    <Button variant="outline" size="sm" onClick={() => update((p) => ({ ...p, activePromptId: h.id, targetFormat: h.target, quality: assessQuality(p.blueprint!, h.text, p.intent) }))}>Use this</Button>
                    <Button variant="ghost" size="icon-sm" aria-label="Copy this version" onClick={async () => ((await copyText(h.text)) ? toast.success("Copied") : toast.error("Couldn't copy"))}><Copy /></Button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </section>

        <aside aria-label="Quality assessment" className={cn("min-w-0 lg:border-l lg:pl-10", view !== "quality" && "max-lg:hidden")}>
          <QualityPanel report={report} onGoBlueprint={onGoBlueprint} />
        </aside>
      </div>
    </div>
  );
}
