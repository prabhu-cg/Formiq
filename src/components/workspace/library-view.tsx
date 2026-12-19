"use client";

import { Archive, ArchiveRestore, Copy, CopyPlus, Download, FolderPlus, Library, Search, Star, Upload, X } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { CATEGORY_LABEL, ConfirmDialog, EmptyState, ErrorNotice, PageBody, PageHeader, formatDate } from "@/components/common/blocks";
import { LinkButton } from "@/components/common/link-button";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { DEFAULT_FILTER, MAX_LIBRARY_IMPORT_BYTES, allTags, duplicateRow, exportLibrary, filterLibrary, importLibrary, libraryToMarkdown, loadLibrary, parseLibraryImport, type LibraryFilter, type LibraryRow } from "@/library";
import { TARGET_LABELS, downloadFile } from "@/prompt-generator";
import { CATEGORIES, type Collection } from "@/schemas";
import { subscribeStorage } from "@/storage/events";
import { createCollection, deleteCollection, updateLibraryMeta } from "@/storage/library";
import { cn } from "@/lib/utils";
import { copyText } from "@/utils/clipboard";

const sel = "h-9 rounded-lg border border-input bg-background px-2.5 text-sm";

export function LibraryView() {
  const [rows, setRows] = useState<LibraryRow[] | null>(null);
  const [collections, setCollections] = useState<Collection[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [f, setF] = useState<LibraryFilter>(DEFAULT_FILTER);
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [tagFor, setTagFor] = useState<string | null>(null);
  const [tagText, setTagText] = useState("");
  const [newCol, setNewCol] = useState("");
  const [delCol, setDelCol] = useState<Collection | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    try {
      const r = await loadLibrary();
      setRows(r.rows);
      setCollections(r.collections);
      setErr(null);
    } catch (e) {
      setErr((e as Error).message);
      setRows([]);
    }
  }, []);
  useEffect(() => {
    void Promise.resolve().then(load);
    return subscribeStorage(() => void load());
  }, [load]);

  const shown = useMemo(() => filterLibrary(rows ?? [], f), [rows, f]);
  const tags = useMemo(() => allTags(rows ?? []), [rows]);
  const targets = useMemo(() => [...new Set((rows ?? []).map((r) => r.target))], [rows]);
  const set = <K extends keyof LibraryFilter>(k: K, v: LibraryFilter[K]) => setF((x) => ({ ...x, [k]: v }));

  const meta = (r: LibraryRow, patch: Parameters<typeof updateLibraryMeta>[1]) => void updateLibraryMeta(r.key, patch).catch(() => toast.error("Couldn't save that change."));

  async function onImport(file: File | undefined) {
    if (!file) return;
    if (file.size > MAX_LIBRARY_IMPORT_BYTES) return void toast.error("That file is too large to import (10 MB limit).");
    const res = parseLibraryImport(await file.text());
    if (!res.ok) return void toast.error(res.error);
    const out = await importLibrary(res.items);
    toast.success(`Imported ${out.added} prompt${out.added === 1 ? "" : "s"}${out.duplicates ? `, skipped ${out.duplicates} you already have` : ""}${res.skipped ? `, ignored ${res.skipped} that weren't valid` : ""}.`);
    if (fileRef.current) fileRef.current.value = "";
  }

  const exportJson = () => rows && downloadFile("formiq-library.json", exportLibrary(shown, collections), "application/json");
  const exportMd = () => rows && downloadFile("formiq-library.md", libraryToMarkdown(shown), "text/markdown");

  return (
    <PageBody>
      <PageHeader
        title="Prompt Library"
        description="Every prompt version across your projects, plus prompts you import. Favourite, tag and group them. Everything stays on this device."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={() => fileRef.current?.click()}><Upload data-icon="inline-start" /> Import</Button>
            <input ref={fileRef} type="file" accept="application/json,.json" className="sr-only" aria-label="Import a library file" tabIndex={-1} onChange={(e) => void onImport(e.target.files?.[0])} />
            <Button variant="outline" size="sm" onClick={exportJson} disabled={!shown.length}><Download data-icon="inline-start" /> JSON</Button>
            <Button variant="outline" size="sm" onClick={exportMd} disabled={!shown.length}><Download data-icon="inline-start" /> Markdown</Button>
          </div>
        }
      />
      {err ? (
        <ErrorNotice title="Couldn't load the library" onRetry={() => void load()}>{err}</ErrorNotice>
      ) : rows === null ? (
        <div className="space-y-3" aria-hidden>{[0, 1, 2].map((i) => <Skeleton key={i} className="h-16 w-full" />)}</div>
      ) : rows.length === 0 ? (
        <EmptyState icon={Library} title="No prompts yet" action={<LinkButton href="/app">Start a project</LinkButton>}>
          Prompts you generate appear here automatically, with the project they came from. You can also import a library file.
        </EmptyState>
      ) : (
        <>
          <div className="mb-3 flex flex-wrap items-end gap-3">
            <div className="relative w-full max-w-xs">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
              <Input type="search" value={f.query} onChange={(e) => set("query", e.target.value)} placeholder="Search prompts, notes, tags" aria-label="Search prompts" className="pl-8" />
            </div>
            <label className="grid gap-0.5 text-xs font-semibold">Format
              <select className={sel} value={f.target} onChange={(e) => set("target", e.target.value)}><option value="all">All</option>{targets.map((t) => <option key={t} value={t}>{TARGET_LABELS[t] ?? t}</option>)}</select></label>
            <label className="grid gap-0.5 text-xs font-semibold">Category
              <select className={sel} value={f.category} onChange={(e) => set("category", e.target.value as LibraryFilter["category"])}><option value="all">All</option>{CATEGORIES.map((c) => <option key={c} value={c}>{CATEGORY_LABEL[c]}</option>)}</select></label>
            <label className="grid gap-0.5 text-xs font-semibold">Tag
              <select className={sel} value={f.tag} onChange={(e) => set("tag", e.target.value)}><option value="all">All</option>{tags.map((t) => <option key={t} value={t}>{t}</option>)}</select></label>
            <label className="grid gap-0.5 text-xs font-semibold">Collection
              <select className={sel} value={f.collectionId} onChange={(e) => set("collectionId", e.target.value)}><option value="all">All</option>{collections.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
            <label className="grid gap-0.5 text-xs font-semibold">Show
              <select className={sel} value={f.archived} onChange={(e) => set("archived", e.target.value as LibraryFilter["archived"])}><option value="hide">Active</option><option value="only">Archived</option><option value="all">Everything</option></select></label>
            <label className="grid gap-0.5 text-xs font-semibold">Sort
              <select className={sel} value={f.sort} onChange={(e) => set("sort", e.target.value as LibraryFilter["sort"])}><option value="newest">Newest</option><option value="oldest">Oldest</option><option value="title">Title</option></select></label>
            <button type="button" aria-pressed={f.favoritesOnly} onClick={() => set("favoritesOnly", !f.favoritesOnly)} className={cn("inline-flex h-9 items-center gap-1.5 rounded-full border border-border-strong px-3.5 text-sm font-semibold hover:bg-secondary", f.favoritesOnly && "border-primary bg-primary-soft")}>
              <Star className="size-3.5" aria-hidden /> Favourites
            </button>
          </div>

          <form className="mb-4 flex flex-wrap items-center gap-2" onSubmit={(e) => { e.preventDefault(); if (newCol.trim()) void createCollection(newCol).then(() => setNewCol("")); }}>
            <label htmlFor="new-col" className="sr-only">New collection name</label>
            <Input id="new-col" value={newCol} onChange={(e) => setNewCol(e.target.value)} maxLength={60} placeholder="New collection" className="h-8 w-48" />
            <Button type="submit" variant="outline" size="sm" disabled={!newCol.trim()}><FolderPlus data-icon="inline-start" /> Add collection</Button>
            {collections.map((c) => (
              <span key={c.id} className="inline-flex h-7 items-center gap-1 rounded-full bg-secondary pr-1 pl-2.5 text-xs font-semibold">
                {c.name}
                <button type="button" aria-label={`Delete collection ${c.name}`} onClick={() => setDelCol(c)} className="grid size-5 place-items-center rounded-full hover:bg-[var(--state-hover)]"><X className="size-3" /></button>
              </span>
            ))}
          </form>

          {shown.length === 0 ? (
            <p role="status" className="py-8 text-sm text-muted-foreground">No prompts match those filters.</p>
          ) : (
            <ul className="ledger" aria-label={`${shown.length} prompts`}>
              {shown.map((r) => {
                const open = openKey === r.key;
                return (
                  <li key={r.key} className="py-3.5">
                    <div className="flex flex-wrap items-start gap-x-3 gap-y-2">
                      <div className="min-w-0 flex-1">
                        <p className="flex flex-wrap items-center gap-x-2">
                          {r.projectId ? <Link href={`/app/project/${r.projectId}`} className="font-bold hover:underline">{r.projectName}</Link> : <span className="font-bold">{r.title}</span>}
                          {r.meta.favorite && <Star className="size-3.5 fill-primary text-primary-text" aria-label="Favourite" />}
                          {r.meta.archived && <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-semibold text-muted-foreground">Archived</span>}
                        </p>
                        <p className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
                          <span>{TARGET_LABELS[r.target] ?? r.target}</span>
                          <span aria-hidden>·</span><span>{CATEGORY_LABEL[r.category]}</span>
                          {r.isActive && <><span aria-hidden>·</span><span className="font-semibold text-accent-foreground">Current</span></>}
                          {r.edited && <><span aria-hidden>·</span><span>Edited</span></>}
                          {r.variation && <><span aria-hidden>·</span><span>{r.variation} variation</span></>}
                          {r.kind === "item" && <><span aria-hidden>·</span><span>Imported</span></>}
                          <span aria-hidden>·</span><time dateTime={r.createdAt}>{formatDate(r.createdAt)}</time>
                        </p>
                        {(r.meta.tags.length > 0 || r.meta.collectionIds.length > 0) && (
                          <p className="mt-1.5 flex flex-wrap gap-1.5">
                            {r.meta.tags.map((t) => <button key={t} type="button" onClick={() => set("tag", t)} className="rounded-full bg-secondary px-2 py-0.5 text-xs font-semibold hover:bg-[var(--state-hover)]">#{t}</button>)}
                            {r.meta.collectionIds.map((id) => <span key={id} className="rounded-full border px-2 py-0.5 text-xs font-semibold">{collections.find((c) => c.id === id)?.name ?? "Collection"}</span>)}
                          </p>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-1">
                        <Button variant="ghost" size="sm" aria-expanded={open} onClick={() => setOpenKey(open ? null : r.key)}>{open ? "Hide" : "View"}</Button>
                        <Button variant="outline" size="sm" onClick={async () => ((await copyText(r.text)) ? toast.success("Prompt copied") : toast.error("Couldn't copy. Select the text and copy it manually."))}><Copy data-icon="inline-start" /> Copy</Button>
                        <Button variant="ghost" size="icon-sm" aria-pressed={r.meta.favorite} aria-label={r.meta.favorite ? "Remove from favourites" : "Add to favourites"} onClick={() => meta(r, { favorite: !r.meta.favorite })}><Star className={cn(r.meta.favorite && "fill-primary")} /></Button>
                        <Button variant="ghost" size="icon-sm" aria-label={r.meta.archived ? "Restore from archive" : "Archive"} onClick={() => meta(r, { archived: !r.meta.archived })}>{r.meta.archived ? <ArchiveRestore /> : <Archive />}</Button>
                        <Button variant="ghost" size="icon-sm" aria-label="Duplicate into the library" onClick={() => void duplicateRow(r).then(() => toast.success("Duplicated"))}><CopyPlus /></Button>
                        <Button variant="ghost" size="sm" aria-expanded={tagFor === r.key} onClick={() => setTagFor(tagFor === r.key ? null : r.key)}>Organise</Button>
                      </div>
                    </div>
                    {tagFor === r.key && (
                      <div className="mt-2 grid gap-3 rounded-xl border bg-surface p-3 text-sm sm:grid-cols-2">
                        <form onSubmit={(e) => { e.preventDefault(); const t = tagText.trim().toLowerCase().replace(/^#/, "").slice(0, 30); if (t && !r.meta.tags.includes(t)) meta(r, { tags: [...r.meta.tags, t].slice(0, 12) }); setTagText(""); }}>
                          <label htmlFor={`tag-${r.key}`} className="font-semibold">Tags</label>
                          <div className="mt-1 flex gap-2"><Input id={`tag-${r.key}`} value={tagText} onChange={(e) => setTagText(e.target.value)} maxLength={30} placeholder="Add a tag" className="h-8" /><Button type="submit" size="sm" variant="outline">Add</Button></div>
                          <p className="mt-1.5 flex flex-wrap gap-1.5">{r.meta.tags.map((t) => <button key={t} type="button" aria-label={`Remove tag ${t}`} onClick={() => meta(r, { tags: r.meta.tags.filter((x) => x !== t) })} className="inline-flex items-center gap-1 rounded-full bg-secondary px-2 py-0.5 text-xs font-semibold">#{t} <X className="size-3" /></button>)}</p>
                        </form>
                        <fieldset>
                          <legend className="font-semibold">Collections</legend>
                          {collections.length === 0 ? <p className="mt-1 text-muted-foreground">Create a collection above first.</p> : (
                            <ul className="mt-1">{collections.map((c) => (
                              <li key={c.id}><label className="flex cursor-pointer items-center gap-2 py-1"><input type="checkbox" className="size-4 accent-[var(--primary-text)]" checked={r.meta.collectionIds.includes(c.id)} onChange={() => meta(r, { collectionIds: r.meta.collectionIds.includes(c.id) ? r.meta.collectionIds.filter((x) => x !== c.id) : [...r.meta.collectionIds, c.id] })} />{c.name}</label></li>
                            ))}</ul>
                          )}
                        </fieldset>
                      </div>
                    )}
                    {open ? (
                      <pre tabIndex={0} aria-label="Prompt text" className="prompt-text mt-3 max-h-96 overflow-auto rounded-xl border bg-card p-3.5 break-words whitespace-pre-wrap">{r.text}</pre>
                    ) : (
                      <p className="mt-1.5 line-clamp-2 max-w-[var(--measure)] text-sm text-muted-foreground">{r.text.replace(/\s+/g, " ")}</p>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}
      <ConfirmDialog
        open={delCol !== null}
        onOpenChange={(o) => !o && setDelCol(null)}
        title="Delete this collection?"
        description={`“${delCol?.name ?? ""}” is removed. The prompts in it are not deleted.`}
        confirmLabel="Delete collection"
        destructive
        onConfirm={async () => {
          if (delCol) await deleteCollection(delCol.id);
        }}
      />
    </PageBody>
  );
}
