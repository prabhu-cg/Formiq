"use client";

import { ArrowDown, ArrowRight, ArrowUp, Check, ChevronDown, Loader2, RefreshCw } from "lucide-react";
import { useState } from "react";
import { CATEGORY_LABEL, ConfirmDialog, MockNotice } from "@/components/common/blocks";
import { ProvenanceLegend } from "@/components/common/provenance";
import { Segmented } from "@/components/common/segmented";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import * as E from "@/blueprint/edit";
import type { FieldPath, ListPath } from "@/blueprint/edit";
import { cn } from "@/lib/utils";
import { CATEGORIES, COMPLEXITIES, SECTION_LABELS, type Blueprint, type Category, type Project, type SectionKey } from "@/schemas";
import { useEntitlements } from "@/entitlements/client";
import { STYLE_ORDER, STYLES } from "@/prompt-generator/styles";
import { ProBadge } from "@/components/common/pro";
import { FieldEditor, ListEditor, type AdvancedItemControls, type Edit } from "./blueprint-editors";
import { ExtensionsEditor, ReviewTools } from "./blueprint-tools";

const CATEGORY_ITEMS = CATEGORIES.map((c) => ({ value: c, label: CATEGORY_LABEL[c] }));

function SectionShell({
  id,
  title,
  blurb,
  index,
  count,
  open,
  onToggle,
  onMove,
  onRegenerate,
  regenerating,
  children,
}: {
  id: SectionKey;
  title: string;
  blurb: string;
  index: number;
  count: number;
  open: boolean;
  onToggle: () => void;
  onMove: (dir: -1 | 1) => void;
  onRegenerate: () => void;
  regenerating: boolean;
  children: React.ReactNode;
}) {
  return (
    <section id={`bp-${id}`} aria-labelledby={`bp-${id}-h`} className="scroll-mt-20 overflow-hidden rounded-2xl border bg-card">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 px-4 py-2.5">
        <button type="button" aria-expanded={open} aria-controls={`bp-${id}-body`} onClick={onToggle} className="flex min-w-0 flex-1 items-center gap-2 rounded-md py-1 text-left">
          <ChevronDown className={cn("size-4 shrink-0 text-muted-foreground transition-transform", !open && "-rotate-90")} aria-hidden />
          <span className="min-w-0">
            <span id={`bp-${id}-h`} className="block text-base font-bold">{title}</span>
            <span className="block text-xs text-muted-foreground max-sm:hidden">{blurb}</span>
          </span>
        </button>
        <div className="flex items-center gap-0.5">
          <Button variant="ghost" size="sm" onClick={onRegenerate} disabled={regenerating} aria-label={`Regenerate ${title}`}>
            {regenerating ? <Loader2 className="animate-spin" data-icon="inline-start" /> : <RefreshCw data-icon="inline-start" />}
            <span className="max-sm:sr-only">Regenerate</span>
          </Button>
          <Button variant="ghost" size="icon-sm" aria-label={`Move ${title} up`} disabled={index === 0} onClick={() => onMove(-1)}><ArrowUp /></Button>
          <Button variant="ghost" size="icon-sm" aria-label={`Move ${title} down`} disabled={index === count - 1} onClick={() => onMove(1)}><ArrowDown /></Button>
        </div>
      </div>
      {open && (
        <div id={`bp-${id}-body`} className="ledger border-t px-4 sm:px-5">
          {children}
        </div>
      )}
    </section>
  );
}

export function BlueprintStage({
  project,
  update,
  regenerating,
  error,
  onRegenerate,
  onApprove,
  onGoPrompt,
  approving,
}: {
  project: Project;
  update: (fn: (p: Project) => Project) => void;
  regenerating: SectionKey | null;
  error: string | null;
  onRegenerate: (s: SectionKey) => void;
  onApprove: () => void;
  onGoPrompt: () => void;
  approving: boolean;
}) {
  const bp = project.blueprint!;
  const edit: Edit = (fn) => update((p) => (p.blueprint ? { ...p, blueprint: fn(p.blueprint) } : p));
  const [closed, setClosed] = useState<Set<SectionKey>>(new Set());
  const [confirm, setConfirm] = useState<SectionKey | null>(null);
  const counts = E.countBySource(bp);
  const issues = E.approvalIssues(bp);
  const hasPrompt = project.prompts.length > 0;
  const { can } = useEntitlements();
  const advancedOn = can("blueprint_advanced");
  const candidates = E.LIST_PATHS.flatMap((p) => E.listOf(bp, p).map((i) => ({ id: i.id, text: i.text })));

  const F = (path: FieldPath, label: string, hint?: string, multiline = false, placeholder?: string) => {
    const f = E.getField(bp, path);
    return (
      <FieldEditor
        key={path}
        label={label}
        hint={hint}
        text={f.text}
        source={f.source}
        multiline={multiline}
        placeholder={placeholder}
        onSave={(t) => edit((b) => E.setField(b, path, t))}
        onSource={(s) => edit((b) => E.setFieldSource(b, path, s))}
      />
    );
  };
  const advFor = (path: ListPath): AdvancedItemControls | undefined =>
    E.REQUIREMENT_PATHS.includes(path) || path === "requirements.constraints" || path === "execution.deliverables"
      ? {
          enabled: advancedOn,
          candidates,
          onPriority: (id, pr) => edit((b) => E.setPriority(b, path, id, pr)),
          onGroup: (id, g) => edit((b) => E.setGroup(b, path, id, g)),
          onDeps: (id, deps) => {
            const res = E.setDependencies(bp, path, id, deps);
            if (res.rejected.length === 0) edit((b) => E.setDependencies(b, path, id, deps).bp);
            return res.rejected;
          },
        }
      : undefined;
  const L = (path: ListPath, label: string, items: Blueprint["requirements"]["functional"], placeholder: string, hint?: string, resolve = false) => (
    <ListEditor
      key={path}
      label={label}
      hint={hint}
      items={items}
      placeholder={placeholder}
      onAdd={(t) => edit((b) => E.addItem(b, path, t))}
      onUpdate={(id, t) => edit((b) => E.updateItem(b, path, id, t))}
      onRemove={(id) => edit((b) => E.removeItem(b, path, id))}
      onMove={(id, d) => edit((b) => E.moveItem(b, path, id, d))}
      onSource={(id, s) => edit((b) => E.setItemSource(b, path, id, s))}
      onResolve={resolve ? (id, a) => edit((b) => E.resolveOpenQuestion(b, id, a)) : undefined}
      advanced={advFor(path)}
    />
  );

  const bodies: Record<SectionKey, { blurb: string; node: React.ReactNode }> = {
    overview: {
      blurb: "What this is and what it's for",
      node: (
        <>
          <div className="grid gap-x-6 gap-y-1 py-3.5 sm:grid-cols-[9.5rem_minmax(0,1fr)]">
            <label htmlFor="bp-name" className="text-sm font-semibold">Project name</label>
            <Input id="bp-name" defaultValue={bp.overview.name} key={bp.overview.name} maxLength={80} onBlur={(e) => e.target.value.trim() && e.target.value.trim() !== bp.overview.name && (edit((b) => E.setOverview(b, { name: e.target.value.trim() })), update((p) => ({ ...p, name: e.target.value.trim() })))} className="max-w-md" />
          </div>
          {F("overview.objective", "Objective", "The one-line goal", true)}
          <div className="grid gap-x-6 gap-y-1 py-3.5 sm:grid-cols-[9.5rem_minmax(0,1fr)]">
            <span className="text-sm font-semibold" id="bp-cat-l">Category</span>
            <div className="flex flex-wrap items-center gap-3">
              <Select items={CATEGORY_ITEMS} value={bp.overview.category} onValueChange={(v) => v && edit((b) => E.setOverview(b, { category: v as Category }))}>
                <SelectTrigger size="sm" className="min-w-36" aria-labelledby="bp-cat-l"><SelectValue /></SelectTrigger>
                <SelectContent alignItemWithTrigger={false}>{CATEGORIES.map((c) => <SelectItem key={c} value={c}>{CATEGORY_LABEL[c]}</SelectItem>)}</SelectContent>
              </Select>
              <Segmented label="Complexity" value={bp.overview.complexity} onChange={(v) => edit((b) => E.setOverview(b, { complexity: v }))} options={COMPLEXITIES.map((c) => ({ value: c, label: c[0].toUpperCase() + c.slice(1) }))} />
            </div>
          </div>
          {F("overview.background", "Background", "Relevant history", true)}
        </>
      ),
    },
    context: {
      blurb: "Who it's for and where it will be used",
      node: (
        <>
          {F("context.audience", "Audience")}
          {F("context.environment", "Environment", "Platform or setting")}
          {F("context.existingSituation", "Current situation", undefined, true)}
          {L("context.references", "References", bp.context.references, "Add a link, sample or example", "Things to match or draw on")}
        </>
      ),
    },
    requirements: {
      blurb: "What it must do, and what it must not",
      node: (
        <>
          {L("requirements.functional", "Must do", bp.requirements.functional, "Add a requirement", "Functional requirements")}
          {L("requirements.nonFunctional", "Quality needs", bp.requirements.nonFunctional, "e.g. Works offline", "Non-functional requirements")}
          {L("requirements.constraints", "Constraints", bp.requirements.constraints, "e.g. Under 300 words", "Hard limits")}
          {L("requirements.preferences", "Preferences", bp.requirements.preferences, "e.g. Short paragraphs", "Nice-to-haves")}
          {L("requirements.exclusions", "Avoid", bp.requirements.exclusions, "e.g. Technical jargon", "Exclusions")}
        </>
      ),
    },
    execution: {
      blurb: "How the AI should go about it",
      node: (
        <>
          {F("execution.role", "AI role", "Who the AI should act as", true)}
          {F("execution.objective", "Task objective", undefined, true)}
          {L("execution.approach", "Approach", bp.execution.approach, "Add a way of working")}
          {L("execution.tasks", "Tasks", bp.execution.tasks, "Add a task")}
          {L("execution.deliverables", "Deliverables", bp.execution.deliverables, "Add something to hand back")}
          {F("execution.outputFormat", "Output format", "e.g. Markdown table, email")}
        </>
      ),
    },
    quality: {
      blurb: "How you'll know it's good",
      node: (
        <>
          {L("quality.acceptanceCriteria", "Acceptance criteria", bp.quality.acceptanceCriteria, "A check the result must pass")}
          {L("quality.successConditions", "Success looks like", bp.quality.successConditions, "What a great result achieves")}
          {L("quality.assumptions", "Assumptions", bp.quality.assumptions, "Something being assumed", "Defaults in use. Check them")}
          {L("quality.openQuestions", "Open questions", bp.quality.openQuestions, "Something still undecided", "Click Answer to resolve one", true)}
        </>
      ),
    },
    output: {
      blurb: "Tone, language and shape of the answer",
      node: (
        <>
          {F("output.tone", "Tone")}
          {F("output.language", "Language")}
          {F("output.structure", "Length and structure", undefined, true)}
          <div className="grid gap-x-6 gap-y-1 py-3.5 sm:grid-cols-[9.5rem_minmax(0,1fr)]">
            <span className="text-sm font-semibold">Level of detail</span>
            <Segmented label="Level of detail" value={bp.output.detailLevel} onChange={(v) => edit((b) => E.setDetailLevel(b, v))} options={STYLE_ORDER.map((d) => ({ value: d, label: STYLES[d].label }))} />
            {bp.output.detailLevel === "comprehensive" && !can("model_advanced") && <p className="text-sm text-muted-foreground sm:col-start-2"><ProBadge feature="model_advanced" className="mr-1.5" />Comprehensive output is a Pro style, so prompts use Detailed on this plan.</p>}
          </div>
        </>
      ),
    },
  };

  const toggle = (k: SectionKey) => setClosed((c) => (c.has(k) ? new Set([...c].filter((x) => x !== k)) : new Set(c).add(k)));
  const jump = (k: SectionKey) => {
    setClosed((c) => new Set([...c].filter((x) => x !== k)));
    queueMicrotask(() => document.getElementById(`bp-${k}`)?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };

  return (
    <div className="mx-auto w-full max-w-[78rem] px-4 pt-6 pb-36 sm:px-6 lg:px-10 lg:pt-9 lg:pb-28">
      <header className="mb-5 flex flex-wrap items-start justify-between gap-x-8 gap-y-3">
        <div className="min-w-0">
          <h2 className="text-xl">Review your blueprint</h2>
          <p className="mt-1.5 max-w-[var(--measure)] text-muted-foreground">
            This is the plan the prompt will be written from. Change anything, or click a marker to say whether a line is yours, inferred, or assumed. Nothing is generated until you approve it.
          </p>
          {project.blueprintProvider?.kind === "mock" && <MockNotice className="mt-2" />}
        </div>
        <div className="text-sm">
          <p className="tabular font-semibold">
            {counts.confirmed} you said · {counts.inferred} inferred · {counts.assumption} assumed
          </p>
          <ProvenanceLegend className="mt-2 max-w-md" />
        </div>
      </header>

      {error && <p role="alert" className="mb-4 rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm font-medium text-destructive">{error}</p>}

      <div className="grid gap-x-10 gap-y-6 lg:grid-cols-[13rem_minmax(0,1fr)]">
        <nav aria-label="Blueprint sections" className="max-lg:hidden">
          <ol className="sticky top-6 space-y-0.5">
            {bp.sectionOrder.map((k) => (
              <li key={k}>
                <button type="button" onClick={() => jump(k)} className="h-8 w-full rounded-md px-2.5 text-left text-sm font-semibold text-muted-foreground hover:bg-[var(--state-hover)] hover:text-foreground">
                  {SECTION_LABELS[k]}
                </button>
              </li>
            ))}
          </ol>
        </nav>

        <div className="min-w-0 space-y-4">
          <ReviewTools project={project} edit={edit} />
          {bp.sectionOrder.map((k, i) => (
            <SectionShell
              key={k}
              id={k}
              title={SECTION_LABELS[k]}
              blurb={bodies[k].blurb}
              index={i}
              count={bp.sectionOrder.length}
              open={!closed.has(k)}
              onToggle={() => toggle(k)}
              onMove={(d) => edit((b) => E.moveSection(b, k, d))}
              onRegenerate={() => setConfirm(k)}
              regenerating={regenerating === k}
            >
              {bodies[k].node}
            </SectionShell>
          ))}
          <ExtensionsEditor bp={bp} edit={edit} ListEditor={ListEditor} />
        </div>
      </div>

      <div className="fixed inset-x-0 bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-20 border-t bg-panel px-4 py-3 sm:px-6 md:bottom-0 md:left-(--rail-w) lg:left-(--sidebar-w) lg:px-10">
        <div className="mx-auto flex max-w-[78rem] flex-wrap items-center justify-between gap-x-6 gap-y-2">
          <p className="text-sm" role="status">
            {issues.length > 0 ? (
              <span className="font-semibold text-destructive">{issues.join(" ")}</span>
            ) : bp.approved ? (
              <span className="flex items-center gap-1.5 font-semibold text-src-confirmed"><Check className="size-4" aria-hidden /> Approved. Ready to generate.</span>
            ) : (
              <span className="text-muted-foreground">
                {bp.quality.openQuestions.length > 0 ? `${bp.quality.openQuestions.length} open question${bp.quality.openQuestions.length === 1 ? "" : "s"}. You can still approve; the prompt will ask the AI to confirm them.` : "Looks complete. Approve when you're happy with it."}
              </span>
            )}
          </p>
          <div className="flex items-center gap-2">
            {hasPrompt && (
              <Button variant="outline" onClick={onGoPrompt}>View current prompt</Button>
            )}
            <Button size="lg" disabled={issues.length > 0 || approving} onClick={onApprove}>
              {approving ? <Loader2 className="animate-spin" data-icon="inline-start" /> : null}
              {hasPrompt ? "Approve and regenerate prompt" : "Approve and generate prompt"} <ArrowRight data-icon="inline-end" />
            </Button>
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={confirm !== null}
        onOpenChange={(o) => !o && setConfirm(null)}
        title={`Regenerate “${confirm ? SECTION_LABELS[confirm] : ""}”?`}
        description="Inferred and assumed lines in this section are replaced with a fresh version. Anything you wrote, edited or confirmed is kept."
        confirmLabel="Regenerate section"
        onConfirm={() => {
          if (confirm) onRegenerate(confirm);
        }}
      />
    </div>
  );
}
