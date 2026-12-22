"use client";

import { ArrowLeft, ArrowRight, Check, CircleHelp, Lightbulb, Loader2, Pencil, Plus, SkipForward } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { ProvenanceBadge, ProvenanceLegend, Tally } from "@/components/common/provenance";
import { Segmented } from "@/components/common/segmented";
import { DepthSelect } from "@/components/workspace/composer";
import { CustomDiscoveryDialog } from "@/components/workspace/custom-discovery";
import { explainQuestion } from "@/discovery/question-bank";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  answerQuestion, canRequestMore, coverage, currentQuestion, describeAnswer, finish, goBack, goTo,
  hasEnough, isComplete, progress, sequence, setDepth, skippedAsNotWorthIt,
} from "@/discovery/engine";
import { cn } from "@/lib/utils";
import { DEFAULT_CUSTOM_DISCOVERY, type Answer, type Depth, type DiscoverySession, type IntentAnalysis, type Project, type Question } from "@/schemas";
import { nowIso } from "@/utils/id";

type Update = (fn: (p: Project) => Project) => void;

function splitAnswer(q: Question, a: Answer | undefined): { ids: string[]; text: string } {
  if (!a || a.status !== "answered") return { ids: [], text: "" };
  const labels = q.options.filter((o) => a.optionIds.includes(o.id)).map((o) => o.label);
  const joined = labels.join(", ");
  if (labels.length && a.value.startsWith(joined)) return { ids: a.optionIds, text: a.value.slice(joined.length).replace(/^\.\s*/, "") };
  return { ids: a.optionIds.filter((id) => q.options.some((o) => o.id === id)), text: labels.length ? "" : a.value };
}

function QuestionForm({
  question,
  existing,
  index,
  total,
  canBack,
  onBack,
  onSubmit,
  onUnknown,
  onSkip,
}: {
  question: Question;
  existing?: Answer;
  index: number;
  total: number;
  canBack: boolean;
  onBack: () => void;
  onSubmit: (value: string, optionIds: string[]) => void;
  onUnknown: () => void;
  onSkip: () => void;
}) {
  const init = splitAnswer(question, existing);
  const [ids, setIds] = useState<string[]>(init.ids);
  const [text, setText] = useState(init.text);
  const [showWhy, setShowWhy] = useState(false);
  const why = explainQuestion(question);
  const uid = useId();
  const headRef = useRef<HTMLHeadingElement>(null);
  const editing = Boolean(existing);

  useEffect(() => {
    headRef.current?.focus({ preventScroll: true });
  }, [question.id]);

  const labels = question.options.filter((o) => ids.includes(o.id)).map((o) => o.label);
  const value = [labels.join(", "), text.trim()].filter(Boolean).join(labels.length && text.trim() ? ". " : "");
  const hasInput = value.length > 0;

  function toggle(id: string) {
    setIds((cur) => (question.multiple ? (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]) : [id]));
  }

  function useSuggestion() {
    const s = question.suggestedAnswer;
    if (!s) return;
    const opt = question.options.find((o) => o.label.toLowerCase() === s.toLowerCase());
    if (opt) setIds([opt.id]);
    else setText(s);
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (hasInput) onSubmit(value, ids);
      }}
      aria-labelledby={`${uid}-q`}
    >
      <p className="tabular text-sm font-semibold text-muted-foreground" aria-live="polite">
        {total === 1 ? "Just one question" : `Question ${index + 1} of ${total}`}
        {editing && <span className="ml-2 font-normal">(you answered this earlier, change it or keep it)</span>}
      </p>
      <h3 id={`${uid}-q`} ref={headRef} tabIndex={-1} className="mt-2 max-w-[var(--measure)] text-xl leading-snug outline-none">
        {question.text}
      </h3>
      {question.conditionalOn && (
        <p className="mt-2 inline-flex items-center rounded-full bg-primary-soft px-2.5 py-1 text-xs font-semibold text-foreground">Follow-up: {question.conditionalOn.reason}</p>
      )}
      <p className="mt-2 flex max-w-[var(--measure)] items-start gap-2 text-sm text-muted-foreground">
        <Lightbulb className="mt-0.5 size-4 shrink-0" aria-hidden /> Why I&rsquo;m asking: {question.why}
      </p>
      <button type="button" aria-expanded={showWhy} aria-controls={`${uid}-why`} onClick={() => setShowWhy((v) => !v)} className="mt-1.5 text-sm font-semibold text-primary-text underline underline-offset-4">
        {showWhy ? "Hide the explanation" : "Why does this matter?"}
      </button>
      {showWhy && (
        <dl id={`${uid}-why`} className="mt-2 max-w-[var(--measure)] space-y-2 rounded-xl border bg-surface p-3.5 text-sm">
          <div><dt className="font-semibold text-foreground">How important it is</dt><dd className="text-muted-foreground">{why.importance}</dd></div>
          <div><dt className="font-semibold text-foreground">What it changes in your prompt</dt><dd className="text-muted-foreground">{why.effect}</dd></div>
          <div><dt className="font-semibold text-foreground">If you skip it</dt><dd className="text-muted-foreground">{why.ifSkipped}</dd></div>
          <div><dt className="font-semibold text-foreground">If you don&rsquo;t know</dt><dd className="text-muted-foreground">{why.ifUnknown}</dd></div>
          {why.followUp && <div><dt className="font-semibold text-foreground">Why it&rsquo;s being asked now</dt><dd className="text-muted-foreground">{why.followUp}</dd></div>}
        </dl>
      )}

      {question.options.length > 0 && (
        <fieldset className="mt-5">
          <legend className="sr-only">{question.multiple ? "Choose any that apply" : "Choose one"}</legend>
          {question.multiple && <p className="mb-2 text-xs font-semibold text-muted-foreground" aria-hidden>Choose any that apply</p>}
          <div className="grid gap-2 sm:grid-cols-2">
            {question.options.map((o) => {
              const on = ids.includes(o.id);
              return (
                <label
                  key={o.id}
                  className={cn(
                    "flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border px-3.5 py-2.5 text-sm font-semibold transition-colors hover:bg-[var(--state-hover)] has-focus-visible:ring-3 has-focus-visible:ring-ring/50",
                    on && "border-primary bg-primary-soft text-foreground hover:bg-primary-soft",
                  )}
                >
                  <input
                    type={question.multiple ? "checkbox" : "radio"}
                    name={`${uid}-opt`}
                    checked={on}
                    onChange={() => toggle(o.id)}
                    className="size-4 shrink-0 accent-[var(--primary)]"
                  />
                  {o.label}
                </label>
              );
            })}
          </div>
        </fieldset>
      )}

      <div className="mt-4">
        <label htmlFor={`${uid}-t`} className="text-sm font-semibold">
          {question.options.length > 0 ? "Or say it your own way" : "Your answer"} <span className="font-normal text-muted-foreground">(optional detail)</span>
        </label>
        <Textarea
          id={`${uid}-t`}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && hasInput) {
              e.preventDefault();
              onSubmit(value, ids);
            }
          }}
          rows={question.options.length ? 2 : 3}
          maxLength={1400}
          placeholder={question.placeholder ?? "Type here…"}
          className="mt-1.5 max-w-[var(--measure)]"
        />
        {question.suggestedAnswer && !hasInput && (
          <button type="button" onClick={useSuggestion} className="mt-2 text-sm font-semibold text-primary-text hover:underline">
            Use the suggestion: “{question.suggestedAnswer}”
          </button>
        )}
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-2">
        <Button type="submit" size="lg" disabled={!hasInput}>
          {editing ? "Save and continue" : "Next"} <ArrowRight data-icon="inline-end" />
        </Button>
        <Button type="button" variant="outline" onClick={onUnknown} title="Formiq will use a sensible default and label it as an assumption">
          <CircleHelp data-icon="inline-start" /> I don&rsquo;t know
        </Button>
        <Button type="button" variant="ghost" onClick={onSkip}>
          <SkipForward data-icon="inline-start" /> Skip
        </Button>
        <Button type="button" variant="ghost" onClick={onBack} disabled={!canBack} className="sm:ml-auto">
          <ArrowLeft data-icon="inline-start" /> Back
        </Button>
      </div>
      <p className="mt-3 text-xs text-muted-foreground">
        &ldquo;I don&rsquo;t know&rdquo; uses a sensible default{question.defaultAssumption ? <> (<em>{question.defaultAssumption}</em>)</> : ""} and marks it as assumed. &ldquo;Skip&rdquo; leaves it out.
      </p>
    </form>
  );
}

function SoFar({ intent, session, onEdit }: { project: Project; intent: IntentAnalysis; session: DiscoverySession; onEdit: (i: number) => void }) {
  const byId = new Map(session.pool.map((q) => [q.id, q]));
  const cov = coverage(session, intent);
  const answers = session.asked.map((id) => session.answers[id]).filter(Boolean);
  const said = [intent.primaryObjective, ...(intent.audience ? [intent.audience] : []), ...intent.constraints].filter((i) => i.provenance === "explicit").length + answers.filter((a) => a.status === "answered").length;
  const assumed = answers.filter((a) => a.status === "unknown").length;
  const inferred = [intent.primaryObjective, ...(intent.audience ? [intent.audience] : []), ...intent.constraints].filter((i) => i.provenance === "inferred").length;
  const resolved = new Set(session.pool.filter((q) => session.answers[q.id]).map((q) => q.topic));
  const open = intent.missingInformation.filter((m) => (m.impact === "critical" || m.impact === "high") && !resolved.has(m.topic));
  return (
    <div className="space-y-6 rounded-2xl border bg-panel p-4 sm:p-5">
      <div>
        <h3 className="text-base font-bold">What I have so far</h3>
        <Tally className="mt-1.5" confirmed={said} inferred={inferred} assumed={assumed} />
        <ProvenanceLegend className="mt-2" />
      </div>

      <section aria-labelledby="sf-idea">
        <h4 id="sf-idea" className="text-sm font-bold">From your description</h4>
        <ul className="mt-2 space-y-2 text-sm">
          {[intent.primaryObjective, ...(intent.audience ? [intent.audience] : []), ...intent.constraints.slice(0, 3)].map((i, k) => (
            <li key={k} className="flex items-start gap-2">
              <ProvenanceBadge value={i.provenance} className="mt-0.5" />
              <span className="min-w-0 break-words">{i.text}</span>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="sf-ans">
        <h4 id="sf-ans" className="text-sm font-bold">Your answers ({session.asked.length})</h4>
        {session.asked.length === 0 ? (
          <p className="mt-1.5 text-sm text-muted-foreground">Each answer lands here as soon as you give it. You can change any of them.</p>
        ) : (
          <ul className="ledger mt-1">
            {session.asked.map((id, i) => {
              const q = byId.get(id);
              const a = session.answers[id];
              if (!q || !a) return null;
              return (
                <li key={`${id}:${a.answeredAt}`} className="animate-ledger-in py-2.5">
                  <div className="flex items-start gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm text-muted-foreground">{q.text}</p>
                      <p className="mt-1 flex items-start gap-2 text-sm">
                        {a.status === "answered" && <ProvenanceBadge value="confirmed" className="mt-0.5" />}
                        {a.status === "unknown" && <ProvenanceBadge value="assumption" className="mt-0.5" />}
                        {a.status === "skipped" && <span className="mt-0.5 inline-flex h-5 items-center rounded-full bg-muted px-1.5 text-xs font-bold text-muted-foreground">Skipped</span>}
                        <span className={cn("min-w-0 break-words", a.status === "skipped" && "text-muted-foreground")}>
                          {a.status === "unknown" ? q.defaultAssumption ?? "A sensible default" : a.status === "skipped" ? "Left out" : describeAnswer(a)}
                        </span>
                      </p>
                    </div>
                    <Button variant="ghost" size="icon-sm" aria-label={`Edit answer: ${q.text}`} onClick={() => onEdit(i)}><Pencil /></Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section aria-labelledby="sf-cov">
        <h4 id="sf-cov" className="text-sm font-bold">Still open</h4>
        {open.length === 0 ? (
          <p className="mt-1.5 flex items-center gap-1.5 text-sm text-src-confirmed"><Check className="size-4" aria-hidden /> Every important gap has an answer.</p>
        ) : (
          <>
            <p className="mt-1 text-sm text-muted-foreground">{cov.addressed} of {cov.total} key details covered.</p>
            <ul className="mt-1.5 list-disc space-y-0.5 pl-5 text-sm marker:text-muted-foreground">
              {open.map((m) => <li key={m.topic} className="capitalize">{m.topic.replace(/_/g, " ")}</li>)}
            </ul>
          </>
        )}
      </section>
    </div>
  );
}

export function DiscoveryStage({
  project,
  update,
  busy,
  error,
  onBuild,
  onMore,
}: {
  project: Project;
  update: Update;
  busy: "analyze" | "questions" | "blueprint" | null;
  error: string | null;
  onBuild: () => void;
  onMore: () => Promise<number>;
}) {
  const intent = project.intent!;
  const session = project.discovery!;
  const [view, setView] = useState<"question" | "sofar">("question");
  const [noMore, setNoMore] = useState(false);

  const seq = useMemo(() => sequence(session, intent), [session, intent]);
  const q = currentQuestion(session, intent);
  const complete = isComplete(session, intent);
  const prog = progress(session, intent);
  const enough = hasEnough(session, intent);

  // Answering the last question builds the prompt straight away. Reopening a finished session never does.
  const wasComplete = useRef(complete);
  useEffect(() => {
    if (complete && !wasComplete.current && !project.blueprint && busy === null) onBuild();
    wasComplete.current = complete;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [complete]);

  const apply = (fn: (s: DiscoverySession) => DiscoverySession) => update((p) => (p.discovery ? { ...p, discovery: fn(p.discovery) } : p));
  const submit = (status: "answered" | "skipped" | "unknown", value = "", optionIds: string[] = []) => {
    if (!q) return;
    apply((s) => answerQuestion(s, q.id, { status, value, optionIds }, nowIso(), intent));
  };

  return (
    <div className="mx-auto w-full max-w-[78rem] px-4 py-6 sm:px-6 lg:px-10 lg:py-9">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-3">
            <div role="progressbar" aria-label="Question progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={prog.percent} className="h-1.5 w-full max-w-64 overflow-hidden rounded-full bg-border">
              <div className="h-full rounded-full bg-primary transition-[width] duration-200" style={{ width: `${prog.percent}%` }} />
            </div>
            <span className="tabular shrink-0 text-xs font-semibold text-muted-foreground">{prog.answered} of {prog.total} answered</span>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-sm font-semibold text-muted-foreground max-sm:sr-only">Questions</span>
          <DepthSelect size="sm" value={project.depth} onChange={(d: Depth) => update((p) => ({ ...p, depth: d, discovery: p.discovery ? setDepth(p.discovery, d, nowIso(), d === "custom" ? (p.customDiscovery ?? p.discovery.custom ?? DEFAULT_CUSTOM_DISCOVERY) : undefined) : p.discovery }))} />
          {project.depth === "custom" && (
            <CustomDiscoveryDialog value={session.custom ?? project.customDiscovery ?? DEFAULT_CUSTOM_DISCOVERY} onSave={(c) => update((p) => ({ ...p, customDiscovery: c, discovery: p.discovery ? setDepth(p.discovery, "custom", nowIso(), c) : p.discovery }))} label="Settings" />
          )}
        </div>
      </div>

      <div className="mb-4 lg:hidden">
        <Segmented
          label="Discovery view"
          value={view}
          onChange={setView}
          options={[{ value: "question", label: complete ? "Review" : "Question" }, { value: "sofar", label: `So far (${session.asked.length})` }]}
          className="w-full [&>button]:flex-1"
        />
      </div>

      <div className="grid gap-x-10 gap-y-8 lg:grid-cols-[minmax(0,1fr)_24rem]">
        <section aria-label="Questions" className={cn("min-w-0", view !== "question" && "max-lg:hidden")}>
          {error && <p role="alert" className="mb-4 rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm font-medium text-destructive">{error}</p>}
          {!complete && enough && (
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-src-confirmed-bg px-4 py-3 text-sm text-src-confirmed">
              <p className="flex items-center gap-2 font-semibold"><Check className="size-4" aria-hidden /> You&rsquo;ve covered the essentials. More answers make it sharper, but you can build now.</p>
              <Button size="sm" onClick={() => (apply((s) => finish(s, nowIso())), onBuild())} disabled={busy !== null}>Build my prompt</Button>
            </div>
          )}

          {complete || !q ? (
            <div>
              <h3 className="text-xl">That&rsquo;s everything I need to ask</h3>
              <p className="mt-2 max-w-[var(--measure)] text-muted-foreground">
                You answered {prog.answered} question{prog.answered === 1 ? "" : "s"}. I&rsquo;ll turn them into your prompt now. The blueprint behind it stays open to review and edit.
              </p>
              <div className="mt-6 flex flex-wrap items-center gap-2">
                <Button size="lg" onClick={onBuild} disabled={busy !== null}>
                  {busy === "blueprint" ? <Loader2 className="animate-spin" data-icon="inline-start" /> : null}
                  Build my prompt <ArrowRight data-icon="inline-end" />
                </Button>
                <Button
                  variant="outline"
                  disabled={busy !== null || !canRequestMore(session)}
                  onClick={async () => {
                    setNoMore(false);
                    if ((await onMore()) === 0) setNoMore(true);
                  }}
                >
                  {busy === "questions" ? <Loader2 className="animate-spin" data-icon="inline-start" /> : <Plus data-icon="inline-start" />}
                  Ask me more questions
                </Button>
                <Button variant="ghost" disabled={seq.length === 0} onClick={() => apply((s) => goBack(s, nowIso()))}>
                  <ArrowLeft data-icon="inline-start" /> Back to my answers
                </Button>
              </div>
              {skippedAsNotWorthIt(session, intent) > 0 && (
                <p className="mt-4 max-w-[var(--measure)] text-sm text-muted-foreground">
                  I stopped here on purpose: {skippedAsNotWorthIt(session, intent)} more question{skippedAsNotWorthIt(session, intent) === 1 ? "" : "s"} would add very little for this task, so I didn&rsquo;t ask. You can still ask for more.
                </p>
              )}
              {noMore && <p role="status" className="mt-3 text-sm text-muted-foreground">No more useful questions came up. Your prompt is ready to build.</p>}
              {!canRequestMore(session) && <p className="mt-3 text-sm text-muted-foreground">That&rsquo;s the maximum number of extra rounds for one project.</p>}
            </div>
          ) : (
            <>
              <QuestionForm
                key={`${q.id}:${session.answers[q.id]?.answeredAt ?? "new"}`}
                question={q}
                existing={session.answers[q.id]}
                index={session.cursor}
                total={seq.length}
                canBack={session.cursor > 0}
                onBack={() => apply((s) => goBack(s, nowIso()))}
                onSubmit={(v, ids) => submit("answered", v, ids)}
                onUnknown={() => submit("unknown")}
                onSkip={() => submit("skipped")}
              />
              <div className="mt-8 border-t pt-4">
                <Button variant="ghost" size="sm" disabled={busy !== null} onClick={() => (apply((s) => finish(s, nowIso())), onBuild())}>
                  Skip the rest and build my prompt
                </Button>
              </div>
            </>
          )}
        </section>

        <aside aria-label="What I have so far" className={cn("min-w-0", view !== "sofar" && "max-lg:hidden")}>
          <SoFar
            project={project}
            intent={intent}
            session={session}
            onEdit={(i) => {
              apply((s) => goTo(s, i, intent, nowIso()));
              setView("question");
            }}
          />
        </aside>
      </div>
    </div>
  );
}

