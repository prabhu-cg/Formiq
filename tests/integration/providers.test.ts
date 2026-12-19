import { afterEach, describe, expect, it, vi } from "vitest";
import { analyzeIntent } from "@/intent/heuristics";
import { createProvider, loadConfig } from "@/providers";
import { OutputValidationError, extractJson, runTask } from "@/providers/run";
import { ProviderError, type AIProvider, type ProviderRequest } from "@/providers/types";
import { IntentAnalysisSchema } from "@/schemas";
import { handleAiRequest } from "@/server/handler";
import { registerUsageHook, type UsageEvent } from "@/server/usage";
import { checkRateLimit } from "@/server/rate-limit";
import { callAi, AiError } from "@/utils/ai-client";
import { z } from "zod";
import { SAMPLES } from "../helpers/fixtures";

const valid = JSON.stringify(analyzeIntent(SAMPLES.incomplete));
const noSleep = async () => {};

function scripted(...steps: (string | Error)[]): AIProvider & { calls: ProviderRequest[] } {
  const calls: ProviderRequest[] = [];
  return {
    name: "scripted",
    kind: "live",
    calls,
    async complete(req) {
      calls.push(req);
      const s = steps[Math.min(calls.length - 1, steps.length - 1)];
      if (s instanceof Error) throw s;
      return { text: s, usage: { inputTokens: 10, outputTokens: 5 } };
    },
  };
}
const run = (provider: AIProvider, over: Partial<Parameters<typeof runTask>[0]> = {}) =>
  runTask({ provider, task: "analyze", system: "s", user: "u", input: {}, schema: IntentAnalysisSchema, timeoutMs: 1000, maxRetries: 2, sleep: noSleep, ...over } as Parameters<typeof runTask>[0]);

describe("runTask: validation, repair and retries", () => {
  it("returns validated output and sums token usage", async () => {
    const r = await run(scripted(valid));
    expect(r.attempts).toBe(1);
    expect(r.usage).toEqual({ inputTokens: 10, outputTokens: 5 });
  });

  it("tolerates code fences and surrounding chatter", async () => {
    expect(extractJson('Sure!\n```json\n{"a":{"b":"}"}}\n```')).toEqual({ a: { b: "}" } });
    await expect(run(scripted("```json\n" + valid + "\n```"))).resolves.toBeDefined();
  });

  it("repairs once after invalid output, passing the error back to the model", async () => {
    const p = scripted('{"nope":1}', valid);
    const r = await run(p);
    expect(r.attempts).toBe(2);
    expect(p.calls[1].user).toMatch(/previous reply was rejected/);
  });

  it("gives up after a failed repair", async () => {
    const p = scripted("garbage", "still garbage", valid);
    await expect(run(p)).rejects.toBeInstanceOf(OutputValidationError);
    expect(p.calls).toHaveLength(2);
  });

  it("retries transient provider errors with backoff, then succeeds", async () => {
    const sleeps: number[] = [];
    const p = scripted(new ProviderError("upstream", "x", 503), new ProviderError("rate_limited", "x", 429), valid);
    const r = await run(p, { sleep: async (ms: number) => void sleeps.push(ms) });
    expect(r.data).toBeDefined();
    expect(sleeps).toEqual([300, 600]);
  });

  it("does not retry auth errors or 4xx", async () => {
    const p = scripted(new ProviderError("auth", "bad key", 401));
    await expect(run(p)).rejects.toMatchObject({ code: "auth" });
    expect(p.calls).toHaveLength(1);
  });

  it("stops retrying after maxRetries", async () => {
    const p = scripted(new ProviderError("network", "down"));
    await expect(run(p, { maxRetries: 1 })).rejects.toMatchObject({ code: "network" });
    expect(p.calls).toHaveLength(2);
  });

  it("aborts a hung provider at the timeout", async () => {
    const hang: AIProvider = { name: "hang", kind: "live", complete: (_r, signal) => new Promise((_, rej) => signal.addEventListener("abort", () => rej(new ProviderError("timeout", "slow")))) };
    await expect(run(hang, { timeoutMs: 20, maxRetries: 0 })).rejects.toMatchObject({ code: "timeout" });
  });
});

describe("environment validation: production never silently falls back to mock", () => {
  it("defaults to mock outside production only", () => {
    expect(loadConfig({ NODE_ENV: "development" }).provider).toBe("mock");
    const prod = loadConfig({ NODE_ENV: "production" });
    expect(prod.provider).toBeNull();
    expect(prod.problem).toMatch(/AI_PROVIDER/);
    expect(createProvider(prod)).toBeNull();
  });

  it("requires credentials for live providers and never echoes them", () => {
    expect(loadConfig({ AI_PROVIDER: "anthropic", AI_MODEL: "m" }).problem).toMatch(/AI_API_KEY/);
    expect(loadConfig({ AI_PROVIDER: "openai-compatible", AI_API_KEY: "sk-secret" }).problem).toMatch(/AI_BASE_URL/);
    const bad = loadConfig({ AI_PROVIDER: "nope" as never, AI_API_KEY: "sk-secret" });
    expect(JSON.stringify(bad)).not.toContain("sk-secret");
    expect(bad.provider).toBeNull();
    const ok = loadConfig({ AI_PROVIDER: "openai-compatible", AI_API_KEY: "k", AI_BASE_URL: "https://x.test/v1/", AI_MODEL: "m", NODE_ENV: "production" });
    expect(ok.provider).toBe("openai-compatible");
    expect(ok.baseUrl).toBe("https://x.test/v1");
  });
});

describe("API handler", () => {
  afterEach(() => vi.unstubAllEnvs());
  const req = (body: unknown, headers: Record<string, string> = {}) =>
    new Request("http://localhost:3000/api/ai/analyze", {
      method: "POST",
      headers: { "content-type": "application/json", "x-formiq-client": "web", host: "localhost:3000", ...headers },
      body: typeof body === "string" ? body : JSON.stringify(body),
    });
  const json = async (r: Response) => (await r.json()) as { ok: boolean; error?: { code: string }; data?: unknown; meta?: { kind: string } };

  it("serves mock results labelled as mock", async () => {
    const r = await handleAiRequest(req({ description: SAMPLES.rich }), "analyze");
    const b = await json(r);
    expect(r.status).toBe(200);
    expect(b.meta).toMatchObject({ provider: "mock", kind: "mock" });
    expect(IntentAnalysisSchema.safeParse(b.data).success).toBe(true);
  });

  it("returns 503 not_configured in production without a provider (no mock fallback)", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const r = await handleAiRequest(req({ description: SAMPLES.rich }, { origin: "http://localhost:3000" }), "analyze");
    expect(r.status).toBe(503);
    expect((await json(r)).error!.code).toBe("not_configured");
  });

  it("rejects unauthorised access: wrong client header, foreign origin, missing origin in production", async () => {
    expect((await handleAiRequest(req({ description: SAMPLES.rich }, { "x-formiq-client": "" }), "analyze")).status).toBe(403);
    expect((await handleAiRequest(req({ description: SAMPLES.rich }, { origin: "https://evil.example" }), "analyze")).status).toBe(403);
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("AI_PROVIDER", "mock");
    expect((await handleAiRequest(req({ description: SAMPLES.rich }), "analyze")).status).toBe(403);
    expect((await handleAiRequest(req({ description: SAMPLES.rich }, { origin: "http://localhost:3000" }), "analyze")).status).toBe(200);
  });

  it("validates requests", async () => {
    expect((await handleAiRequest(req({ description: "x" }), "analyze")).status).toBe(400);
    expect((await handleAiRequest(req("{broken"), "analyze")).status).toBe(400);
    expect((await handleAiRequest(req({ description: "x".repeat(4001) }), "analyze")).status).toBe(400);
    expect((await handleAiRequest(req({}), "unknown")).status).toBe(404);
    expect((await handleAiRequest(req({}), "__proto__")).status).toBe(404);
  });

  it("rate limits", async () => {
    vi.stubEnv("RATE_LIMIT_PER_MIN", "3");
    const codes: number[] = [];
    for (let i = 0; i < 5; i++) codes.push((await handleAiRequest(req({ description: SAMPLES.rich }, { "x-forwarded-for": "9.9.9.9" }), "analyze")).status);
    expect(codes).toEqual([200, 200, 200, 429, 429]);
    expect(checkRateLimit("fresh", 1)).toEqual({ ok: true });
  });

  it("maps provider failures to safe errors and emits metadata-only usage events", async () => {
    const events: UsageEvent[] = [];
    const off = registerUsageHook((e) => void events.push(e));
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("{}", { status: 401 }));
    vi.stubEnv("AI_PROVIDER", "openai-compatible");
    vi.stubEnv("AI_API_KEY", "sk-very-secret");
    vi.stubEnv("AI_BASE_URL", "https://llm.test/v1");
    vi.stubEnv("AI_MODEL", "m");
    const r = await handleAiRequest(req({ description: "A private business plan about secret project Zebra" }), "analyze");
    const body = await json(r);
    expect(r.status).toBe(502);
    expect(body.error!.code).toBe("provider_error");
    expect(JSON.stringify(body)).not.toContain("sk-very-secret");
    expect(JSON.stringify(events)).not.toMatch(/Zebra|sk-very-secret/);
    expect(events[0]).toMatchObject({ ok: false, provider: "openai-compatible", kind: "live" });
    // credentials only ever go to the configured upstream, in a header, never in the URL
    expect(String(fetchMock.mock.calls[0][0])).toBe("https://llm.test/v1/chat/completions");
    expect(String(fetchMock.mock.calls[0][0])).not.toContain("sk-very-secret");
    fetchMock.mockRestore();
    off();
  });

  it("returns invalid_model_output when a live model keeps returning bad JSON", async () => {
    vi.stubEnv("AI_PROVIDER", "openai-compatible");
    vi.stubEnv("AI_API_KEY", "k");
    vi.stubEnv("AI_BASE_URL", "https://llm.test/v1");
    vi.stubEnv("AI_MODEL", "m");
    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async () => Response.json({ choices: [{ message: { content: "I cannot do that" } }] }));
    const r = await handleAiRequest(req({ description: SAMPLES.rich }), "analyze");
    expect(r.status).toBe(502);
    expect((await json(r)).error!.code).toBe("invalid_model_output");
    expect(fetchMock).toHaveBeenCalledTimes(2); // original + one repair attempt
    fetchMock.mockRestore();
  });

  it("retries a flaky upstream and then succeeds", async () => {
    vi.stubEnv("AI_PROVIDER", "anthropic");
    vi.stubEnv("AI_API_KEY", "k");
    vi.stubEnv("AI_MODEL", "m");
    let n = 0;
    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async () => (++n === 1 ? new Response("", { status: 529 }) : Response.json({ content: [{ type: "text", text: valid }] })));
    const r = await handleAiRequest(req({ description: SAMPLES.rich }), "analyze");
    expect(r.status).toBe(200);
    expect((await json(r)).meta!.kind).toBe("live");
    fetchMock.mockRestore();
  });
});

describe("client AI wrapper", () => {
  afterEach(() => vi.restoreAllMocks());
  const schema = z.object({ n: z.number() });

  it("validates data and surfaces typed errors", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(Response.json({ ok: true, data: { n: 1 }, meta: { provider: "mock", kind: "mock" } }));
    expect((await callAi("analyze", {}, schema)).data).toEqual({ n: 1 });

    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(Response.json({ ok: true, data: { n: "x" }, meta: { provider: "mock", kind: "mock" } }));
    await expect(callAi("analyze", {}, schema)).rejects.toMatchObject({ code: "bad_response" });

    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(Response.json({ ok: false, error: { code: "rate_limited", message: "slow", retryAfterSec: 12 } }, { status: 429 }));
    const err = (await callAi("analyze", {}, schema).catch((e) => e)) as AiError;
    expect(err.userMessage).toContain("12 seconds");

    vi.spyOn(globalThis, "fetch").mockRejectedValueOnce(new TypeError("offline"));
    await expect(callAi("analyze", {}, schema)).rejects.toMatchObject({ code: "network" });

    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(new Response("<html>", { status: 502 }));
    await expect(callAi("analyze", {}, schema)).rejects.toMatchObject({ code: "bad_response" });
  });
});
