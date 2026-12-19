"use client";

import { Gauge } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { EmptyState, ErrorNotice, MockNotice, PageBody, PageHeader, formatDate } from "@/components/common/blocks";
import { LinkButton } from "@/components/common/link-button";
import { Button } from "@/components/ui/button";
import { useEntitlements } from "@/entitlements/client";
import { OPERATION_LABELS } from "@/usage/costs";
import type { UsageEvent } from "@/schemas";
import { subscribeStorage } from "@/storage/events";
import { clearUsage, listUsage } from "@/storage/library";
import { planHeaders } from "@/utils/ai-client";

interface Snapshot {
  used: number;
  allowance: number | null;
  remaining: number | null;
  resetsAt: string;
  meteringMock: boolean;
  costs: { task: string; label: string; credits: number }[];
}

/** Credits are counted on the server for live AI only. Mock AI and local features are never metered. */
export function UsageView() {
  const { plan } = useEntitlements();
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [events, setEvents] = useState<UsageEvent[]>([]);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/usage", { cache: "no-store", headers: { "x-formiq-client": "web", ...planHeaders() } });
      const j = await r.json();
      if (!j.ok) throw new Error("Couldn't load usage.");
      setSnap(j as Snapshot);
      setErr(null);
    } catch (e) {
      setErr((e as Error).message);
    }
    setEvents(await listUsage().catch(() => []));
  }, []);
  useEffect(() => {
    void Promise.resolve().then(load);
    return subscribeStorage(() => void load());
  }, [load]);

  const pct = snap && snap.allowance ? Math.min(100, Math.round((snap.used / snap.allowance) * 100)) : 0;
  const metered = events.filter((e) => e.metered);
  const byTask = Object.entries(events.reduce<Record<string, number>>((m, e) => ((m[e.task] = (m[e.task] ?? 0) + 1), m), {}));

  return (
    <PageBody>
      <PageHeader title="Usage" description={`AI credits on the ${plan.label} plan. Only live AI operations use credits. Local checks, the rule-based quality score, editing and exports never do.`} />
      {err && <ErrorNotice title="Couldn't load your usage" onRetry={() => void load()}>{err}</ErrorNotice>}
      {snap && (
        <section aria-labelledby="today-h" className="max-w-xl">
          <h2 id="today-h" className="text-base font-bold">Today (UTC)</h2>
          {snap.allowance === null ? (
            <p className="mt-2">No daily limit on this plan. {snap.used} credits used so far.</p>
          ) : (
            <>
              <p className="tabular mt-2 text-3xl leading-none font-semibold">{snap.used}<span className="text-base font-normal text-muted-foreground"> of {snap.allowance} credits used</span></p>
              <div className="mt-3 h-2 overflow-hidden rounded-full bg-border" role="progressbar" aria-valuemin={0} aria-valuemax={snap.allowance} aria-valuenow={Math.min(snap.used, snap.allowance)} aria-label="Credits used today">
                <div className="h-full rounded-full bg-primary" style={{ width: `${pct}%` }} />
              </div>
              <p className="mt-2 text-sm text-muted-foreground">{snap.remaining} left. Resets {new Date(snap.resetsAt).toLocaleString(undefined, { hour: "2-digit", minute: "2-digit", day: "numeric", month: "short" })}.</p>
            </>
          )}
          {!snap.meteringMock && <p className="mt-3 text-sm text-muted-foreground">Responses from the labelled mock AI are free and are not counted.</p>}
          {plan.id === "free" && <p className="mt-3 text-sm"><LinkButton href="/app/upgrade" variant="outline" size="sm">Compare plans</LinkButton></p>}
        </section>
      )}

      {snap && (
        <section aria-labelledby="cost-h" className="mt-10 max-w-xl">
          <h2 id="cost-h" className="text-base font-bold">What each AI step costs</h2>
          <ul className="ledger mt-1">
            {snap.costs.map((c) => (
              <li key={c.task} className="flex justify-between gap-4 py-2.5 text-sm"><span>{c.label}</span><span className="tabular font-semibold">{c.credits} {c.credits === 1 ? "credit" : "credits"}</span></li>
            ))}
          </ul>
          <p className="mt-2 text-sm text-muted-foreground">A step is charged only after it succeeds. A failed or timed-out attempt costs nothing.</p>
        </section>
      )}

      <section aria-labelledby="hist-h" className="mt-10">
        <div className="flex items-center justify-between gap-3">
          <h2 id="hist-h" className="text-base font-bold">On this device</h2>
          {events.length > 0 && <Button variant="outline" size="sm" onClick={() => void clearUsage().then(load)}>Clear this log</Button>}
        </div>
        <p className="mt-1 max-w-[var(--measure)] text-sm text-muted-foreground">A private log of AI steps you ran from this browser. It records the step, the time and the credits, never your text.</p>
        {events.length === 0 ? (
          <EmptyState icon={Gauge} title="Nothing yet" className="mt-3">AI steps you run will be listed here.</EmptyState>
        ) : (
          <>
            <p className="tabular mt-3 text-sm">{events.length} step(s) · {metered.reduce((s, e) => s + e.credits, 0)} credits counted · {byTask.map(([t, n]) => `${OPERATION_LABELS[t as keyof typeof OPERATION_LABELS] ?? t}: ${n}`).join(" · ")}</p>
            {events.some((e) => e.providerKind === "mock") && <MockNotice className="mt-2" />}
            <ul className="ledger mt-1">
              {events.slice(0, 50).map((e) => (
                <li key={e.id} className="flex flex-wrap items-center justify-between gap-x-4 py-2.5 text-sm">
                  <span>{OPERATION_LABELS[e.task as keyof typeof OPERATION_LABELS] ?? e.task}{!e.ok && <span className="ml-2 text-destructive">failed, not charged</span>}</span>
                  <span className="text-muted-foreground"><time dateTime={e.at}>{formatDate(e.at)}</time> · {e.providerKind === "mock" ? "mock, free" : e.metered ? `${e.credits} credits` : "not counted"}</span>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
    </PageBody>
  );
}
