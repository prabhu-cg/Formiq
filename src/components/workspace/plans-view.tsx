"use client";

import { ArrowRight, Check, Minus } from "lucide-react";
import { PageBody, PageHeader } from "@/components/common/blocks";
import { LinkButton } from "@/components/common/link-button";
import { useEntitlements } from "@/entitlements/client";
import { FEATURES, FEATURE_INFO, type PlanDef } from "@/entitlements/plans";

const fmt = (n: number | null) => (n === null ? "Unlimited" : n.toLocaleString());

const ROWS: { label: string; get: (p: PlanDef) => string }[] = [
  { label: "AI credits per day", get: (p) => fmt(p.limits.dailyCredits) },
  { label: "Prompt versions per project", get: (p) => fmt(p.limits.versionHistory) },
  { label: "Saved blueprint templates", get: (p) => fmt(p.limits.blueprintTemplates) },
  { label: "Saved contexts", get: (p) => (p.limits.savedContexts === 0 ? "None" : fmt(p.limits.savedContexts)) },
  { label: "Blueprint snapshots per project", get: (p) => fmt(p.limits.blueprintSnapshots) },
];

/** What each plan includes. Read from the same configuration the server enforces, so the two cannot drift. */
export function PlansView() {
  const { plan, plans, loading } = useEntitlements();
  const ordered = [...plans].sort((a, b) => (a.id === "free" ? -1 : b.id === "free" ? 1 : 0));
  return (
    <PageBody wide>
      <PageHeader title="Plans" description={loading ? "Checking your plan…" : `You are on the ${plan.label} plan.`} />
      <div className="max-w-[var(--measure)] space-y-3">
        <p>
          Everything in V1.0 stays free: describing an idea, discovery, the blueprint, prompt generation, exports, backups and the rule-based quality score. The plans differ in the V1.1 depth features below and in how many AI credits you can use each day.
        </p>
        <p className="text-muted-foreground">
          Paid checkout is not switched on yet, and no prices are shown because none have been set. Nothing on this page asks for payment details. Limits come from the server configuration and can change.
        </p>
      </div>

      <div className="mt-8 overflow-x-auto">
        <table className="w-full min-w-[34rem] border-collapse text-left text-sm">
          <caption className="sr-only">Comparison of plans</caption>
          <thead>
            <tr className="border-b">
              <th scope="col" className="py-3 pr-4 font-semibold">What&rsquo;s included</th>
              {ordered.map((p) => (
                <th key={p.id} scope="col" className="px-4 py-3 text-base font-semibold">
                  {p.label}
                  {p.id === plan.id && <span className="ml-2 rounded-full bg-primary-soft px-2 py-0.5 text-xs font-semibold">Your plan</span>}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="ledger">
            {ROWS.map((r) => (
              <tr key={r.label} className="border-b">
                <th scope="row" className="py-3 pr-4 font-normal">{r.label}</th>
                {ordered.map((p) => <td key={p.id} className="tabular px-4 py-3 font-semibold">{r.get(p)}</td>)}
              </tr>
            ))}
            {FEATURES.map((f) => (
              <tr key={f} className="border-b align-top">
                <th scope="row" className="py-3 pr-4 font-normal">
                  <span className="font-semibold">{FEATURE_INFO[f].label}</span>
                  <span className="block max-w-sm text-muted-foreground">{FEATURE_INFO[f].blurb}</span>
                </th>
                {ordered.map((p) => (
                  <td key={p.id} className="px-4 py-3">
                    {p.features.includes(f) ? <><Check className="size-4 text-src-confirmed" aria-hidden /><span className="sr-only">Included</span></> : <><Minus className="size-4 text-muted-foreground" aria-hidden /><span className="sr-only">Not included</span></>}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="mt-8 flex flex-wrap gap-2">
        <LinkButton href="/app/usage" size="lg">See your usage <ArrowRight data-icon="inline-end" /></LinkButton>
        <LinkButton href="/app" variant="outline" size="lg">Back to the workspace</LinkButton>
      </div>
    </PageBody>
  );
}
