import { ArrowRight, Check, Pencil, Plus } from "lucide-react";
import { ProvenanceBadge } from "@/components/common/provenance";
import { cn } from "@/lib/utils";

/** Authored examples of the real UI. They are illustrations, never real user data, and are captioned as such. */

export function Example({ caption, className, children }: { caption: string; className?: string; children: React.ReactNode }) {
  return (
    <figure className={cn("min-w-0", className)}>
      <div className="rounded-2xl border bg-surface p-5 sm:p-6">{children}</div>
      <figcaption className="mt-2 px-1 text-sm text-muted-foreground">{caption}</figcaption>
    </figure>
  );
}

const IDEA = "Write a LinkedIn post for founders about our new app. Friendly, under 150 words.";

export function HeroSheet() {
  const rows: { mark: "confirmed" | "inferred" | "assumption"; label: string; text: string }[] = [
    { mark: "confirmed", label: "Audience", text: "founders" },
    { mark: "confirmed", label: "Limit", text: "under 150 words" },
    { mark: "confirmed", label: "Tone", text: "friendly" },
    { mark: "inferred", label: "Role", text: "an experienced writer and editor" },
    { mark: "assumption", label: "Goal", text: "a practical post that is ready to publish" },
  ];
  return (
    <figure className="min-w-0">
      <div className="rounded-2xl border bg-card p-6 shadow-sheet sm:p-8 lg:rotate-[1.6deg]">
        <p className="text-sm font-semibold text-muted-foreground">Your idea</p>
        <p className="font-display mt-1.5 border-b pb-5 text-2xl leading-snug text-foreground">{IDEA}</p>
        <p className="mt-5 text-sm font-semibold text-muted-foreground">Formiq&rsquo;s blueprint</p>
        <ul className="ledger mt-1">
          {rows.map((r, i) => (
            <li key={r.label} className="sheet-row flex items-start gap-3 py-3 text-md" style={{ ["--i" as string]: i }}>
              <ProvenanceBadge value={r.mark} className="mt-0.5 shrink-0" />
              <span className="min-w-0">
                <span className="font-semibold text-foreground">{r.label}: </span>
                {r.text}
              </span>
            </li>
          ))}
          <li className="sheet-row flex items-start gap-3 py-3 text-md" style={{ ["--i" as string]: rows.length }}>
            <span className="mt-0.5 inline-flex h-5 shrink-0 items-center rounded-full border border-dashed border-input px-2 text-xs font-semibold text-muted-foreground">Open</span>
            <span className="min-w-0">
              <span className="font-semibold text-foreground">Question for you: </span>
              what should readers do after reading it?
            </span>
          </li>
        </ul>
      </div>
      <figcaption className="mt-3 px-1 text-sm text-muted-foreground lg:text-right">Example sheet. Every line is marked with where it came from.</figcaption>
    </figure>
  );
}

export function ComposerExample() {
  return (
    <Example caption="Example: the idea box. Say it however it comes out.">
      <p className="text-sm font-semibold text-muted-foreground">Your idea</p>
      <p className="mt-2 rounded-lg border border-input bg-background px-3 py-3 text-md leading-relaxed text-foreground">
        I need an email to our customers about the new pricing plan. It should feel honest, not defensive.
      </p>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <span className="inline-flex h-9 items-center rounded-lg border border-input bg-background px-3 text-sm text-foreground">Questions: Balanced</span>
        <span className="inline-flex h-10 items-center rounded-full border border-input bg-background px-4 text-base font-semibold text-foreground max-sm:hidden">Just give me the prompt</span>
        <span className="inline-flex h-10 items-center gap-2 rounded-full bg-primary px-4 text-base font-semibold text-primary-foreground">
          Understand my idea <ArrowRight className="size-4" aria-hidden />
        </span>
      </div>
    </Example>
  );
}

export function QuestionExample() {
  const options = ["General public", "Customers or clients", "Colleagues or my team", "Executives", "Students or learners", "Just me"];
  return (
    <Example caption="Example: one question at a time. You can skip it, say you don't know, or go back." className="lg:max-w-2xl">
      <p className="text-sm font-semibold text-muted-foreground">Question 2 of 5</p>
      <p className="font-display mt-1.5 text-2xl leading-snug text-foreground">Who is this for?</p>
      <p className="mt-1.5 text-base text-muted-foreground">Why I&rsquo;m asking: language, depth and examples change a lot depending on who it is for.</p>
      <ul className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
        {options.map((o) => {
          const on = o === "Customers or clients";
          return (
            <li key={o} className={cn("flex min-h-11 items-center gap-3 rounded-lg border px-3.5 text-base font-semibold text-foreground", on ? "border-primary bg-primary-soft" : "border-border-strong bg-background")}>
              <span className={cn("grid size-4 shrink-0 place-items-center rounded-full border", on ? "border-primary-text bg-primary-text text-background" : "border-input")}>{on && <Check className="size-3" strokeWidth={3} aria-hidden />}</span>
              {o}
            </li>
          );
        })}
      </ul>
      <div className="mt-5 flex flex-wrap items-center gap-2">
        <span className="inline-flex h-10 items-center rounded-full bg-primary px-4 text-base font-semibold text-primary-foreground">Next</span>
        <span className="inline-flex h-10 items-center rounded-full border border-border-strong px-4 text-base font-semibold text-foreground">I don&rsquo;t know</span>
        <span className="inline-flex h-10 items-center rounded-full px-4 text-base font-semibold text-foreground">Skip</span>
      </div>
    </Example>
  );
}

export function BlueprintExample() {
  const rows = [
    { mark: "confirmed" as const, text: "Explain the price change plainly" },
    { mark: "confirmed" as const, text: "Keep it under 150 words" },
    { mark: "inferred" as const, text: "Open with what changes for the customer" },
    { mark: "assumption" as const, text: "Plain English, no legal wording" },
  ];
  return (
    <Example caption="Example: the blueprint. Click a mark to change it; edit, add, remove or reorder anything." className="lg:max-w-xl">
      <p className="font-display text-xl text-foreground">Requirements</p>
      <ul className="ledger mt-2">
        {rows.map((r) => (
          <li key={r.text} className="flex items-start gap-3 py-3 text-md">
            <ProvenanceBadge value={r.mark} className="mt-0.5 shrink-0" />
            <span className="min-w-0 flex-1">{r.text}</span>
            <Pencil className="mt-1 size-4 shrink-0 text-muted-foreground" aria-hidden />
          </li>
        ))}
      </ul>
      <p className="mt-2 flex items-center gap-2 rounded-lg border border-input px-3 py-2.5 text-base text-muted-foreground">
        <Plus className="size-4" aria-hidden /> Add a requirement
      </p>
    </Example>
  );
}

export function PromptExample() {
  return (
    <Example caption="Example: the finished prompt, with a fixed-rule check of the instructions." className="lg:max-w-2xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-full border border-border-strong bg-secondary p-0.5 text-sm font-semibold">
          {["General", "ChatGPT", "Claude", "Gemini"].map((t) => (
            <span key={t} className={cn("rounded-full px-3.5 py-1.5", t === "Claude" ? "bg-primary-soft text-foreground ring-1 ring-primary/70" : "text-muted-foreground")}>{t}</span>
          ))}
        </div>
        <span className="inline-flex h-9 items-center rounded-full bg-primary px-4 text-sm font-semibold text-primary-foreground">Copy prompt</span>
      </div>
      <pre className="prompt-text mt-4 max-w-full overflow-x-auto rounded-xl border bg-card p-4 text-ink">{`<role>
You are an experienced professional writer and editor.
</role>
<objective>
Write an email to customers about the new pricing plan.
Tone: honest, not defensive.
</objective>
<constraints>
- Under 150 words.
</constraints>`}</pre>
      <p className="mt-4 text-base text-foreground">
        <span className="font-semibold">Your instructions are solid.</span> A few small additions would sharpen them.
      </p>
      <p className="mt-1 text-sm text-muted-foreground">This checks how complete your instructions are. It does not predict how any AI will answer.</p>
    </Example>
  );
}
