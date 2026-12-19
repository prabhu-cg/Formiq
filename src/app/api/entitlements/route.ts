import { connection } from "next/server";
import { FEATURES, resolvePlans } from "@/entitlements/plans";
import { planFor } from "@/entitlements/server";
import { loadConfig } from "@/providers/env";
import { guardGet } from "@/server/handler";

/** The caller's plan, its limits, and a summary of every plan for the upgrade page. Contains no secrets. */
export async function GET(req: Request) {
  await connection();
  const denied = guardGet(req);
  if (denied) return denied;
  const cfg = loadConfig();
  const { plans, problem } = resolvePlans(cfg.planConfig);
  return Response.json({ ok: true, plan: planFor(req, cfg), plans: Object.values(plans), features: FEATURES, configProblem: problem ?? null }, { headers: { "cache-control": "no-store" } });
}
