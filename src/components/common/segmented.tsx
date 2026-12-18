"use client";

import { cn } from "@/lib/utils";

/** Small single-choice control built from pressed-state buttons. */
export function Segmented<T extends string>({ value, onChange, options, label, className }: { value: T; onChange: (v: T) => void; options: { value: T; label: string }[]; label: string; className?: string }) {
  return (
    <div role="group" aria-label={label} className={cn("inline-flex rounded-full border border-border-strong bg-secondary p-0.5", className)}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            "h-8 rounded-full px-3.5 text-sm font-semibold text-muted-foreground transition-colors hover:text-foreground",
            value === o.value && "bg-primary-soft text-foreground ring-1 ring-primary/70",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
