import { connection } from "next/server";
import { loadConfig } from "@/providers/env";

/** Reports whether AI is configured. Exposes provider name only — never keys, URLs or models. */
export async function GET() {
  await connection();
  const cfg = loadConfig();
  return Response.json(
    { ok: true, configured: cfg.provider !== null, provider: cfg.provider, kind: cfg.provider === "mock" ? "mock" : cfg.provider ? "live" : null, problem: cfg.problem ?? null },
    { headers: { "cache-control": "no-store" } },
  );
}
