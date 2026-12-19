import { timingSafeEqual } from "node:crypto";
import { connection } from "next/server";
import { loadConfig } from "@/providers/env";
import { providerStats } from "@/usage/provider-stats";

function same(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/** Operator view of provider usage on THIS server instance. Disabled unless FORMIQ_ADMIN_TOKEN is set. Metadata only. */
export async function GET(req: Request) {
  await connection();
  const cfg = loadConfig();
  const token = cfg.adminToken;
  const given = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  if (!token || !same(given, token)) return Response.json({ ok: false }, { status: 404, headers: { "cache-control": "no-store" } });
  return Response.json({ ok: true, scope: "this server instance only", stats: providerStats() }, { headers: { "cache-control": "no-store" } });
}
