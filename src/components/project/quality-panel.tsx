"use client";

import { AlertTriangle, Check, Info, OctagonAlert, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DIMENSION_META, QUALITY_DISCLAIMER, RULES_VERSION } from "@/quality/score";
import { SECTION_LABELS, type QualityReport, type QualityWarning, type SectionKey } from "@/schemas";
import { cn } from "@/lib/utils";

const BAND: Record<QualityReport["band"], { label: string; cls: string }> = {
  strong: { label: "Strong", cls: "bg-ok-bg text-ok" },
  good: { label: "Good", cls: "bg-ok-bg text-ok" },
  "needs-work": { label: "Needs work", cls: "bg-warn-bg text-warn" },
  weak: { label: "Weak", cls: "bg-destructive/10 text-destructive" },
};

const SEV: Record<QualityWarning["severity"], { icon: typeof Info; label: string; cls: string }> = {
  critical: { icon: OctagonAlert, label: "Fix this", cls: "text-destructive" },
  warning: { icon: AlertTriangle, label: "Worth fixing", cls: "text-warn" },
  info: { icon: Info, label: "Note", cls: "text-info" },
};

const VERDICT: Record<QualityReport["band"], string> = {
  strong: "Your instructions are clear and complete. The AI has what it needs.",
  good: "Your instructions are solid. A few small additions would sharpen them.",
  "needs-work": "Your instructions work, but some details are missing, so the AI will have to guess.",
  weak: "Your instructions leave a lot open. Adding a few details will help a lot.",
};

export function QualityPanel({ report, onGoBlueprint }: { report: QualityReport; onGoBlueprint: (section?: SectionKey) => void }) {
  const band = BAND[report.band];
  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Layer 1 · Rule-based</p>
        <h3 className="text-base font-bold">Instruction quality assessment</h3>
        <div className="mt-3 flex items-end gap-3">
          <p className="tabular text-3xl leading-none font-extrabold" aria-label={`Score ${report.overall} out of 100`}>
            {report.overall}
            <span className="text-base font-semibold text-muted-foreground"> / 100</span>
          </p>
          <span className={cn("mb-0.5 rounded-full px-2 py-0.5 text-xs font-bold", band.cls)}>{band.label}</span>
        </div>
        <p className="mt-3 font-semibold">{VERDICT[report.band]}</p>
        <p className="mt-2 text-sm text-muted-foreground">{QUALITY_DISCLAIMER}</p>
      </div>

      {report.recommendations && report.recommendations.length > 0 ? (
        <section aria-labelledby="q-rec">
          <h4 id="q-rec" className="text-sm font-bold">What to improve first</h4>
          <ol className="mt-2 space-y-2.5">
            {report.recommendations.slice(0, 6).map((m, i) => (
              <li key={i} className="flex items-start gap-2.5 text-sm">
                <span className={cn("mt-0.5 inline-flex h-5 shrink-0 items-center rounded-full px-2 text-xs font-bold", m.priority === "high" ? "bg-destructive/10 text-destructive" : m.priority === "medium" ? "bg-warn-bg text-warn" : "bg-muted text-muted-foreground")}>{m.priority === "high" ? "High" : m.priority === "medium" ? "Medium" : "Low"}</span>
                <span className="min-w-0 flex-1">
                  {m.text}
                  {m.section && (
                    <button type="button" onClick={() => onGoBlueprint(m.section as SectionKey)} className="ml-2 font-semibold text-primary-text underline underline-offset-4">
                      Open {SECTION_LABELS[m.section as SectionKey]}
                    </button>
                  )}
                </span>
              </li>
            ))}
          </ol>
          <Button variant="outline" size="sm" className="mt-3" onClick={() => onGoBlueprint()}>Improve it in the blueprint</Button>
        </section>
      ) : report.suggestions.length > 0 && (
        <section aria-labelledby="q-sug">
          <h4 id="q-sug" className="text-sm font-bold">How to improve it</h4>
          <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm marker:text-muted-foreground">
            {report.suggestions.slice(0, 4).map((m) => <li key={m}>{m}</li>)}
          </ul>
          <Button variant="outline" size="sm" className="mt-3" onClick={() => onGoBlueprint()}>Improve it in the blueprint</Button>
        </section>
      )}

      {report.warnings.length > 0 && (
        <section aria-labelledby="q-warn">
          <h4 id="q-warn" className="text-sm font-bold">Warnings</h4>
          <ul className="mt-2 space-y-3">
            {report.warnings.map((w) => {
              const s = SEV[w.severity];
              const Icon = s.icon;
              return (
                <li key={w.id} className="flex items-start gap-2.5">
                  <Icon className={cn("mt-0.5 size-4 shrink-0", s.cls)} aria-hidden />
                  <div className="min-w-0 text-sm">
                    <p className="font-semibold"><span className="sr-only">{s.label}: </span>{w.message}</p>
                    <p className="mt-0.5 text-muted-foreground">{w.explanation}</p>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {report.missingInformation.length > 0 && (
        <section aria-labelledby="q-miss">
          <h4 id="q-miss" className="text-sm font-bold">Missing information</h4>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm marker:text-muted-foreground">
            {report.missingInformation.map((m) => <li key={m}>{m}</li>)}
          </ul>
        </section>
      )}

      <details className="group rounded-2xl border bg-card">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-3.5 py-2.5 text-sm font-bold [&::-webkit-details-marker]:hidden">
          See how each area scored
          <span className="text-xs font-semibold text-muted-foreground group-open:hidden">{report.dimensions.length} areas</span>
        </summary>
        <ul className="ledger border-t px-3.5">
          {report.dimensions.map((d) => (
            <li key={d.key}>
              <details className="group/d py-2.5">
                <summary className="flex cursor-pointer list-none items-center gap-3 [&::-webkit-details-marker]:hidden">
                  <span className="min-w-0 flex-1 text-sm font-semibold">{d.label}{d.severity && d.severity !== "info" && <span className={cn("ml-2 text-xs font-semibold", d.severity === "critical" ? "text-destructive" : "text-warn")}>{d.severity === "critical" ? "Fix this" : "Worth fixing"}</span>}</span>
                  <span className="relative h-1.5 w-14 overflow-hidden rounded-full bg-border" aria-hidden>
                    <span className="absolute inset-y-0 left-0 rounded-full bg-primary" style={{ width: `${d.score}%` }} />
                  </span>
                  <span className="tabular w-9 text-right text-sm font-bold">{d.score}</span>
                  <span className="sr-only">out of 100. Show how this was scored</span>
                </summary>
                <p className="mt-2 text-sm text-muted-foreground">{d.explanation}</p>
                <ul className="mt-2 space-y-1.5">
                  {d.checks.map((c, i) => (
                    <li key={i} className="flex items-start gap-2 text-sm">
                      {c.passed ? <Check className="mt-0.5 size-3.5 shrink-0 text-ok" strokeWidth={3} aria-label="Passed" /> : <X className="mt-0.5 size-3.5 shrink-0 text-destructive" strokeWidth={3} aria-label={c.points > 0 ? "Partly met" : "Not met"} />}
                      <span className="min-w-0 flex-1">{c.label}</span>
                      <span className="tabular shrink-0 text-xs text-muted-foreground">{c.points}/{c.maxPoints}</span>
                    </li>
                  ))}
                </ul>
              </details>
            </li>
          ))}
        </ul>
        <div className="border-t px-3.5 py-3 text-sm">
          <p className="text-muted-foreground">
            Rules v{RULES_VERSION}. Each area is a fixed list of yes/no and partial-credit checks. The overall score is their weighted average, and the same blueprint always scores the same.
          </p>
          <ul className="tabular mt-2 space-y-0.5 text-muted-foreground">
            {Object.values(DIMENSION_META).map((d) => (
              <li key={d.label} className="flex justify-between gap-4"><span>{d.label}</span><span>{d.weight}%</span></li>
            ))}
          </ul>
        </div>
      </details>
    </div>
  );
}
