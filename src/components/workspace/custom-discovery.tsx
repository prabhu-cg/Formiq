"use client";

import { SlidersHorizontal } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { topicLabel } from "@/discovery/labels";
import { TOPICS, type CustomDiscovery, type Impact } from "@/schemas";
import { cn } from "@/lib/utils";

const IMPACTS: { value: Impact; label: string; hint: string }[] = [
  { value: "critical", label: "Critical only", hint: "Only what the result can't work without" },
  { value: "high", label: "High and above", hint: "What noticeably changes the result" },
  { value: "medium", label: "Medium and above", hint: "Anything that improves the result" },
  { value: "low", label: "Everything", hint: "Include small refinements too" },
];

/** Configure the "custom" discovery depth: how many questions, how important, and which topics to cover. */
export function CustomDiscoveryDialog({ value, onSave, label = "Set up custom discovery" }: { value: CustomDiscovery; onSave: (v: CustomDiscovery) => void; label?: string }) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<CustomDiscovery>(value);
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (o) setDraft(value);
        setOpen(o);
      }}
    >
      <DialogTrigger render={<Button type="button" variant="outline" size="sm" />}>
        <SlidersHorizontal data-icon="inline-start" /> {label}
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <form
          className="grid gap-5"
          onSubmit={(e) => {
            e.preventDefault();
            onSave({ ...draft, maxQuestions: Math.min(20, Math.max(1, Math.round(draft.maxQuestions || 1))) });
            setOpen(false);
          }}
        >
          <DialogHeader>
            <DialogTitle>Custom discovery</DialogTitle>
            <DialogDescription>Decide what Formiq asks about. It still skips anything you already told it and stops when nothing left is worth asking.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-1.5">
            <Label htmlFor="cd-max">Most questions to ask</Label>
            <Input id="cd-max" type="number" min={1} max={20} value={draft.maxQuestions} onChange={(e) => setDraft({ ...draft, maxQuestions: Number(e.target.value) })} className="w-28" />
          </div>
          <fieldset className="grid gap-2">
            <legend className="text-sm font-semibold">How important must a question be?</legend>
            {IMPACTS.map((i) => (
              <label key={i.value} className={cn("flex cursor-pointer items-start gap-3 rounded-lg border px-3 py-2.5 has-focus-visible:outline-2", draft.minImpact === i.value && "border-primary bg-primary-soft")}>
                <input type="radio" name="cd-impact" checked={draft.minImpact === i.value} onChange={() => setDraft({ ...draft, minImpact: i.value })} className="mt-0.5 size-4 accent-[var(--primary-text)]" />
                <span>
                  <span className="block font-semibold text-foreground">{i.label}</span>
                  <span className="text-sm text-muted-foreground">{i.hint}</span>
                </span>
              </label>
            ))}
          </fieldset>
          <fieldset className="grid gap-2">
            <legend className="text-sm font-semibold">Topics to cover</legend>
            <p className="text-sm text-muted-foreground">Leave all unticked to allow any topic.</p>
            <div className="grid max-h-44 grid-cols-2 gap-x-4 gap-y-1.5 overflow-y-auto pr-1">
              {TOPICS.map((t) => (
                <label key={t} className="flex cursor-pointer items-center gap-2 text-sm">
                  <input type="checkbox" checked={draft.topics.includes(t)} onChange={() => setDraft({ ...draft, topics: draft.topics.includes(t) ? draft.topics.filter((x) => x !== t) : [...draft.topics, t] })} className="size-4 accent-[var(--primary-text)]" />
                  {topicLabel(t)}
                </label>
              ))}
            </div>
          </fieldset>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit">Save</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
