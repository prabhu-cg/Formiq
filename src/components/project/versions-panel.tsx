"use client";

import { Copy, GitCompare, History, Pin, PinOff, RotateCcw, Trash2 } from "lucide-react";
import { useState } from "react";
import { ConfirmDialog, formatDate } from "@/components/common/blocks";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useEntitlements } from "@/entitlements/client";
import { TARGET_LABELS, comparePrompts, versionLabel } from "@/prompt-generator";
import type { GeneratedPrompt, Project } from "@/schemas";
import { cn } from "@/lib/utils";

interface Props {
  project: Project;
  active: GeneratedPrompt;
  onUse: (id: string) => void;
  onRestore: (id: string) => void;
  onDuplicate: (id: string) => void;
  onDelete: (id: string) => void;
  onMeta: (id: string, patch: { name?: string; notes?: string; pinned?: boolean }) => void;
}

/** Every version of this project's prompt. Nothing here overwrites another version. */
export function VersionsPanel({ project, active, onUse, onRestore, onDuplicate, onDelete, onMeta }: Props) {
  const { limit } = useEntitlements();
  const max = limit("versionHistory");
  const [compareId, setCompareId] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<GeneratedPrompt | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const cmp = compareId ? project.prompts.find((p) => p.id === compareId) : null;
  const diff = cmp ? comparePrompts(cmp.text, active.text) : null;

  return (
    <section aria-labelledby="hist-h" className="mt-10 pb-4">
      <h3 id="hist-h" className="flex items-center gap-2 text-base font-bold"><History className="size-4 text-primary-text" aria-hidden /> Versions ({project.prompts.length} of {max})</h3>
      <p className="mt-1 text-sm text-muted-foreground">Every change is saved as a new version. Pin or name one to protect it from being cleared when history is full.</p>
      <ul className="ledger mt-2">
        {project.prompts.map((v) => {
          const isActive = v.id === active.id;
          return (
            <li key={v.id} className={cn("px-3.5 py-3.5", isActive && "rounded-lg border-transparent bg-primary-soft/50")}>
              <div className="flex flex-wrap items-start gap-x-3 gap-y-2">
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-x-2 text-sm font-semibold">
                    {versionLabel(v)}
                    {isActive && <span className="rounded-full bg-primary px-2 py-0.5 text-xs font-bold text-primary-foreground">In use</span>}
                    {v.pinned && <Pin className="size-3.5 text-primary-text" aria-label="Pinned" />}
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {TARGET_LABELS[v.target] ?? v.target} · {v.settings?.style ?? v.detail}{v.settings?.variation ? ` · ${v.settings.variation} variation` : ""}{v.blueprintRevision ? ` · blueprint r${v.blueprintRevision}` : ""} · <time dateTime={v.createdAt}>{formatDate(v.createdAt)}</time>
                  </p>
                  {v.notes && editing !== v.id && <p className="mt-1 text-sm text-muted-foreground">{v.notes}</p>}
                  <p className="mt-0.5 line-clamp-1 text-sm text-muted-foreground">{v.text.replace(/\s+/g, " ")}</p>
                </div>
                <div className="flex flex-wrap items-center gap-1">
                  {!isActive && <Button variant="outline" size="sm" onClick={() => onUse(v.id)}>Use this</Button>}
                  {!isActive && <Button variant="ghost" size="icon-sm" aria-label={`Compare ${versionLabel(v)} with the version in use`} aria-pressed={compareId === v.id} onClick={() => setCompareId(compareId === v.id ? null : v.id)}><GitCompare /></Button>}
                  <Button variant="ghost" size="icon-sm" aria-label={v.pinned ? "Unpin" : "Pin"} onClick={() => onMeta(v.id, { pinned: !v.pinned })}>{v.pinned ? <PinOff /> : <Pin />}</Button>
                  {!isActive && <Button variant="ghost" size="icon-sm" aria-label="Restore as a new version" title="Restore as a new version" onClick={() => onRestore(v.id)}><RotateCcw /></Button>}
                  <Button variant="ghost" size="icon-sm" aria-label="Duplicate" onClick={() => onDuplicate(v.id)}><Copy /></Button>
                  <Button variant="ghost" size="sm" onClick={() => setEditing(editing === v.id ? null : v.id)}>{editing === v.id ? "Done" : "Name or note"}</Button>
                  {project.prompts.length > 1 && <Button variant="ghost" size="icon-sm" aria-label={`Delete ${versionLabel(v)}`} onClick={() => setToDelete(v)}><Trash2 /></Button>}
                </div>
              </div>
              {editing === v.id && (
                <form className="mt-2 grid gap-2 sm:max-w-lg" onSubmit={(e) => (e.preventDefault(), setEditing(null))}>
                  <label className="grid gap-1 text-sm font-semibold">Name<Input defaultValue={v.name ?? ""} maxLength={80} placeholder="e.g. Client-ready" onBlur={(e) => onMeta(v.id, { name: e.target.value })} /></label>
                  <label className="grid gap-1 text-sm font-semibold">Note<textarea defaultValue={v.notes ?? ""} maxLength={1200} rows={2} onBlur={(e) => onMeta(v.id, { notes: e.target.value })} className="rounded-lg border border-input bg-background px-2.5 py-1.5 text-sm font-normal" /></label>
                </form>
              )}
              {compareId === v.id && diff && (
                <div className="mt-3 rounded-xl border bg-surface p-3 text-sm" role="region" aria-label="Version comparison">
                  {diff.identical ? (
                    <p className="text-muted-foreground">These two versions have identical text.</p>
                  ) : (
                    <>
                      <p className="tabular font-semibold">{diff.words.a} words (this version) vs {diff.words.b} (in use) · {diff.added.length} line(s) added · {diff.removed.length} removed</p>
                      {diff.sectionsAdded.length > 0 && <p className="mt-1 text-muted-foreground">In use adds: {diff.sectionsAdded.join(", ")}</p>}
                      {diff.sectionsRemoved.length > 0 && <p className="text-muted-foreground">In use drops: {diff.sectionsRemoved.join(", ")}</p>}
                      {diff.constraintsAdded.length > 0 && <p className="mt-1 font-semibold">New constraints in use</p>}
                      <ul className="list-disc pl-5 text-muted-foreground">{diff.constraintsAdded.slice(0, 5).map((x) => <li key={x}>{x}</li>)}</ul>
                      {diff.constraintsRemoved.length > 0 && <p className="mt-1 font-semibold">Constraints only in this version</p>}
                      <ul className="list-disc pl-5 text-muted-foreground">{diff.constraintsRemoved.slice(0, 5).map((x) => <li key={x}>{x}</li>)}</ul>
                      <div className="mt-2 grid gap-3 md:grid-cols-2">
                        <div><p className="font-semibold text-destructive">Only in this version</p><ul className="max-h-48 overflow-auto text-muted-foreground">{diff.removed.slice(0, 40).map((l, i) => <li key={i} className="break-words">− {l}</li>)}</ul></div>
                        <div><p className="font-semibold text-src-confirmed">Only in the version in use</p><ul className="max-h-48 overflow-auto text-muted-foreground">{diff.added.slice(0, 40).map((l, i) => <li key={i} className="break-words">+ {l}</li>)}</ul></div>
                      </div>
                    </>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <ConfirmDialog
        open={toDelete !== null}
        onOpenChange={(o) => !o && setToDelete(null)}
        title="Delete this version?"
        description={`“${toDelete ? versionLabel(toDelete) : ""}” will be deleted for good. Your other versions are not affected.`}
        confirmLabel="Delete version"
        destructive
        onConfirm={() => {
          if (toDelete) onDelete(toDelete.id);
        }}
      />
    </section>
  );
}
