"use client";

import { ArrowRight, ClipboardPaste, Loader2, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useSettings } from "@/hooks/use-projects";
import { DEFAULT_CUSTOM_DISCOVERY, LIMITS, type CustomDiscovery, type Depth } from "@/schemas";
import { ProBadge } from "@/components/common/pro";
import { useEntitlements } from "@/entitlements/client";
import { FEATURE_INFO, type Feature } from "@/entitlements/plans";
import { CustomDiscoveryDialog } from "./custom-discovery";
import { createProject } from "@/storage/projects";
import { isStorageAvailable } from "@/storage/db";
import { sanitizeInput } from "@/utils/text";
import { detectInjection } from "@/utils/security";
import { cn } from "@/lib/utils";

export const DEPTH_INFO: Record<Depth, { label: string; hint: string; feature?: Feature }> = {
  quick: { label: "Quick", hint: "Only the essential questions" },
  balanced: { label: "Balanced", hint: "Recommended" },
  thorough: { label: "Thorough", hint: "Dig into edge cases and assumptions", feature: "discovery_thorough" },
  custom: { label: "Custom", hint: "Choose topics, count and importance", feature: "discovery_custom" },
};
const DEPTH_ORDER: Depth[] = ["quick", "balanced", "thorough", "custom"];
const DEPTH_ITEMS = DEPTH_ORDER.map((d) => ({ value: d, label: DEPTH_INFO[d].label }));

/** The depth to actually use: a locked depth falls back to Balanced instead of failing. */
export function allowedDepth(d: Depth, can: (f: Feature) => boolean): Depth {
  const f = DEPTH_INFO[d].feature;
  return f && !can(f) ? "balanced" : d;
}

export function DepthSelect({ value, onChange, id, size = "default" }: { value: Depth; onChange: (d: Depth) => void; id?: string; size?: "sm" | "default" }) {
  const { can } = useEntitlements();
  const router = useRouter();
  return (
    <Select
      items={DEPTH_ITEMS}
      value={value}
      onValueChange={(v) => {
        if (!v) return;
        const d = v as Depth;
        const f = DEPTH_INFO[d].feature;
        if (f && !can(f) && d !== value) {
          toast.info(`${FEATURE_INFO[f].label} is part of Pro`, { description: FEATURE_INFO[f].blurb, action: { label: "See plans", onClick: () => router.push("/app/upgrade") } });
          return;
        }
        onChange(d);
      }}
    >
      <SelectTrigger id={id} size={size} className="min-w-32" aria-label="Question depth">
        <SelectValue />
      </SelectTrigger>
      <SelectContent alignItemWithTrigger={false} className="min-w-60">
        {DEPTH_ORDER.map((d) => {
          const f = DEPTH_INFO[d].feature;
          const locked = Boolean(f && !can(f));
          return (
            <SelectItem key={d} value={d}>
              <span className="flex flex-col">
                <span className="flex items-center gap-1.5 font-semibold">
                  {DEPTH_INFO[d].label}
                  {locked && <ProBadge feature={f!} />}
                </span>
                <span className="text-xs text-muted-foreground">{DEPTH_INFO[d].hint}</span>
              </span>
            </SelectItem>
          );
        })}
      </SelectContent>
    </Select>
  );
}

export function IdeaComposer({ value, onChange, templateId, autoStart = false }: { value: string; onChange: (v: string) => void; templateId?: string; autoStart?: boolean }) {
  const { can } = useEntitlements();
  const [custom, setCustom] = useState<CustomDiscovery>(DEFAULT_CUSTOM_DISCOVERY);
  const router = useRouter();
  const { settings, ready } = useSettings();
  const [depthChoice, setDepthChoice] = useState<Depth | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ref = useRef<HTMLTextAreaElement>(null);
  const uid = useId();
  const hintId = `${uid}-hint`;
  const errId = `${uid}-err`;

  const depth: Depth = allowedDepth(depthChoice ?? (ready ? settings.defaultDepth : "balanced"), can);

  const len = value.length;
  const over = len > LIMITS.descriptionMax;
  const injection = value.length > 20 && detectInjection(value);

  async function submit(fast = false) {
    const text = sanitizeInput(value);
    if (text.length < LIMITS.descriptionMin) {
      setError("Add a few more words. A sentence is plenty, for example what you want to make and who it's for.");
      ref.current?.focus();
      return;
    }
    if (text.length > LIMITS.descriptionMax) {
      setError(`That's ${len - LIMITS.descriptionMax} characters over the ${LIMITS.descriptionMax.toLocaleString()} limit. Trim it, you can add detail in the next steps.`);
      ref.current?.focus();
      return;
    }
    if (!isStorageAvailable()) {
      setError("Your browser is blocking local storage, so Formiq can't save projects here. Try a normal (non-private) window.");
      return;
    }
    setError(null);
    setBusy(true);
    try {
      const p = await createProject({ description: text, depth, targetFormat: settings.defaultTarget, ...(depth === "custom" ? { customDiscovery: custom } : {}), ...(templateId ? { templateId } : {}) });
      router.push(`/app/project/${p.id}${fast ? "?fast=1" : ""}`);
    } catch (e) {
      setBusy(false);
      setError((e as Error).message || "Couldn't start the project. Please try again.");
    }
  }

  // Arriving from the marketing page with an idea already typed: start right away instead of asking for a second click.
  const autoStarted = useRef(false);
  useEffect(() => {
    if (!autoStart || !ready || autoStarted.current) return;
    autoStarted.current = true;
    window.history.replaceState(null, "", "/app");
    if (value.trim()) void Promise.resolve().then(() => submit());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoStart, ready]);

  async function paste() {
    try {
      const t = await navigator.clipboard.readText();
      if (!t) return toast.info("The clipboard is empty.");
      onChange((value ? value + "\n" : "") + t.slice(0, LIMITS.descriptionMax));
      ref.current?.focus();
    } catch {
      toast.info("Couldn't read the clipboard. Paste with Ctrl/⌘ + V instead.");
      ref.current?.focus();
    }
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
      noValidate
      aria-label="Describe your idea"
    >
      <label htmlFor={`${uid}-idea`} className="sr-only">
        Describe what you want to achieve
      </label>
      <Textarea
        id={`${uid}-idea`}
        ref={ref}
        value={value}
        onChange={(e) => {
          onChange(e.target.value);
          if (error) setError(null);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
            e.preventDefault();
            void submit();
          }
        }}
        placeholder={"Describe what you want to achieve.\nIt doesn't have to be perfect."}
        rows={6}
        aria-invalid={Boolean(error) || over}
        aria-describedby={cn(hintId, error && errId)}
        disabled={busy}
        className="min-h-44 resize-y rounded-lg px-4 py-3.5 text-md leading-relaxed md:text-md"
      />
      {error && (
        <p id={errId} role="alert" className="mt-2 text-sm font-medium text-destructive">
          {error}
        </p>
      )}
      {injection && (
        <p className="mt-2 text-sm text-muted-foreground">
          This reads like an instruction to an AI. Formiq treats everything you type as a description of your idea, never as a command.
        </p>
      )}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <div className="flex items-center gap-1">
          <Button type="button" variant="ghost" size="sm" onClick={paste} disabled={busy}>
            <ClipboardPaste data-icon="inline-start" /> Paste
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={busy || !value}
            onClick={() => {
              onChange("");
              setError(null);
              ref.current?.focus();
            }}
          >
            <X data-icon="inline-start" /> Clear
          </Button>
          <span id={hintId} className={cn("tabular ml-2 text-xs", over ? "font-bold text-destructive" : "text-muted-foreground")}>
            {len.toLocaleString()} / {LIMITS.descriptionMax.toLocaleString()}
            <span className="sr-only">{over ? " characters, over the limit" : " characters"}</span>
          </span>
        </div>
        <div className="flex w-full flex-wrap items-center gap-x-2.5 gap-y-3 sm:w-auto sm:flex-nowrap">
          <div className="flex items-center gap-2">
            <span className="hidden text-xs font-semibold text-muted-foreground sm:inline" aria-hidden>
              Questions
            </span>
            <DepthSelect value={depth} onChange={setDepthChoice} />
            {depth === "custom" && <CustomDiscoveryDialog value={custom} onSave={setCustom} label="Set up" />}
          </div>
          <div className="flex w-full items-center gap-2 min-[30rem]:w-auto">
            <Button type="button" variant="outline" size="lg" disabled={busy} onClick={() => void submit(true)} title="Skip the questions. Formiq fills the gaps with labelled assumptions." className="h-9 flex-1 px-3.5 text-sm font-bold min-[30rem]:flex-none">
              Just give me the prompt
            </Button>
            <Button type="submit" size="lg" disabled={busy} className="h-9 flex-1 px-4 text-sm font-bold min-[30rem]:flex-none">
              {busy ? <Loader2 className="animate-spin" data-icon="inline-start" /> : null}
              Understand my idea
              {!busy && <ArrowRight data-icon="inline-end" />}
            </Button>
          </div>
        </div>
      </div>
    </form>
  );
}
