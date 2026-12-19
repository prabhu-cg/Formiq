import { connection } from "next/server";
import { planFor } from "@/entitlements/server";
import { loadConfig } from "@/providers/env";
import { guardGet } from "@/server/handler";
import { identityFor } from "@/server/identity";
import { DEFAULT_CREDIT_WEIGHTS, OPERATION_LABELS, resolveWeights } from "@/usage/costs";
import { usageSnapshot } from "@/usage/meter";

/** This visitor's credit usage for the current UTC day, plus what each AI operation costs. */
export async function GET(req: Request) {
  await connection();
  const denied = guardGet(req);
  if (denied) return denied;
  const cfg = loadConfig();
  const plan = planFor(req, cfg);
  const snap = await usageSnapshot(identityFor(req), plan);
  const weights = resolveWeights(cfg.creditWeights);
  return Response.json(
    {
      ok: true,
      plan: { id: plan.id, label: plan.label },
      ...snap,
      meteringMock: cfg.meterMock,
      costs: Object.keys(DEFAULT_CREDIT_WEIGHTS).map((t) => ({ task: t, label: OPERATION_LABELS[t as keyof typeof OPERATION_LABELS], credits: weights[t as keyof typeof weights] })),
    },
    { headers: { "cache-control": "no-store" } },
  );
}
