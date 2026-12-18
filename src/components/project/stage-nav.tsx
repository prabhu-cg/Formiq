"use client";

import { Check } from "lucide-react";
import type { Project, Stage } from "@/schemas";
import { cn } from "@/lib/utils";

export const STEPS: { id: Exclude<Stage, "idea">; label: string; short: string }[] = [
  { id: "understand", label: "Understand", short: "Understand" },
  { id: "discovery", label: "Questions", short: "Questions" },
  { id: "blueprint", label: "Blueprint", short: "Blueprint" },
  { id: "prompt", label: "Prompt", short: "Prompt" },
];

export function stageAvailable(p: Project, s: Stage): boolean {
  switch (s) {
    case "idea":
    case "understand":
      return true;
    case "discovery":
      return Boolean(p.intent);
    case "blueprint":
      return Boolean(p.blueprint);
    case "prompt":
      return Boolean(p.blueprint && p.prompts.length > 0);
  }
}

function stageDone(p: Project, s: Stage): boolean {
  switch (s) {
    case "understand":
      return Boolean(p.intent);
    case "discovery":
      return Boolean(p.blueprint) || Boolean(p.discovery?.finished);
    case "blueprint":
      return p.prompts.length > 0;
    case "prompt":
      return p.prompts.length > 0 && Boolean(p.blueprint?.approved);
    default:
      return false;
  }
}

export function StageNav({ project, onGo }: { project: Project; onGo: (s: Stage) => void }) {
  return (
    <nav aria-label="Project steps" className="border-b bg-background">
      <ol className="mx-auto flex max-w-[78rem] px-2 sm:px-6 lg:px-10">
        {STEPS.map((s, i) => {
          const current = project.stage === s.id || (project.stage === "idea" && s.id === "understand");
          const ok = stageAvailable(project, s.id);
          const done = stageDone(project, s.id) && !current;
          return (
            <li key={s.id} className="flex-1 sm:flex-none">
              <button
                type="button"
                disabled={!ok}
                aria-current={current ? "step" : undefined}
                onClick={() => onGo(s.id)}
                className={cn(
                  "relative flex h-11 w-full items-center justify-center gap-1.5 border-b-2 border-transparent px-1 text-sm font-semibold text-muted-foreground transition-colors sm:gap-2 sm:px-5",
                  ok && "hover:text-foreground",
                  current && "border-primary text-foreground",
                  !ok && "cursor-not-allowed opacity-45",
                )}
              >
                {done && <Check className="size-3.5 text-src-confirmed sm:hidden" strokeWidth={3} aria-hidden />}
                <span
                  aria-hidden
                  className={cn(
                    "grid size-5 shrink-0 place-items-center rounded-full border text-xs font-bold max-sm:hidden",
                    current && "border-primary bg-primary text-primary-foreground",
                    done && "border-src-confirmed bg-src-confirmed-bg text-src-confirmed",
                  )}
                >
                  {done ? <Check className="size-3" strokeWidth={3} /> : i + 1}
                </span>
                <span>{s.short}</span>
                {done && <span className="sr-only"> (completed)</span>}
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
