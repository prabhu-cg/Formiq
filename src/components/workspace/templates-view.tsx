"use client";

import { ArrowRight, Plus, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { CATEGORY_LABEL, ConfirmDialog, EmptyState, PageBody, PageHeader } from "@/components/common/blocks";
import { LinkButton } from "@/components/common/link-button";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { LIMITS, type BlueprintTemplate, type UserTemplate } from "@/schemas";
import { ProBadge } from "@/components/common/pro";
import { curatedTemplates } from "@/blueprint/templates";
import { useEntitlements } from "@/entitlements/client";
import { deleteBlueprintTemplate, listBlueprintTemplates } from "@/storage/library";
import { subscribeStorage } from "@/storage/events";
import { deleteTemplate, listTemplates, saveTemplate } from "@/storage/settings";
import { CATEGORY_ORDER, EXAMPLES } from "./examples";
import { LayoutTemplate } from "lucide-react";

const href = (text: string, template?: string) => `/app?idea=${encodeURIComponent(text)}${template ? `&template=${encodeURIComponent(template)}` : ""}`;

export function TemplatesView() {
  const [cat, setCat] = useState<string>("all");
  const [mine, setMine] = useState<UserTemplate[]>([]);
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<UserTemplate | null>(null);
  const { can, limit } = useEntitlements();
  const [bpMine, setBpMine] = useState<BlueprintTemplate[]>([]);
  const [bpDelete, setBpDelete] = useState<BlueprintTemplate | null>(null);
  const curated = curatedTemplates().filter((t) => cat === "all" || t.category === cat);

  const load = useCallback(async () => {
    await listTemplates().then(setMine).catch(() => setMine([]));
    await listBlueprintTemplates().then(setBpMine).catch(() => setBpMine([]));
  }, []);
  useEffect(() => {
    void load();
    return subscribeStorage(() => void load());
  }, [load]);

  const shown = cat === "all" ? EXAMPLES : EXAMPLES.filter((e) => e.category === cat);

  async function add() {
    if (text.trim().length < LIMITS.descriptionMin) return setErr("Describe the idea in a few more words.");
    if (!title.trim()) return setErr("Give it a short title so you can find it later.");
    try {
      await saveTemplate(title, text);
      setTitle("");
      setText("");
      setErr(null);
      setAdding(false);
      toast.success("Starting point saved");
    } catch (e) {
      setErr((e as Error).message);
    }
  }

  return (
    <PageBody>
      <PageHeader title="Templates" description="Starting points for your idea. They fill the idea box with a rough description you can change. Formiq still asks the questions that make it yours." />

      <section aria-labelledby="mine-h" className="mb-10">
        <div className="flex items-center justify-between gap-3">
          <h2 id="mine-h" className="text-base font-bold">My starting points</h2>
          {!adding && (
            <Button variant="outline" size="sm" onClick={() => setAdding(true)}>
              <Plus data-icon="inline-start" /> Save a starting point
            </Button>
          )}
        </div>
        {adding && (
          <form
            className="mt-3 grid max-w-xl gap-3 rounded-2xl border bg-panel p-4"
            onSubmit={(e) => {
              e.preventDefault();
              void add();
            }}
            noValidate
          >
            <div className="grid gap-1.5">
              <Label htmlFor="t-title">Title</Label>
              <Input id="t-title" value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Monthly client update" />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="t-text">Idea</Label>
              <Textarea id="t-text" value={text} maxLength={LIMITS.descriptionMax} onChange={(e) => setText(e.target.value)} rows={4} placeholder="Describe what you want, as you would to a colleague." />
            </div>
            {err && <p role="alert" className="text-sm font-medium text-destructive">{err}</p>}
            <div className="flex gap-2">
              <Button type="submit">Save</Button>
              <Button type="button" variant="ghost" onClick={() => (setAdding(false), setErr(null))}>Cancel</Button>
            </div>
          </form>
        )}
        {mine.length === 0 && !adding ? (
          <EmptyState icon={LayoutTemplate} title="Nothing saved yet" className="mt-3">
            Save an idea you use often, such as a weekly report or a recurring email, and start it again in one click.
          </EmptyState>
        ) : (
          <ul className="ledger mt-1">
            {mine.map((t) => (
              <li key={t.id} className="flex items-start gap-3 py-3">
                <div className="min-w-0 flex-1">
                  <p className="font-bold">{t.title}</p>
                  <p className="mt-0.5 line-clamp-2 text-sm text-muted-foreground">{t.description}</p>
                </div>
                <LinkButton href={href(t.description)} variant="outline" size="sm">Use <ArrowRight data-icon="inline-end" /></LinkButton>
                <Button variant="ghost" size="icon-sm" aria-label={`Delete ${t.title}`} onClick={() => setToDelete(t)}>
                  <Trash2 />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="bp-h" className="mb-10">
        <h2 id="bp-h" className="text-base font-bold">Blueprint templates</h2>
        <p className="mt-1 max-w-[var(--measure)] text-sm text-muted-foreground">
          These bring a ready-made structure: requirements, constraints and acceptance checks for a kind of project. Formiq still asks you questions, and everything a template adds is marked <span className="font-semibold text-src-inferred">Inferred</span> so you can edit or remove it. Save your own from any blueprint ({bpMine.length} of {limit("blueprintTemplates")} used).
        </p>
        <div role="group" aria-label="Filter templates by category" className="mt-3 flex flex-wrap gap-1.5">
          {["all", ...CATEGORY_ORDER].map((c) => (
            <button key={c} type="button" aria-pressed={cat === c} onClick={() => setCat(c)} className={cn("h-8 rounded-full border border-border-strong px-3.5 text-sm font-semibold transition-colors hover:bg-secondary", cat === c && "border-primary bg-primary-soft text-foreground hover:bg-primary-soft")}>
              {c === "all" ? "All" : CATEGORY_LABEL[c]}
            </button>
          ))}
        </div>
        <ul className="ledger mt-2">
          {[...bpMine.filter((t) => cat === "all" || t.category === cat), ...curated].map((t) => {
            const locked = t.premium && !can("templates_premium");
            return (
              <li key={t.id} className="flex items-start gap-3 py-3.5">
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-2 font-bold">
                    {t.title}
                    <span className="rounded-full bg-muted px-1.5 py-0.5 text-xs font-semibold text-muted-foreground">{CATEGORY_LABEL[t.category]}</span>
                    {!t.builtIn && <span className="rounded-full bg-secondary px-1.5 py-0.5 text-xs font-semibold">Yours</span>}
                    {t.premium && <ProBadge feature="templates_premium" />}
                  </p>
                  <p className="mt-0.5 max-w-[var(--measure)] text-sm text-muted-foreground">{t.description}</p>
                </div>
                {locked ? (
                  <LinkButton href="/app/upgrade" variant="outline" size="sm">See Pro</LinkButton>
                ) : (
                  <LinkButton href={href(t.idea, t.id)} variant="outline" size="sm">Start <ArrowRight data-icon="inline-end" /></LinkButton>
                )}
                {!t.builtIn && <Button variant="ghost" size="icon-sm" aria-label={`Delete ${t.title}`} onClick={() => setBpDelete(t)}><Trash2 /></Button>}
              </li>
            );
          })}
        </ul>
      </section>

      <section aria-labelledby="ideas-h">
        <h2 id="ideas-h" className="text-base font-bold">Ideas to start from</h2>
        <div role="group" aria-label="Filter by category" className="mt-3 flex flex-wrap gap-1.5">
          {["all", ...CATEGORY_ORDER].map((c) => (
            <button
              key={c}
              type="button"
              aria-pressed={cat === c}
              onClick={() => setCat(c)}
              className={cn("h-8 rounded-full border border-border-strong px-3.5 text-sm font-semibold transition-colors hover:bg-secondary", cat === c && "border-primary bg-primary-soft text-foreground hover:bg-primary-soft")}
            >
              {c === "all" ? "All" : CATEGORY_LABEL[c]}
            </button>
          ))}
        </div>
        <ul className="ledger mt-2">
          {shown.map((ex) => (
            <li key={ex.id} className="flex items-start gap-3 py-3.5">
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-2 font-bold">
                  {ex.title}
                  <span className="rounded-full bg-muted px-1.5 py-0.5 text-xs font-semibold text-muted-foreground">{CATEGORY_LABEL[ex.category]}</span>
                </p>
                <p className="mt-0.5 max-w-[var(--measure)] text-sm text-muted-foreground">{ex.text}</p>
              </div>
              <LinkButton href={href(ex.text)} variant="outline" size="sm">Use <ArrowRight data-icon="inline-end" /></LinkButton>
            </li>
          ))}
        </ul>
      </section>

      <ConfirmDialog
        open={Boolean(bpDelete)}
        onOpenChange={(o) => !o && setBpDelete(null)}
        title="Delete this blueprint template?"
        description={`“${bpDelete?.title ?? ""}” will be removed from this device. Projects already started from it are not affected.`}
        confirmLabel="Delete"
        destructive
        onConfirm={async () => {
          if (bpDelete) await deleteBlueprintTemplate(bpDelete.id);
          toast.success("Template deleted");
        }}
      />
      <ConfirmDialog
        open={Boolean(toDelete)}
        onOpenChange={(o) => !o && setToDelete(null)}
        title="Delete this starting point?"
        description={`“${toDelete?.title ?? ""}” will be removed from this device. Projects you already started from it are not affected.`}
        confirmLabel="Delete"
        destructive
        onConfirm={async () => {
          if (toDelete) await deleteTemplate(toDelete.id);
          toast.success("Starting point deleted");
        }}
      />
    </PageBody>
  );
}
