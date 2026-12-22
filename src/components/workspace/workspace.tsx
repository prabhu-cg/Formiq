"use client";

import { ArrowRight, FolderOpen, Lightbulb, Lock, X } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { findTemplate } from "@/blueprint/template-lookup";
import { useEntitlements } from "@/entitlements/client";
import { toast } from "sonner";
import { EmptyState } from "@/components/common/blocks";
import { Button } from "@/components/ui/button";
import { useProjects, useSettings } from "@/hooks/use-projects";
import { cn } from "@/lib/utils";
import { CATEGORY_LABEL } from "@/components/common/blocks";
import { IdeaComposer } from "./composer";
import { CATEGORY_ORDER, DEFAULT_EXAMPLES, EXAMPLES } from "./examples";
import { ProjectRow } from "./project-list";
import { Skeleton } from "@/components/ui/skeleton";

function Onboarding() {
  const { settings, ready, update } = useSettings();
  if (!ready || settings.onboardingDismissed) return null;
  return (
    <section aria-labelledby="how-it-works" className="rounded-2xl border bg-panel p-4">
      <div className="flex items-start justify-between gap-3">
        <h2 id="how-it-works" className="text-base font-bold">How Formiq works</h2>
        <Button variant="ghost" size="icon-sm" aria-label="Dismiss how it works" onClick={() => update({ onboardingDismissed: true })}>
          <X />
        </Button>
      </div>
      <ol className="mt-2 space-y-2 text-sm">
        <li><span className="font-bold">1. Say it loosely.</span> <span className="text-muted-foreground">No prompt skills needed.</span></li>
        <li><span className="font-bold">2. Answer a few questions.</span> <span className="text-muted-foreground">Skip any, or say &ldquo;I don&rsquo;t know&rdquo;.</span></li>
        <li><span className="font-bold">3. Review, then copy.</span> <span className="text-muted-foreground">Edit the blueprint, get your prompt.</span></li>
      </ol>
      <p className="mt-3 text-sm text-muted-foreground">Every line is marked <span className="font-semibold text-src-confirmed">You said</span>, <span className="font-semibold text-src-inferred">Inferred</span> or <span className="font-semibold text-src-assumed">Assumed</span>, so you can see what was guessed.</p>
    </section>
  );
}

function RecentProjects({ limit = 5 }: { limit?: number }) {
  const { projects, loading, error } = useProjects();
  return (
    <section aria-labelledby="recent-h">
      <div className="flex items-baseline justify-between">
        <h2 id="recent-h" className="text-base font-bold">
          Recent projects
        </h2>
        {projects && projects.length > limit && (
          <Link href="/app/projects" className="text-sm font-semibold text-primary-text hover:underline">
            View all {projects.length}
          </Link>
        )}
      </div>
      {loading ? (
        <div className="mt-3 space-y-3" aria-hidden>
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
        </div>
      ) : error ? (
        <p role="alert" className="mt-3 text-sm text-destructive">{error}</p>
      ) : projects && projects.length > 0 ? (
        <ul className="ledger mt-1">
          {projects.slice(0, limit).map((p) => (
            <ProjectRow key={p.id} project={p} compact />
          ))}
        </ul>
      ) : (
        <EmptyState icon={FolderOpen} title="No projects yet" className="mt-3">
          Your first idea will show up here. Everything is saved in this browser, so it&rsquo;s still here after you refresh.
        </EmptyState>
      )}
      <p className="mt-4 flex items-start gap-2 text-xs text-muted-foreground">
        <Lock className="mt-0.5 size-3.5 shrink-0" aria-hidden />
        No account needed. Projects stay on this device. Only the text you submit for analysis is sent to the AI provider.
      </p>
    </section>
  );
}

export function Workspace() {
  const params = useSearchParams();
  const [idea, setIdea] = useState(() => (params.get("idea") ?? "").slice(0, 4000));
  const [category, setCategory] = useState<string>("all");
  const { can, loading } = useEntitlements();
  const [tpl, setTpl] = useState<{ id: string; title: string } | null>(null);
  const tplParam = params.get("template");
  useEffect(() => {
    if (!tplParam || loading || !/^[A-Za-z0-9_-]{1,80}$/.test(tplParam)) return;
    let live = true;
    void findTemplate(tplParam).then((t) => {
      if (!live || !t) return;
      if (t.premium && !can("templates_premium")) return void toast.info("That template is part of Pro, so it wasn't applied.");
      setTpl({ id: t.id, title: t.title });
    });
    return () => {
      live = false;
    };
  }, [tplParam, loading, can]);
  const examples = category === "all" ? DEFAULT_EXAMPLES : EXAMPLES.filter((e) => e.category === category);

  return (
    <div className="mx-auto grid w-full max-w-[78rem] gap-x-12 gap-y-10 px-4 py-6 sm:px-6 lg:px-10 lg:py-10 xl:grid-cols-[minmax(0,44rem)_minmax(0,1fr)]">
      <div className="min-w-0">
        <header className="pb-5">
          <h1 className="text-2xl leading-tight sm:text-3xl">What are you trying to get done?</h1>
          <p className="mt-2 max-w-[var(--measure)] text-muted-foreground">
            Think clearly. Instruct intelligently. Describe your idea and Formiq will ask only what&rsquo;s needed to turn it into a precise AI prompt.
          </p>
        </header>
        {tpl && (
          <p className="mb-3 inline-flex items-center gap-2 rounded-full bg-primary-soft px-3 py-1 text-sm font-semibold" role="status">
            Starting from the “{tpl.title}” template
            <button type="button" aria-label="Don't use the template" onClick={() => setTpl(null)} className="grid size-5 place-items-center rounded-full hover:bg-[var(--state-hover)]"><X className="size-3" /></button>
          </p>
        )}
        <IdeaComposer value={idea} onChange={setIdea} templateId={tpl?.id} autoStart={params.get("go") === "1" && !loading} />

        <section aria-labelledby="examples-h" className="mt-9">
          <h2 id="examples-h" className="flex items-center gap-2 text-base font-bold">
            <Lightbulb className="size-4 text-muted-foreground" aria-hidden /> Need a starting point?
          </h2>
          <ul className="ledger mt-1">
            {examples.map((ex) => (
              <li key={ex.id}>
                <button
                  type="button"
                  onClick={() => {
                    setIdea(ex.text);
                    window.scrollTo({ top: 0, behavior: "smooth" });
                    queueMicrotask(() => document.querySelector<HTMLTextAreaElement>("form textarea")?.focus());
                  }}
                  className="group flex w-full items-start gap-3 py-3 text-left"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block font-bold group-hover:underline">{ex.title}</span>
                    <span className="mt-0.5 line-clamp-2 block text-sm text-muted-foreground">{ex.text}</span>
                  </span>
                  <span className="mt-0.5 shrink-0 text-sm font-semibold text-primary-text opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100 max-sm:opacity-100">
                    Use <ArrowRight className="inline size-3.5" aria-hidden />
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <div role="group" aria-label="Browse examples by category" className="mt-3 flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-sm text-muted-foreground">Browse by category</span>
            {["all", ...CATEGORY_ORDER].map((c) => (
              <button
                key={c}
                type="button"
                aria-pressed={category === c}
                onClick={() => setCategory(c)}
                className={cn(
                  "h-8 rounded-full border border-border-strong px-3.5 text-sm font-semibold transition-colors hover:bg-secondary",
                  category === c && "border-primary bg-primary-soft text-foreground hover:bg-primary-soft",
                )}
              >
                {c === "all" ? "All" : CATEGORY_LABEL[c]}
              </button>
            ))}
          </div>
        </section>

        <div className="mt-8 xl:hidden">
          <Onboarding />
        </div>
      </div>
      <aside aria-label="Your projects" className="min-w-0 xl:border-l xl:pl-10">
        <div className="mb-8 max-xl:hidden">
          <Onboarding />
        </div>
        <RecentProjects />
      </aside>
    </div>
  );
}
