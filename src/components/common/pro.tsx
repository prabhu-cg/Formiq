"use client";

import { Lock } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { useEntitlements } from "@/entitlements/client";
import { FEATURE_INFO, planFor, type Feature } from "@/entitlements/plans";
import { cn } from "@/lib/utils";

/** A small "Pro" marker. Plan names are not hard-coded: it names the cheapest plan that includes the feature. */
export function ProBadge({ feature, className }: { feature: Feature; className?: string }) {
  const { plans, can } = useEntitlements();
  if (can(feature)) return null;
  const id = planFor(feature, Object.fromEntries(plans.map((p) => [p.id, p])) as never) ?? "pro";
  return (
    <span title={`${FEATURE_INFO[feature].label} is part of the ${id === "pro" ? "Pro" : id} plan`} className={cn("inline-flex h-5 shrink-0 items-center gap-1 rounded-full border border-border-strong bg-primary-soft px-2 text-xs font-semibold text-foreground", className)}>
      <Lock className="size-3" aria-hidden />
      Pro
    </span>
  );
}

/** Renders children when the plan includes the feature, otherwise an explanation with a link to the plans. */
export function ProGate({ feature, children, compact }: { feature: Feature; children: ReactNode; compact?: boolean }) {
  const { can } = useEntitlements();
  if (can(feature)) return <>{children}</>;
  const info = FEATURE_INFO[feature];
  return (
    <div className={cn("rounded-xl border border-dashed bg-surface p-4 text-sm", compact && "p-3")} role="note">
      <p className="flex items-center gap-2 font-semibold text-foreground">
        <Lock className="size-4 text-primary-text" aria-hidden /> {info.label} <span className="font-normal text-muted-foreground">is part of Pro</span>
      </p>
      {!compact && <p className="mt-1 text-muted-foreground">{info.blurb}</p>}
      <Link href="/app/upgrade" className="mt-2 inline-block font-semibold text-primary-text underline underline-offset-4">
        See what Pro includes
      </Link>
    </div>
  );
}
