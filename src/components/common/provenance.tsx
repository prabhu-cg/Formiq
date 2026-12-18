import { Check, CircleDashed, CircleHelp, Minus } from "lucide-react";
import type { Provenance, Source } from "@/schemas";
import { cn } from "@/lib/utils";

export type Mark = "confirmed" | "inferred" | "assumption" | "unknown";

/** Normalise the two vocabularies (intent provenance, blueprint source) to one visual language. */
export function toMark(v: Provenance | Source): Mark {
  return v === "explicit" || v === "confirmed" ? "confirmed" : v === "inferred" ? "inferred" : v === "assumption" ? "assumption" : "unknown";
}

export const MARKS: Record<Mark, { label: string; hint: string; icon: typeof Check; cls: string }> = {
  confirmed: { label: "You said", hint: "Stated or confirmed by you", icon: Check, cls: "bg-src-confirmed-bg text-src-confirmed" },
  inferred: { label: "Inferred", hint: "Read between the lines — please check", icon: CircleDashed, cls: "bg-src-inferred-bg text-src-inferred" },
  assumption: { label: "Assumed", hint: "A default we chose — please check", icon: CircleHelp, cls: "bg-src-assumed-bg text-src-assumed" },
  unknown: { label: "Unknown", hint: "Not known yet", icon: Minus, cls: "bg-muted text-muted-foreground" },
};

export function ProvenanceBadge({ value, className, iconOnly }: { value: Provenance | Source; className?: string; iconOnly?: boolean }) {
  const m = MARKS[toMark(value)];
  const Icon = m.icon;
  return (
    <span
      title={m.hint}
      className={cn("inline-flex h-5 shrink-0 items-center gap-1 rounded-[4px] px-1.5 text-xs font-bold leading-none", m.cls, className)}
    >
      <Icon className="size-3" strokeWidth={2.6} aria-hidden />
      <span className={cn(iconOnly && "sr-only")}>{m.label}</span>
    </span>
  );
}

export function ProvenanceLegend({ className }: { className?: string }) {
  return (
    <ul className={cn("flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted-foreground", className)} aria-label="What the markers mean">
      {(["confirmed", "inferred", "assumption"] as const).map((k) => (
        <li key={k} className="flex items-center gap-1.5">
          <ProvenanceBadge value={k} />
          <span>{MARKS[k].hint.replace(" — please check", "")}</span>
        </li>
      ))}
    </ul>
  );
}

/** Plain-word tally of how much of the picture is stated, inferred or assumed. */
export function Tally({ confirmed, inferred, assumed, className }: { confirmed: number; inferred: number; assumed: number; className?: string }) {
  return (
    <p className={cn("tabular text-sm font-semibold", className)}>
      {confirmed} you said · {inferred} inferred · {assumed} assumed
    </p>
  );
}

export function Confidence({ value }: { value: number }) {
  const pct = Math.round(value * 100);
  const level = pct >= 75 ? "High" : pct >= 50 ? "Medium" : "Low";
  return (
    <span className="tabular inline-flex items-center gap-1.5 text-xs text-muted-foreground" title={`${pct}% confidence`}>
      <span aria-hidden className="relative h-1 w-8 overflow-hidden rounded-full bg-border">
        <span className="absolute inset-y-0 left-0 rounded-full bg-muted-foreground" style={{ width: `${pct}%` }} />
      </span>
      {level} confidence
    </span>
  );
}
