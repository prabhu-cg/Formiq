"use client";

import { Check, Copy, Download, Library, Search } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { EmptyState, ErrorNotice, PageBody, PageHeader, formatDate } from "@/components/common/blocks";
import { LinkButton } from "@/components/common/link-button";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { TARGET_LABELS, downloadFile, toMarkdown, toText, exportFileName } from "@/prompt-generator";
import { TARGET_FORMATS, type TargetFormat } from "@/schemas";
import { subscribeStorage } from "@/storage/events";
import { getProject, listLibrary, type LibraryEntry } from "@/storage/projects";
import { cn } from "@/lib/utils";
import { copyText } from "@/utils/clipboard";

export function LibraryView() {
  const [items, setItems] = useState<LibraryEntry[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [target, setTarget] = useState<TargetFormat | "all">("all");
  const [openId, setOpenId] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setItems(await listLibrary());
      setErr(null);
    } catch (e) {
      setErr((e as Error).message);
      setItems([]);
    }
  }, []);
  useEffect(() => {
    void Promise.resolve().then(load);
    return subscribeStorage(() => void load());
  }, [load]);

  const shown = useMemo(() => {
    const n = q.trim().toLowerCase();
    return (items ?? []).filter((i) => (target === "all" || i.prompt.target === target) && (!n || (i.projectName + " " + i.prompt.text).toLowerCase().includes(n)));
  }, [items, q, target]);

  async function exportOne(i: LibraryEntry, kind: "md" | "txt") {
    const p = await getProject(i.projectId);
    if (!p) return toast.error("That project no longer exists.");
    if (kind === "txt") downloadFile(exportFileName(p, i.prompt, "txt"), toText(i.prompt), "text/plain");
    else downloadFile(exportFileName(p, i.prompt, "md"), toMarkdown(p, i.prompt, p.quality), "text/markdown");
  }

  return (
    <PageBody>
      <PageHeader title="Prompt Library" description="Every prompt you've generated, across all projects. Copy one, export it, or open its project to change the blueprint behind it." />
      {err ? (
        <ErrorNotice title="Couldn't load the library" onRetry={() => void load()}>{err}</ErrorNotice>
      ) : items === null ? (
        <div className="space-y-3" aria-hidden>{[0, 1, 2].map((i) => <Skeleton key={i} className="h-16 w-full" />)}</div>
      ) : items.length === 0 ? (
        <EmptyState icon={Library} title="No prompts yet" action={<LinkButton href="/app">Start a project</LinkButton>}>
          Prompts you generate appear here automatically, with the project they came from.
        </EmptyState>
      ) : (
        <>
          <div className="mb-2 flex flex-wrap items-center gap-3">
            <div className="relative w-full max-w-sm">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
              <Input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search prompts" aria-label="Search prompts" className="pl-8" />
            </div>
            <div role="group" aria-label="Filter by format" className="flex flex-wrap gap-1.5">
              {(["all", ...TARGET_FORMATS] as const).map((t) => (
                <button key={t} type="button" aria-pressed={target === t} onClick={() => setTarget(t)} className={cn("h-8 rounded-full border border-border-strong px-3.5 text-sm font-semibold transition-colors hover:bg-secondary", target === t && "border-primary bg-primary-soft text-foreground hover:bg-primary-soft")}>
                  {t === "all" ? "All formats" : TARGET_LABELS[t]}
                </button>
              ))}
            </div>
          </div>
          {shown.length === 0 ? (
            <p role="status" className="py-8 text-sm text-muted-foreground">No prompts match those filters.</p>
          ) : (
            <ul className="ledger" aria-label={`${shown.length} prompts`}>
              {shown.map((i) => {
                const open = openId === i.prompt.id;
                return (
                  <li key={i.prompt.id} className="py-3.5">
                    <div className="flex flex-wrap items-start gap-x-3 gap-y-2">
                      <div className="min-w-0 flex-1">
                        <Link href={`/app/project/${i.projectId}`} className="font-bold hover:underline">{i.projectName}</Link>
                        <p className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
                          <span>{TARGET_LABELS[i.prompt.target]}</span>
                          {i.isActive && <><span aria-hidden>·</span><span className="font-semibold text-accent-foreground">Current</span></>}
                          {i.prompt.edited && <><span aria-hidden>·</span><span>Edited</span></>}
                          <span aria-hidden>·</span>
                          <time dateTime={i.prompt.createdAt}>{formatDate(i.prompt.createdAt)}</time>
                        </p>
                      </div>
                      <div className="flex items-center gap-1">
                        <Button variant="ghost" size="sm" aria-expanded={open} onClick={() => setOpenId(open ? null : i.prompt.id)}>{open ? "Hide" : "View"}</Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={async () => {
                            const ok = await copyText(i.prompt.text);
                            if (ok) {
                              setCopied(i.prompt.id);
                              setTimeout(() => setCopied((c) => (c === i.prompt.id ? null : c)), 1800);
                              toast.success("Prompt copied");
                            } else toast.error("Couldn't copy. Select the text and copy it manually.");
                          }}
                        >
                          {copied === i.prompt.id ? <Check data-icon="inline-start" /> : <Copy data-icon="inline-start" />}
                          {copied === i.prompt.id ? "Copied" : "Copy"}
                        </Button>
                        <Button variant="ghost" size="icon-sm" aria-label="Export as Markdown" title="Export Markdown" onClick={() => void exportOne(i, "md")}><Download /></Button>
                      </div>
                    </div>
                    {open ? (
                      <pre tabIndex={0} aria-label="Prompt text" className="prompt-text mt-3 max-h-96 overflow-auto whitespace-pre-wrap rounded-xl border bg-card p-3.5">{i.prompt.text}</pre>
                    ) : (
                      <p className="mt-1.5 line-clamp-2 max-w-[var(--measure)] text-sm text-muted-foreground">{i.prompt.text.replace(/\s+/g, " ")}</p>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}
    </PageBody>
  );
}
