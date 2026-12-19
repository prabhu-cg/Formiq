"use client";

import { Loader2, Sparkles } from "lucide-react";
import { useState } from "react";
import { MockNotice } from "@/components/common/blocks";
import { ProGate } from "@/components/common/pro";
import { Button } from "@/components/ui/button";
import { useEntitlements } from "@/entitlements/client";
import { cn } from "@/lib/utils";
import { assessWithAi } from "@/quality/service";
import type { AiQualityReport, Blueprint, GeneratedPrompt } from "@/schemas";
import { AiError } from "@/utils/ai-client";

/**
 * Layer 2: an AI model's contextual reading of the prompt. It is stored and shown separately from the rule-based
 * score, is never blended into it, and says plainly that it predicts nothing about a future AI response.
 */
export function AiQualityCard({ blueprint, version, onSave }: { blueprint: Blueprint; version: GeneratedPrompt; onSave: (r: AiQualityReport) => void }) {
  const { can } = useEntitlements();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const report = version.aiQuality;

  async function run() {
    setBusy(true);
    setError(null);
    try {
      onSave(await assessWithAi(blueprint, version.text, version.target));
    } catch (e) {
      setError(e instanceof AiError ? e.userMessage : "Couldn't run the AI review. The rule-based score above is unaffected.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-labelledby="aiq-h" className="space-y-3 border-t pt-6">
      <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Layer 2 · AI-assisted</p>
      <h3 id="aiq-h" className="flex items-center gap-2 text-base font-bold"><Sparkles className="size-4 text-primary-text" aria-hidden /> AI review</h3>
      <p className="text-sm text-muted-foreground">A model reads your prompt and comments on it. It is a second opinion, scored separately from the rules above.</p>
      {!can("quality_ai") ? (
        <ProGate feature="quality_ai" compact>{null}</ProGate>
      ) : (
        <>
          <Button variant="outline" size="sm" onClick={() => void run()} disabled={busy}>
            {busy ? <Loader2 className="animate-spin" data-icon="inline-start" /> : <Sparkles data-icon="inline-start" />}
            {report ? "Run it again" : "Run AI review"}
          </Button>
          {error && <p role="alert" className="text-sm font-medium text-destructive">{error}</p>}
          {report && (
            <div className="space-y-3">
              <p className="tabular text-2xl leading-none font-extrabold" aria-label={`AI review score ${report.overall} out of 100`}>
                {report.overall}<span className="text-base font-semibold text-muted-foreground"> / 100</span>
              </p>
              <ul className="space-y-2">
                {report.dimensions.map((d) => (
                  <li key={d.key} className="text-sm">
                    <p className="flex items-baseline justify-between gap-3"><span className="font-semibold">{d.label}</span><span className="tabular font-bold">{d.score}</span></p>
                    <p className="text-muted-foreground">{d.explanation}</p>
                  </li>
                ))}
              </ul>
              {report.recommendations.length > 0 && (
                <div>
                  <p className="text-sm font-bold">Suggestions</p>
                  <ul className="mt-1 list-disc space-y-1 pl-5 text-sm marker:text-muted-foreground">{report.recommendations.map((m) => <li key={m}>{m}</li>)}</ul>
                </div>
              )}
              <ul className={cn("space-y-1 rounded-xl border bg-surface p-3 text-xs text-muted-foreground")}>
                {report.caveats.map((c) => <li key={c}>{c}</li>)}
                <li>Reviewed {new Date(report.evaluatedAt).toLocaleString()}. The review belongs to this version and goes stale if the prompt changes.</li>
              </ul>
              {report.providerKind === "mock" && <MockNotice />}
            </div>
          )}
        </>
      )}
    </section>
  );
}
