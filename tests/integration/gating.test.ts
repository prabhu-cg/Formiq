import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { analyzeIntent } from "@/intent/heuristics";
import { handleAiRequest } from "@/server/handler";
import { resetAbuse } from "@/usage/abuse";
import { MemoryUsageStore, setUsageStore } from "@/usage/store";
import { buildBlueprint } from "@/blueprint/build";
import { SAMPLES } from "../helpers/fixtures";

type Body = { ok: boolean; error?: { code: string; message: string }; feature?: string; resetsAt?: string; meta?: { usage?: { cost: number; allowance: number | null; plan: string; remaining: number | null; metered: boolean } } };
const call = (task: string, body: unknown, headers: Record<string, string> = {}) =>
  handleAiRequest(
    new Request(`http://localhost:3000/api/ai/${task}`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-formiq-client": "web", host: "localhost:3000", "x-forwarded-for": headers["x-forwarded-for"] ?? "7.7.7.7", ...headers },
      body: JSON.stringify(body),
    }),
    task,
  );
const parse = async (r: Response) => (await r.json()) as Body & { failure?: unknown };

const intent = analyzeIntent(SAMPLES.rich);
const questionsBody = (depth: string) => ({ description: SAMPLES.rich, intent, depth, alreadyAsked: [], count: 4, ...(depth === "custom" ? { custom: { maxQuestions: 3, topics: [], minImpact: "medium" } } : {}) });
const qualityBody = () => ({ blueprint: buildBlueprint({ description: SAMPLES.rich, intent, qa: [] }), prompt: "Write a short post.", target: "general" });

beforeEach(() => {
  vi.stubEnv("RATE_LIMIT_PER_MIN", "600");
  vi.stubEnv("FORMIQ_ALLOW_PLAN_HEADER", "true");
  vi.stubEnv("FORMIQ_LOG_USAGE", "false");
  vi.stubEnv("FORMIQ_ABUSE_BURST_MAX", "12");
  setUsageStore(new MemoryUsageStore());
  resetAbuse();
});
afterEach(() => vi.unstubAllEnvs());

describe("server-side plan gating", () => {
  it("refuses Pro-only AI features on the free plan with a clear, structured error", async () => {
    const q = await call("quality", qualityBody(), { "x-formiq-plan": "free" });
    expect(q.status).toBe(402);
    const b = await parse(q);
    expect(b.error!.code).toBe("plan_required");
    expect(b.error!.message).toMatch(/Pro/);
    const t = await call("questions", questionsBody("thorough"), { "x-formiq-plan": "free" });
    expect(t.status).toBe(402);
    const c = await call("questions", questionsBody("custom"), { "x-formiq-plan": "free" });
    expect(c.status).toBe(402);
  });

  it("lets Pro use them, and free keeps balanced and quick discovery", async () => {
    expect((await call("quality", qualityBody(), { "x-formiq-plan": "pro" })).status).toBe(200);
    expect((await call("questions", questionsBody("thorough"), { "x-formiq-plan": "pro" })).status).toBe(200);
    expect((await call("questions", questionsBody("custom"), { "x-formiq-plan": "pro" })).status).toBe(200);
    expect((await call("questions", questionsBody("balanced"), { "x-formiq-plan": "free" })).status).toBe(200);
  });

  it("ignores a forged plan header when the override is not enabled", async () => {
    vi.stubEnv("FORMIQ_ALLOW_PLAN_HEADER", "false");
    expect((await call("quality", qualityBody(), { "x-formiq-plan": "pro" })).status).toBe(402);
  });

  it("does not meter the mock provider or local-style operations", async () => {
    const r = await call("analyze", { description: SAMPLES.rich }, { "x-formiq-plan": "free" });
    const b = await parse(r);
    expect(r.status).toBe(200);
    expect(b.meta!.usage).toMatchObject({ metered: false, cost: 0, plan: "free" });
  });
});

describe("usage limits", () => {
  it("returns 429 usage_limit with the reset time once credits run out, then recovers for another visitor", async () => {
    vi.stubEnv("FORMIQ_METER_MOCK", "true");
    vi.stubEnv("FORMIQ_PLAN_CONFIG", JSON.stringify({ free: { limits: { dailyCredits: 4 } } }));
    const bp = { description: SAMPLES.rich, intent, qa: [] };
    const h = { "x-formiq-plan": "free", "x-forwarded-for": "10.0.0.1" };
    const first = await call("blueprint", bp, h); // costs 3
    expect(first.status).toBe(200);
    expect((await parse(first)).meta!.usage).toMatchObject({ cost: 3, remaining: 1, allowance: 4, metered: true });
    const second = await call("blueprint", bp, h);
    expect(second.status).toBe(429);
    const body = await parse(second);
    expect(body.error!.code).toBe("usage_limit");
    expect(body.resetsAt ?? (body as unknown as { error: { resetsAt?: string } }).error.resetsAt).toBeTruthy();
    expect((await call("blueprint", bp, { ...h, "x-forwarded-for": "10.0.0.2" })).status).toBe(200);
    // a cheaper step still fits in the remaining credit
    expect((await call("analyze", { description: SAMPLES.rich }, h)).status).toBe(200);
  });

  it("does not charge a failed operation", async () => {
    vi.stubEnv("FORMIQ_METER_MOCK", "true");
    vi.stubEnv("FORMIQ_PLAN_CONFIG", JSON.stringify({ free: { limits: { dailyCredits: 3 } } }));
    const h = { "x-formiq-plan": "free", "x-forwarded-for": "10.0.0.3" };
    expect((await call("blueprint", { description: "x" }, h)).status).toBe(400);
    expect((await call("blueprint", { description: SAMPLES.rich, intent, qa: [] }, h)).status).toBe(200);
  });

  it("blocks bursts as suspected abuse before any credit is spent", async () => {
    const h = { "x-formiq-plan": "free", "x-forwarded-for": "10.0.0.4" };
    const codes: number[] = [];
    for (let i = 0; i < 16; i++) codes.push((await call("analyze", { description: `${SAMPLES.rich} ${i}` }, h)).status);
    expect(codes.slice(0, 12).every((c) => c === 200)).toBe(true);
    expect(codes.slice(12).every((c) => c === 429)).toBe(true);
  });
});
