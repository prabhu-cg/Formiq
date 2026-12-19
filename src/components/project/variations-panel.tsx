"use client";

import { Columns2, Copy, Plus } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { ProBadge, ProGate } from "@/components/common/pro";
import { Button } from "@/components/ui/button";
import { useEntitlements } from "@/entitlements/client";
import { cn } from "@/lib/utils";
import { VARIATION_ORDER, VARIATIONS, compareVariations } from "@/prompt-generator";
import type { Blueprint, DetailLevel, TargetFormat, VariationKind } from "@/schemas";
import { copyText } from "@/utils/clipboard";

type Pick = VariationKind | "standard";

function Picker({ value, onChange, label, options }: { value: Pick; onChange: (v: Pick) => void; label: string; options: { value: Pick; label: string }[] }) {
  return (
    <label className="grid gap-1 text-sm font-semibold">
      {label}
      <select value={value} onChange={(e) => onChange(e.target.value as Pick)} className="h-9 rounded-lg border border-input bg-background px-2.5 text-sm font-normal">
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </label>
  );
}

/**
 * Side-by-side comparison of structurally different prompts built from the SAME approved blueprint.
 * Each variation says what it changes and lists any instruction it adds that the blueprint does not contain.
 */
export function VariationsPanel({ bp, profile, style, onSave }: { bp: Blueprint; profile: TargetFormat; style: DetailLevel; onSave: (kind: VariationKind) => void }) {
  const { can } = useEntitlements();
  const [a, setA] = useState<Pick>("standard");
  const [b, setB] = useState<Pick>("concise");
  const cmp = useMemo(() => (can("variations") ? compareVariations(bp, profile, a === "standard" ? null : a, b === "standard" ? null : b, style) : null), [bp, profile, a, b, style, can]);
  const options: { value: Pick; label: string }[] = [{ value: "standard", label: "Standard" }, ...VARIATION_ORDER.map((k) => ({ value: k, label: VARIATIONS[k].label }))];

  return (
    <section aria-labelledby="var-h" className="mt-10">
      <h3 id="var-h" className="flex items-center gap-2 text-base font-bold"><Columns2 className="size-4 text-primary-text" aria-hidden /> Compare variations {!can("variations") && <ProBadge feature="variations" />}</h3>
      <p className="mt-1 max-w-[var(--measure)] text-sm text-muted-foreground">Each variation restructures the same approved blueprint for a different purpose, by changing sections, ordering and labelling. None just rewords it.</p>
      {!cmp ? (
        <div className="mt-3"><ProGate feature="variations" compact>{null}</ProGate></div>
      ) : (
        <>
          <ul className="mt-3 grid gap-2 sm:grid-cols-2">
            {VARIATION_ORDER.map((k) => (
              <li key={k} className="rounded-xl border p-3 text-sm">
                <p className="font-semibold text-foreground">{VARIATIONS[k].label}</p>
                <p className="text-muted-foreground">{VARIATIONS[k].useCase}</p>
              </li>
            ))}
          </ul>
          <div className="mt-4 flex flex-wrap items-end gap-3">
            <Picker value={a} onChange={setA} label="Left" options={options} />
            <Picker value={b} onChange={setB} label="Right" options={options} />
          </div>
          {a === b && <p className="mt-2 text-sm text-muted-foreground">Pick two different variations to see what changes.</p>}
          <p role="status" className="tabular mt-3 text-sm">
            <span className="font-semibold">{cmp.diff.words.a}</span> vs <span className="font-semibold">{cmp.diff.words.b}</span> words
            {cmp.diff.sectionsAdded.length > 0 && <> · right adds: {cmp.diff.sectionsAdded.join(", ")}</>}
            {cmp.diff.sectionsRemoved.length > 0 && <> · right drops: {cmp.diff.sectionsRemoved.join(", ")}</>}
          </p>
          <div className="mt-3 grid gap-4 lg:grid-cols-2">
            {([[cmp.a, a], [cmp.b, b]] as const).map(([side, pick], i) => (
              <div key={i} className="min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-sm font-bold">{side.label}</h4>
                  <div className="flex gap-1">
                    <Button variant="ghost" size="icon-sm" aria-label={`Copy ${side.label}`} onClick={async () => ((await copyText(side.text)) ? toast.success("Copied") : toast.error("Couldn't copy"))}><Copy /></Button>
                    {pick !== "standard" && <Button variant="outline" size="sm" onClick={() => onSave(pick)}><Plus data-icon="inline-start" /> Save as version</Button>}
                  </div>
                </div>
                <p className="text-sm text-muted-foreground">{side.summary}</p>
                {side.addedInstructions.length > 0 && (
                  <div className="mt-1.5 text-sm">
                    <p className="font-semibold text-foreground">Instructions this adds that your blueprint doesn&rsquo;t contain</p>
                    <ul className="list-disc pl-5 text-muted-foreground">{side.addedInstructions.map((x) => <li key={x}>{x}</li>)}</ul>
                  </div>
                )}
                <pre tabIndex={0} aria-label={`${side.label} prompt text`} className={cn("prompt-text mt-2 max-h-96 overflow-auto rounded-2xl border bg-panel p-3.5 break-words whitespace-pre-wrap")}>{side.text}</pre>
              </div>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
