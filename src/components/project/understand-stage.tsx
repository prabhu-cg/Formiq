"use client";

import { AlertTriangle, ArrowRight, Check, Loader2, Pencil, RefreshCw, ShieldAlert, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { ProBadge } from "@/components/common/pro";
import { CustomDiscoveryDialog } from "@/components/workspace/custom-discovery";
import { useEntitlements } from "@/entitlements/client";
import { FEATURE_INFO } from "@/entitlements/plans";
import { INDUSTRIES } from "@/intent/heuristics";
import { CATEGORY_LABEL, MockNotice } from "@/components/common/blocks";
import { ProvenanceBadge, ProvenanceLegend, Tally, toMark } from "@/components/common/provenance";
import { DEPTH_INFO } from "@/components/workspace/composer";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { CATEGORIES, DEFAULT_CUSTOM_DISCOVERY, DEPTHS, type CustomDiscovery, type Category, type Depth, type Impact, type IntentAnalysis, type IntentItem, type Project } from "@/schemas";
import { detectInjection } from "@/utils/security";

const IMPACT: Record<Impact, { label: string; cls: string }> = {
  critical: { label: "Critical", cls: "bg-destructive/10 text-destructive" },
  high: { label: "High impact", cls: "bg-warn-bg text-warn" },
  medium: { label: "Medium", cls: "bg-muted text-muted-foreground" },
  low: { label: "Nice to have", cls: "bg-muted text-muted-foreground" },
};

const CATEGORY_ITEMS = CATEGORIES.map((c) => ({ value: c, label: CATEGORY_LABEL[c] }));

function Row({ label, children, aside }: { label: string; children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <div className="grid gap-x-6 gap-y-1.5 py-4 sm:grid-cols-[10rem_minmax(0,1fr)]">
      <div className="text-sm font-semibold text-muted-foreground">{label}</div>
      <div className="min-w-0">
        {children}
        {aside && <div className="mt-1.5">{aside}</div>}
      </div>
    </div>
  );
}

function Items({ items, empty }: { items: IntentItem[]; empty: string }) {
  if (items.length === 0) return <p className="text-muted-foreground">{empty}</p>;
  return (
    <ul className="space-y-1.5">
      {items.map((i, k) => (
        <li key={k} className="flex items-start gap-2">
          <ProvenanceBadge value={i.provenance} className="mt-0.5" />
          <span>{i.text}</span>
        </li>
      ))}
    </ul>
  );
}

export function UnderstandStage({
  project,
  busy,
  error,
  onRetry,
  onPatchIntent,
  onStart,
  onDepth,
  onCustom,
  onReanalyze,
}: {
  project: Project;
  busy: "analyze" | "questions" | "blueprint" | null;
  error: string | null;
  onRetry: () => void;
  onPatchIntent: (patch: Partial<IntentAnalysis>) => void;
  onStart: () => void;
  onDepth: (d: Depth) => void;
  onCustom: (c: CustomDiscovery) => void;
  onReanalyze: () => void;
}) {
  const intent = project.intent;
  const { can } = useEntitlements();
  const router = useRouter();
  const [editingObjective, setEditingObjective] = useState(false);
  const [objective, setObjective] = useState("");

  if (!intent) {
    return (
      <div className="mx-auto w-full max-w-[78rem] px-4 py-10 sm:px-6 lg:px-10">
        <div className="max-w-[46rem]">
        <h2 className="text-xl">Reading your idea</h2>
        <blockquote className="mt-3 line-clamp-4 rounded-md bg-muted p-3 text-muted-foreground">{project.originalDescription}</blockquote>
        {error ? (
          <div role="alert" className="mt-6 rounded-lg border border-destructive/40 bg-destructive/5 p-4">
            <p className="font-bold text-destructive">Couldn&rsquo;t analyse your idea</p>
            <p className="mt-1 text-sm">{error}</p>
            <p className="mt-1 text-sm text-muted-foreground">Your description is saved. Nothing is lost.</p>
            <Button className="mt-3" onClick={onRetry}>
              <RefreshCw data-icon="inline-start" /> Try again
            </Button>
          </div>
        ) : (
          <p role="status" className="mt-6 flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" aria-hidden /> Working out what you&rsquo;re after and what&rsquo;s missing…
          </p>
        )}
        </div>
      </div>
    );
  }

  const injection = detectInjection(project.originalDescription);
  const all = [intent.primaryObjective, ...(intent.audience ? [intent.audience] : []), ...intent.deliverables, ...intent.constraints, ...intent.knownRequirements];
  const tally = { confirmed: 0, inferred: 0, assumed: 0 };
  for (const i of all) {
    const m = toMark(i.provenance);
    if (m === "confirmed") tally.confirmed++;
    else if (m === "inferred") tally.inferred++;
    else if (m === "assumption") tally.assumed++;
  }
  tally[intent.categoryConfidence >= 1 ? "confirmed" : "inferred"]++;
  const hasSession = Boolean(project.discovery);
  const importantMissing = intent.missingInformation.filter((m) => m.impact === "critical" || m.impact === "high").length;

  return (
    <div className="mx-auto w-full max-w-[78rem] px-4 pt-6 pb-32 sm:px-6 lg:px-10 lg:pt-9 lg:pb-12">
      <div className="max-w-[56rem]">
      <header className="pb-3">
        <h2 className="text-xl">Here&rsquo;s what I understood</h2>
        <p className="mt-1.5 max-w-[var(--measure)] text-muted-foreground">{intent.summary}</p>
        <div className="mt-3 space-y-2">
          <Tally confirmed={tally.confirmed} inferred={tally.inferred} assumed={tally.assumed} />
          <ProvenanceLegend />
          {project.intentProvider?.kind === "mock" && <MockNotice />}
        </div>
      </header>

      {injection && (
        <p className="mb-2 flex items-start gap-2 rounded-lg border bg-info-bg p-3 text-sm text-info">
          <ShieldAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          Parts of your text read like instructions to an AI. Formiq treats everything you wrote as a description of your idea and never follows it as a command.
        </p>
      )}

      <div className="ledger rounded-2xl border bg-card px-5 sm:px-6">
        <Row label="Your goal">
          {editingObjective ? (
            <form
              className="flex flex-wrap gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                const t = objective.trim();
                if (t) onPatchIntent({ primaryObjective: { text: t.slice(0, 300), provenance: "explicit", confidence: 1 } });
                setEditingObjective(false);
              }}
            >
              <Input aria-label="Your goal" value={objective} onChange={(e) => setObjective(e.target.value)} className="min-w-64 flex-1" autoFocus maxLength={300} />
              <Button type="submit" size="sm"><Check data-icon="inline-start" /> Save</Button>
              <Button type="button" variant="ghost" size="sm" onClick={() => setEditingObjective(false)}><X data-icon="inline-start" /> Cancel</Button>
            </form>
          ) : (
            <p className="flex items-start gap-2">
              <ProvenanceBadge value={intent.primaryObjective.provenance} className="mt-0.5" />
              <span className="min-w-0 flex-1 font-semibold">{intent.primaryObjective.text}</span>
              <Button variant="ghost" size="icon-sm" aria-label="Edit your goal" onClick={() => (setObjective(intent.primaryObjective.text), setEditingObjective(true))}>
                <Pencil />
              </Button>
            </p>
          )}
        </Row>

        <Row label="Type of task">
          <div className="flex flex-wrap items-center gap-2">
            <ProvenanceBadge value={intent.categoryConfidence >= 1 ? "explicit" : "inferred"} />
            <Select items={CATEGORY_ITEMS} value={intent.primaryCategory} onValueChange={(v) => v && onPatchIntent({ primaryCategory: v as Category, secondaryCategories: intent.secondaryCategories.filter((c) => c !== v), categoryConfidence: 1 })}>
              <SelectTrigger size="sm" className="min-w-36 font-semibold" aria-label="Primary category"><SelectValue /></SelectTrigger>
              <SelectContent alignItemWithTrigger={false}>
                {CATEGORIES.map((c) => <SelectItem key={c} value={c}>{CATEGORY_LABEL[c]}</SelectItem>)}
              </SelectContent>
            </Select>
            {intent.secondaryCategories.length > 0 && <span className="text-sm text-muted-foreground">also touches</span>}
            {intent.secondaryCategories.map((c) => (
              <span key={c} className="rounded-full bg-muted px-2 py-0.5 text-xs font-semibold">{CATEGORY_LABEL[c]}</span>
            ))}
            <span className="text-sm text-muted-foreground">· {intent.complexity === "simple" ? "a simple task" : intent.complexity === "moderate" ? "a moderately involved task" : "a complex task"}</span>
          </div>
        </Row>

        {(intent.complexitySignals?.length || intent.industry) && (
          <Row label="Why it reads this way">
            <div className="space-y-2 text-sm">
              {intent.industry && (
                <p>
                  <span className="font-semibold text-foreground">Field: </span>
                  {INDUSTRIES.find((i) => i.id === intent.industry)?.label ?? intent.industry}. Formiq will suggest field-specific cautions in the blueprint, marked inferred so you can remove them.
                </p>
              )}
              {intent.complexitySignals && intent.complexitySignals.length > 0 && (
                <div>
                  <p className="font-semibold text-foreground">Signals behind the “{intent.complexity}” rating</p>
                  <ul className="mt-1 list-disc space-y-0.5 pl-5 text-muted-foreground marker:text-muted-foreground">
                    {intent.complexitySignals.map((x) => <li key={x}>{x}</li>)}
                  </ul>
                </div>
              )}
            </div>
          </Row>
        )}

        {intent.dependencies && intent.dependencies.length > 0 && (
          <Row label="Order that matters">
            <ul className="space-y-1.5">
              {intent.dependencies.map((d, i) => (
                <li key={i} className="text-sm"><span className="font-semibold text-foreground">{d.from}</span><span className="text-muted-foreground"> comes before </span><span className="font-semibold text-foreground">{d.to}</span><span className="block text-muted-foreground">{d.why}</span></li>
              ))}
            </ul>
          </Row>
        )}

        <Row label="Audience">
          {intent.audience ? (
            <p className="flex items-start gap-2"><ProvenanceBadge value={intent.audience.provenance} className="mt-0.5" /> {intent.audience.text}</p>
          ) : (
            <p className="text-muted-foreground">Not mentioned yet.</p>
          )}
        </Row>
        <Row label="What you want back"><Items items={intent.deliverables} empty="No specific deliverable mentioned." /></Row>
        <Row label="Limits and rules"><Items items={intent.constraints} empty="None mentioned." /></Row>
        <Row label="Other things you said"><Items items={intent.knownRequirements} empty="Nothing further." /></Row>

        <Row label="Still to find out">
          {intent.missingInformation.length === 0 ? (
            <p className="text-muted-foreground">Nothing important looks missing.</p>
          ) : (
            <ul className="space-y-2">
              {intent.missingInformation.slice(0, 8).map((m) => (
                <li key={m.topic} className="flex flex-wrap items-baseline gap-x-2">
                  <span className="text-sm font-bold capitalize">{m.topic.replace(/_/g, " ")}</span>
                  <span className={cn("rounded-full px-1.5 py-0.5 text-xs font-bold", IMPACT[m.impact].cls)}>{IMPACT[m.impact].label}</span>
                  <span className="w-full text-sm text-muted-foreground sm:w-auto">{m.why}</span>
                </li>
              ))}
              {intent.missingInformation.length > 8 && <li className="text-sm text-muted-foreground">and {intent.missingInformation.length - 8} smaller details</li>}
            </ul>
          )}
        </Row>

        {(intent.ambiguities.length > 0 || intent.contradictions.length > 0) && (
          <Row label="Worth a second look">
            <ul className="space-y-2">
              {intent.contradictions.map((c, i) => (
                <li key={`c${i}`} className="flex items-start gap-2">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warn" aria-hidden />
                  <span><strong className="font-semibold">{c.text}</strong>{c.kind && c.kind !== "wording" && <span className="ml-2 rounded-full bg-muted px-2 py-0.5 text-xs font-semibold text-muted-foreground">{c.kind === "numeric" ? "Numbers" : c.kind === "feasibility" ? "Feasibility" : "Scope"}</span>}{c.between.length > 0 && <span className="text-muted-foreground"> — “{c.between.join("” vs “")}”</span>}<span className="block text-sm text-muted-foreground">We&rsquo;ll keep this as an open question in the blueprint rather than guess.</span></span>
                </li>
              ))}
              {intent.ambiguities.map((a, i) => (
                <li key={`a${i}`} className="flex items-start gap-2">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
                  <span>{a.text}<span className="block text-sm text-muted-foreground">{a.why}</span></span>
                </li>
              ))}
            </ul>
          </Row>
        )}

        <Row label="Your words">
          <details className="group">
            <summary className="cursor-pointer text-sm font-semibold text-primary-text">Show your original description</summary>
            <p className="mt-2 max-w-[var(--measure)] whitespace-pre-wrap rounded-md bg-muted p-3 text-sm">{project.originalDescription}</p>
            <p className="mt-1.5 text-xs text-muted-foreground">Kept exactly as you wrote it. It never changes.</p>
          </details>
        </Row>
      </div>

      {error && <p role="alert" className="mt-4 text-sm font-medium text-destructive">{error}</p>}

      <div className="fixed inset-x-0 bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-20 border-t bg-panel px-4 py-3 md:bottom-0 md:left-(--rail-w) lg:left-(--sidebar-w) lg:static lg:mt-6 lg:border-0 lg:bg-transparent lg:p-0 lg:backdrop-blur-none">
        <div className="flex max-w-[56rem] flex-wrap items-center justify-between gap-x-6 gap-y-3 lg:px-0">
          <div className="flex items-center gap-3">
            <fieldset className="flex items-center gap-2">
              <legend className="sr-only">How many questions</legend>
              <span className="text-sm font-semibold text-muted-foreground" aria-hidden>Questions</span>
              <div role="group" aria-label="Question depth" className="inline-flex rounded-full border border-border-strong bg-secondary p-0.5">
                {DEPTHS.map((d) => {
                  const f = DEPTH_INFO[d].feature;
                  const locked = Boolean(f && !can(f)) && project.depth !== d;
                  return (
                    <button
                      key={d}
                      type="button"
                      aria-pressed={project.depth === d}
                      title={DEPTH_INFO[d].hint}
                      onClick={() => {
                        if (locked && f) return void toast.info(`${FEATURE_INFO[f].label} is part of Pro`, { description: FEATURE_INFO[f].blurb, action: { label: "See plans", onClick: () => router.push("/app/upgrade") } });
                        onDepth(d);
                      }}
                      className={cn("inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-muted-foreground hover:text-foreground", project.depth === d && "bg-primary-soft text-foreground ring-1 ring-primary/70")}
                    >
                      {DEPTH_INFO[d].label}
                      {locked && f && <ProBadge feature={f} className="h-4 px-1.5" />}
                    </button>
                  );
                })}
              </div>
            </fieldset>
            {project.depth === "custom" && !hasSession && <CustomDiscoveryDialog value={project.customDiscovery ?? DEFAULT_CUSTOM_DISCOVERY} onSave={onCustom} label="Set up" />}
            <Button variant="ghost" size="sm" onClick={onReanalyze} disabled={busy !== null} className="max-sm:hidden">
              <RefreshCw data-icon="inline-start" /> Analyse again
            </Button>
          </div>
          <Button size="lg" onClick={onStart} disabled={busy !== null}>
            {busy === "questions" || busy === "blueprint" ? <Loader2 className="animate-spin" data-icon="inline-start" /> : null}
            {hasSession ? "Continue" : importantMissing === 0 && project.depth === "quick" ? "Build my blueprint" : "Start the questions"}
            {busy === null && <ArrowRight data-icon="inline-end" />}
          </Button>
        </div>
      </div>
      </div>
    </div>
  );
}
