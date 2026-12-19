"use client";

import { AlertTriangle, Check, CircleHelp, LayoutTemplate, ListChecks, OctagonAlert, Plus, ShieldCheck, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { CATEGORY_LABEL } from "@/components/common/blocks";
import { ProBadge, ProGate } from "@/components/common/pro";
import { ProvenanceBadge } from "@/components/common/provenance";
import { Segmented } from "@/components/common/segmented";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { confirmAll, confirmEntries, removeEntries, reviewQueue, toOpenQuestions } from "@/blueprint/assumptions";
import { completenessReport } from "@/blueprint/completeness";
import { applyResolution, detectConflicts, type Conflict } from "@/blueprint/conflicts";
import { applyContext } from "@/blueprint/context";
import { diffBlueprints } from "@/blueprint/diff";
import * as E from "@/blueprint/edit";
import { applyTemplate, blueprintToTemplate, curatedTemplates } from "@/blueprint/templates";
import { useEntitlements } from "@/entitlements/client";
import { FEATURE_INFO } from "@/entitlements/plans";
import { cn } from "@/lib/utils";
import type { Blueprint, BlueprintTemplate, ContextProfile, Project } from "@/schemas";
import { subscribeStorage } from "@/storage/events";
import { listBlueprintTemplates, listContexts, saveBlueprintTemplate } from "@/storage/library";
import type { ListEditor as ListEditorT } from "./blueprint-editors";

type Edit = (fn: (b: Blueprint) => Blueprint) => void;
type Tab = "completeness" | "conflicts" | "assumptions" | "compare" | "templates";

const SEV = {
  critical: { icon: OctagonAlert, cls: "text-destructive", label: "Fix this" },
  warning: { icon: AlertTriangle, cls: "text-warn", label: "Worth fixing" },
  info: { icon: CircleHelp, cls: "text-info", label: "Note" },
} as const;

function Completeness({ bp }: { bp: Blueprint }) {
  const r = completenessReport(bp);
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end gap-x-6 gap-y-2">
        <p className="tabular text-3xl leading-none font-semibold text-foreground">
          {r.overall}%<span className="ml-2 text-base font-normal text-muted-foreground">complete</span>
        </p>
        <p className="text-sm text-muted-foreground">
          {r.stats.confirmed} you said · {r.stats.inferred} inferred · {r.stats.assumptions} assumed · {r.stats.openQuestions} open question(s) · {r.stats.conflicts} conflict(s)
        </p>
      </div>
      {r.blockers.length > 0 && (
        <ul className="space-y-1 rounded-xl border border-destructive/40 bg-destructive-soft p-3 text-sm" role="alert">
          {r.blockers.map((b) => (
            <li key={b} className="flex items-start gap-2 text-destructive">
              <OctagonAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
              {b}
            </li>
          ))}
        </ul>
      )}
      <ul className="grid gap-x-8 gap-y-3 md:grid-cols-2">
        {r.sections.map((s) => (
          <li key={s.key}>
            <div className="flex items-baseline justify-between gap-3">
              <span className="font-semibold text-foreground">{s.label}</span>
              <span className="tabular text-sm font-semibold">{s.percent}%</span>
            </div>
            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-border" role="presentation">
              <div className="h-full rounded-full bg-primary" style={{ width: `${s.percent}%` }} />
            </div>
            {s.missing.length > 0 && <ul className="mt-1.5 list-disc space-y-0.5 pl-5 text-sm text-muted-foreground">{s.missing.map((m) => <li key={m}>{m}</li>)}</ul>}
          </li>
        ))}
      </ul>
      <p className="text-sm text-muted-foreground">
        Requirements with a priority: {r.stats.prioritised} of {r.stats.totalRequirements}. {r.stats.confirmedShare}% of the blueprint is confirmed by you.
      </p>
    </div>
  );
}

function Conflicts({ bp, edit }: { bp: Blueprint; edit: Edit }) {
  const list = detectConflicts(bp);
  if (list.length === 0)
    return (
      <p className="flex items-center gap-2 text-sm text-src-confirmed">
        <ShieldCheck className="size-4" aria-hidden /> No conflicts found.
        {bp.dismissedConflicts.length > 0 && <span className="text-muted-foreground">({bp.dismissedConflicts.length} you chose to keep.)</span>}
      </p>
    );
  return (
    <ul className="space-y-4">
      {list.map((c: Conflict) => {
        const S = SEV[c.severity];
        return (
          <li key={c.id} className="rounded-xl border p-3.5">
            <p className="flex items-start gap-2 font-semibold text-foreground">
              <S.icon className={cn("mt-0.5 size-4 shrink-0", S.cls)} aria-hidden />
              <span>
                <span className="sr-only">{S.label}: </span>
                {c.title}
              </span>
            </p>
            <p className="mt-1 text-sm text-muted-foreground">{c.description}</p>
            <div className="mt-2.5 flex flex-wrap gap-2">
              {c.options.map((o) => (
                <Button key={o.id} size="sm" variant={o.action.type === "dismiss" ? "ghost" : "outline"} onClick={() => edit((b) => applyResolution(b, c, o.id))}>
                  {o.label}
                </Button>
              ))}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function Assumptions({ bp, edit }: { bp: Blueprint; edit: Edit }) {
  const queue = reviewQueue(bp);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const chosen = queue.filter((e) => picked.has(e.key));
  if (queue.length === 0)
    return (
      <p className="flex items-center gap-2 text-sm text-src-confirmed">
        <Check className="size-4" aria-hidden /> Everything in the blueprint is confirmed by you.
      </p>
    );
  const toggle = (k: string) =>
    setPicked((s) => {
      const n = new Set(s);
      if (n.has(k)) n.delete(k);
      else n.add(k);
      return n;
    });
  const clear = () => setPicked(new Set());
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">These lines were inferred or assumed. Confirm what is right, remove what isn&rsquo;t, or turn a guess into a question for the AI to ask you.</p>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" onClick={() => (edit((b) => confirmAll(b)), clear())}>
          <Check data-icon="inline-start" /> Confirm all ({queue.length})
        </Button>
        <Button size="sm" variant="outline" disabled={chosen.length === 0} onClick={() => (edit((b) => confirmEntries(b, chosen.map((c) => c.ref))), clear())}>
          Confirm selected
        </Button>
        <Button size="sm" variant="outline" disabled={chosen.length === 0} onClick={() => (edit((b) => toOpenQuestions(b, chosen)), clear())}>
          Ask me instead
        </Button>
        <Button size="sm" variant="destructive" disabled={chosen.length === 0} onClick={() => (edit((b) => removeEntries(b, chosen.map((c) => c.ref))), clear())}>
          <Trash2 data-icon="inline-start" /> Remove selected
        </Button>
      </div>
      <ul className="ledger max-h-80 overflow-y-auto rounded-xl border px-3">
        {queue.map((e) => (
          <li key={e.key}>
            <label className="flex cursor-pointer items-start gap-3 py-2.5">
              <input type="checkbox" className="mt-1 size-4 accent-[var(--primary-text)]" checked={picked.has(e.key)} onChange={() => toggle(e.key)} />
              <ProvenanceBadge value={e.source} className="mt-0.5" />
              <span className="min-w-0 flex-1 text-sm">
                <span className="block text-xs font-semibold text-muted-foreground">{e.area}</span>
                {e.text}
              </span>
            </label>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Compare({ project }: { project: Project }) {
  const bp = project.blueprint!;
  const snaps = project.blueprintHistory;
  const [base, setBase] = useState<string>(snaps.at(-1)?.id ?? "");
  if (snaps.length === 0) return <p className="text-sm text-muted-foreground">Approve the blueprint to save a snapshot. After that you can compare any later edits against it.</p>;
  const snap = snaps.find((s) => s.id === base) ?? snaps.at(-1)!;
  const d = diffBlueprints(snap.blueprint, bp);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <label htmlFor="cmp-base" className="font-semibold text-foreground">Compare the current draft with</label>
        <select id="cmp-base" value={snap.id} onChange={(e) => setBase(e.target.value)} className="h-9 rounded-lg border border-input bg-background px-2.5 text-sm">
          {snaps.map((s) => (
            <option key={s.id} value={s.id}>
              Revision {s.revision} · {new Date(s.at).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
            </option>
          ))}
        </select>
      </div>
      {d.identical ? (
        <p className="text-sm text-muted-foreground">No differences: the draft matches revision {snap.revision}.</p>
      ) : (
        <>
          <p className="tabular text-sm font-semibold">{d.counts.added} added · {d.counts.changed} changed · {d.counts.removed} removed</p>
          <ul className="ledger max-h-96 overflow-y-auto rounded-xl border px-3">
            {d.changes.map((c, i) => (
              <li key={i} className="py-2.5 text-sm">
                <p>
                  <span className={cn("mr-2 rounded-full px-2 py-0.5 text-xs font-semibold", c.kind === "added" ? "bg-success-soft text-success" : c.kind === "removed" ? "bg-destructive-soft text-destructive" : "bg-warning-soft text-warning")}>
                    {c.kind === "added" ? "Added" : c.kind === "removed" ? "Removed" : "Changed"}
                  </span>
                  <span className="font-semibold text-foreground">{c.area}</span>
                </p>
                {c.before && <p className="mt-1 text-muted-foreground line-through decoration-1">{c.before}</p>}
                {c.after && <p className="mt-0.5 text-foreground">{c.after}</p>}
                {c.note && <p className="mt-0.5 text-xs text-muted-foreground">{c.note}</p>}
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

function Templates({ bp, project, edit }: { bp: Blueprint; project: Project; edit: Edit }) {
  const { can, limit } = useEntitlements();
  const [mine, setMine] = useState<BlueprintTemplate[]>([]);
  const [contexts, setContexts] = useState<ContextProfile[]>([]);
  const [title, setTitle] = useState("");
  useEffect(() => {
    const load = () => void Promise.all([listBlueprintTemplates(), listContexts()]).then(([t, c]) => (setMine(t), setContexts(c)));
    load();
    return subscribeStorage(load);
  }, []);
  const curated = curatedTemplates().filter((t) => t.category === bp.overview.category);
  const apply = (t: BlueprintTemplate) => {
    if (t.premium && !can("templates_premium")) return void toast.info("Premium templates are part of Pro", { description: FEATURE_INFO.templates_premium.blurb });
    edit((b) => applyTemplate(b, t));
    toast.success(`“${t.title}” added. Everything it brought is marked inferred.`);
  };
  async function save() {
    if (!title.trim()) return;
    if (mine.length >= limit("blueprintTemplates")) return void toast.error(`This plan keeps ${limit("blueprintTemplates")} saved blueprint templates. Delete one on the Templates page, or upgrade.`);
    await saveBlueprintTemplate(blueprintToTemplate(bp, { title, idea: project.originalDescription }));
    setTitle("");
    toast.success("Saved as a template");
  }
  return (
    <div className="space-y-5">
      <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => (e.preventDefault(), void save())}>
        <div className="grid gap-1">
          <label htmlFor="tpl-title" className="text-sm font-semibold text-foreground">Save this blueprint as a template</label>
          <Input id="tpl-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Template name" maxLength={80} className="w-64" />
        </div>
        <Button type="submit" variant="outline" disabled={!title.trim()}>
          <Plus data-icon="inline-start" /> Save template
        </Button>
        <span className="text-sm text-muted-foreground">{mine.length} of {limit("blueprintTemplates")} used</span>
      </form>
      <div>
        <p className="text-sm font-semibold text-foreground">Add from a template</p>
        <p className="text-sm text-muted-foreground">Fills gaps only. Nothing you wrote is overwritten, and your questions still matter.</p>
        <ul className="ledger mt-1 rounded-xl border px-3">
          {[...curated, ...mine].map((t) => (
            <li key={t.id} className="flex items-center gap-3 py-2.5">
              <span className="min-w-0 flex-1 text-sm">
                <span className="font-semibold text-foreground">{t.title}</span> <span className="text-muted-foreground">· {t.builtIn ? CATEGORY_LABEL[t.category] : "Yours"}</span>
              </span>
              {t.premium && <ProBadge feature="templates_premium" />}
              <Button size="sm" variant="outline" onClick={() => apply(t)}>Add</Button>
            </li>
          ))}
          {curated.length + mine.length === 0 && <li className="py-3 text-sm text-muted-foreground">No templates for this category yet.</li>}
        </ul>
      </div>
      <div>
        <p className="flex items-center gap-2 text-sm font-semibold text-foreground">Saved contexts <ProBadge feature="context_profiles" /></p>
        {can("context_profiles") ? (
          contexts.length === 0 ? (
            <p className="text-sm text-muted-foreground">Save an audience, tone and constraints once in Settings, then apply them to any project here.</p>
          ) : (
            <ul className="ledger mt-1 rounded-xl border px-3">
              {contexts.map((c) => (
                <li key={c.id} className="flex items-center gap-3 py-2.5">
                  <span className="min-w-0 flex-1 text-sm font-semibold text-foreground">{c.name}</span>
                  <Button size="sm" variant="outline" onClick={() => (edit((b) => applyContext(b, c)), toast.success(`Applied “${c.name}”. Anything you had already written was kept.`))}>Apply</Button>
                </li>
              ))}
            </ul>
          )
        ) : (
          <ProGate feature="context_profiles" compact>{null}</ProGate>
        )}
      </div>
    </div>
  );
}

/** Review tools: advanced checks and helpers that sit above the blueprint sections. */
export function ReviewTools({ project, edit }: { project: Project; edit: Edit }) {
  const bp = project.blueprint!;
  const { can } = useEntitlements();
  const [tab, setTab] = useState<Tab>("completeness");
  const adv = can("blueprint_advanced");
  const conflictCount = detectConflicts(bp).length;
  const reviewCount = reviewQueue(bp).length;
  const tabs: { value: Tab; label: string }[] = [
    { value: "completeness", label: "Completeness" },
    { value: "conflicts", label: conflictCount ? `Conflicts (${conflictCount})` : "Conflicts" },
    { value: "assumptions", label: reviewCount ? `To review (${reviewCount})` : "To review" },
    { value: "compare", label: "Compare" },
    { value: "templates", label: "Templates" },
  ];
  const gated = tab !== "templates";
  return (
    <section aria-labelledby="tools-h" className="mb-6 rounded-2xl border bg-card">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3 sm:px-5">
        <h3 id="tools-h" className="flex items-center gap-2 text-base font-semibold">
          <ListChecks className="size-4 text-primary-text" aria-hidden /> Review tools {!adv && <ProBadge feature="blueprint_advanced" />}
        </h3>
        <div className="max-w-full overflow-x-auto">
          <Segmented label="Review tool" value={tab} onChange={setTab} options={tabs} />
        </div>
      </div>
      <div className="px-4 py-4 sm:px-5">
        {gated && !adv ? (
          <div>
            <ProGate feature="blueprint_advanced">{null}</ProGate>
            {tab === "conflicts" && conflictCount > 0 && <p className="mt-3 text-sm text-warn">{conflictCount} possible conflict(s) found. The quality check still flags them.</p>}
          </div>
        ) : tab === "completeness" ? (
          <Completeness bp={bp} />
        ) : tab === "conflicts" ? (
          <Conflicts bp={bp} edit={edit} />
        ) : tab === "assumptions" ? (
          <Assumptions bp={bp} edit={edit} />
        ) : tab === "compare" ? (
          <Compare project={project} />
        ) : (
          <Templates bp={bp} project={project} edit={edit} />
        )}
      </div>
    </section>
  );
}

/** Editable domain-specific blocks (e.g. "Healthcare considerations"). */
export function ExtensionsEditor({ bp, edit, ListEditor }: { bp: Blueprint; edit: Edit; ListEditor: typeof ListEditorT }) {
  const { can } = useEntitlements();
  const [title, setTitle] = useState("");
  if (bp.extensions.length === 0 && !can("blueprint_advanced")) return null;
  return (
    <section aria-labelledby="ext-h" className="rounded-2xl border bg-card">
      <div className="border-b px-4 py-3 sm:px-5">
        <h3 id="ext-h" className="flex items-center gap-2 text-base font-semibold">
          <LayoutTemplate className="size-4 text-primary-text" aria-hidden /> Field-specific considerations
        </h3>
        <p className="text-sm text-muted-foreground">Cautions and standards for this kind of work. Suggestions are marked inferred. Edit, confirm or remove them.</p>
      </div>
      <div className="ledger px-4 sm:px-5">
        {bp.extensions.map((e) => (
          <div key={e.id}>
            <ListEditor
              label={e.title}
              items={e.items}
              placeholder="Add a consideration"
              reorder={false}
              onAdd={(t) => edit((b) => E.addExtensionItem(b, e.id, t))}
              onUpdate={(id, t) => edit((b) => E.updateExtensionItem(b, e.id, id, t))}
              onRemove={(id) => edit((b) => E.removeExtensionItem(b, e.id, id))}
              onMove={() => {}}
              onSource={(id, s) => edit((b) => E.setExtensionItemSource(b, e.id, id, s))}
            />
            <div className="pb-3 text-right">
              <Button variant="ghost" size="xs" onClick={() => edit((b) => E.removeExtension(b, e.id))}>
                <Trash2 data-icon="inline-start" /> Remove this block
              </Button>
            </div>
          </div>
        ))}
        {can("blueprint_advanced") && bp.extensions.length < 6 && (
          <form className="flex flex-wrap items-end gap-2 py-3.5" onSubmit={(ev) => (ev.preventDefault(), title.trim() && (edit((b) => E.addExtension(b, title)), setTitle("")))}>
            <div className="grid gap-1">
              <label htmlFor="ext-title" className="text-sm font-semibold">Add a block</label>
              <Input id="ext-title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} placeholder="e.g. Accessibility considerations" className="w-72" />
            </div>
            <Button type="submit" variant="outline" disabled={!title.trim()}>
              <Plus data-icon="inline-start" /> Add
            </Button>
          </form>
        )}
      </div>
    </section>
  );
}
