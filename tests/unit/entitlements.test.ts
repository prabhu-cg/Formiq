import { afterEach, describe, expect, it } from "vitest";
import { DEFAULT_PLANS, FEATURES, planCan, planFor, resolvePlans } from "@/entitlements/plans";
import { resolvePlanId } from "@/entitlements/server";
import { loadConfig } from "@/providers/env";
import { ABUSE, checkAbuse, resetAbuse } from "@/usage/abuse";
import { DEFAULT_CREDIT_WEIGHTS, resolveWeights } from "@/usage/costs";
import { charge, checkUsage, usageSnapshot, type MeterInput } from "@/usage/meter";
import { MemoryUsageStore, setUsageStore, usageWindow } from "@/usage/store";

const req = (h: Record<string, string> = {}) => new Request("http://x.test", { headers: h });

describe("plans and entitlements", () => {
  it("free has no paid features and pro has all of them", () => {
    for (const f of FEATURES) {
      expect(planCan(DEFAULT_PLANS.free, f)).toBe(false);
      expect(planCan(DEFAULT_PLANS.pro, f)).toBe(true);
    }
    expect(planFor("quality_ai")).toBe("pro");
  });

  it("applies a JSON override and reports a problem instead of throwing on bad JSON", () => {
    const ok = resolvePlans(JSON.stringify({ free: { limits: { dailyCredits: 5 }, features: ["variations"] } }));
    expect(ok.plans.free.limits.dailyCredits).toBe(5);
    expect(ok.plans.free.limits.versionHistory).toBe(DEFAULT_PLANS.free.limits.versionHistory);
    expect(planCan(ok.plans.free, "variations")).toBe(true);
    const bad = resolvePlans("{nope");
    expect(bad.problem).toBeTruthy();
    expect(bad.plans.free).toEqual(DEFAULT_PLANS.free);
  });

  it("rejects unknown features in an override rather than granting them", () => {
    const r = resolvePlans(JSON.stringify({ free: { features: ["everything"] } }));
    expect(r.problem).toBeTruthy();
    expect(r.plans.free.features).toEqual([]);
  });

  it("only honours the plan header when explicitly allowed, and never by default", () => {
    const off = loadConfig({ NODE_ENV: "test" });
    expect(resolvePlanId(req({ "x-formiq-plan": "pro" }), off)).toBe("free");
    const on = loadConfig({ NODE_ENV: "test", FORMIQ_ALLOW_PLAN_HEADER: "true" });
    expect(resolvePlanId(req({ "x-formiq-plan": "pro" }), on)).toBe("pro");
    expect(resolvePlanId(req({ "x-formiq-plan": "admin" }), on)).toBe("free");
  });

  it("uses the configured default plan", () => {
    expect(resolvePlanId(req(), loadConfig({ NODE_ENV: "test", FORMIQ_DEFAULT_PLAN: "pro" }))).toBe("pro");
  });
});

describe("credit metering", () => {
  const base = (over: Partial<MeterInput> = {}): MeterInput => ({ identity: "ip:1", plan: DEFAULT_PLANS.free, task: "blueprint", providerKind: "live", weights: DEFAULT_CREDIT_WEIGHTS, meterMock: false, ...over });
  afterEach(() => setUsageStore(new MemoryUsageStore()));

  it("never meters the mock provider unless asked to", async () => {
    setUsageStore(new MemoryUsageStore());
    const d = await checkUsage(base({ providerKind: "mock" }));
    expect(d).toMatchObject({ allowed: true, metered: false, cost: 0 });
    expect((await checkUsage(base({ providerKind: "mock", meterMock: true }))).cost).toBe(DEFAULT_CREDIT_WEIGHTS.blueprint);
  });

  it("charges only after success and blocks once the allowance is spent", async () => {
    setUsageStore(new MemoryUsageStore());
    const plan = { ...DEFAULT_PLANS.free, limits: { ...DEFAULT_PLANS.free.limits, dailyCredits: 5 } };
    const d1 = await checkUsage(base({ plan }));
    expect((await usageSnapshot("ip:1", plan)).used).toBe(0); // checking is free
    await charge({ identity: "ip:1" }, d1);
    expect((await usageSnapshot("ip:1", plan)).used).toBe(3);
    const d2 = await checkUsage(base({ plan }));
    expect(d2.allowed).toBe(false);
    expect(d2.remaining).toBe(2);
    expect((await checkUsage(base({ plan, task: "analyze" }))).allowed).toBe(true); // a cheaper step still fits
  });

  it("keeps identities separate and resets on the next UTC day", async () => {
    setUsageStore(new MemoryUsageStore());
    const plan = { ...DEFAULT_PLANS.free, limits: { ...DEFAULT_PLANS.free.limits, dailyCredits: 3 } };
    await charge({ identity: "a" }, await checkUsage(base({ identity: "a", plan })));
    expect((await checkUsage(base({ identity: "a", plan }))).allowed).toBe(false);
    expect((await checkUsage(base({ identity: "b", plan }))).allowed).toBe(true);
    const tomorrow = new Date(Date.now() + 26 * 3600_000);
    expect((await checkUsage(base({ identity: "a", plan, now: tomorrow }))).allowed).toBe(true);
    expect(usageWindow(tomorrow).key).not.toBe(usageWindow().key);
  });

  it("treats a null allowance as unlimited", async () => {
    const plan = { ...DEFAULT_PLANS.pro, limits: { ...DEFAULT_PLANS.pro.limits, dailyCredits: null } };
    const d = await checkUsage(base({ plan }));
    expect(d).toMatchObject({ allowed: true, remaining: null });
  });

  it("reads credit weights from config and ignores nonsense", () => {
    expect(resolveWeights(JSON.stringify({ blueprint: 9 })).blueprint).toBe(9);
    expect(resolveWeights("garbage")).toEqual(DEFAULT_CREDIT_WEIGHTS);
    expect(resolveWeights(JSON.stringify({ blueprint: -4 })).blueprint).toBe(DEFAULT_CREDIT_WEIGHTS.blueprint);
  });
});

describe("abuse detection", () => {
  afterEach(() => resetAbuse());
  it("flags bursts, repeats and enforces a cooldown", () => {
    resetAbuse();
    const t = 1_000_000;
    for (let i = 0; i < ABUSE.burstMax; i++) expect(checkAbuse("u", `f${i}`, t + i).ok).toBe(true);
    const v = checkAbuse("u", "another", t + 20);
    expect(v).toMatchObject({ ok: false, reason: "burst" });
    expect(checkAbuse("u", "x", t + 5_000)).toMatchObject({ ok: false, reason: "cooldown" });
    expect(checkAbuse("u", "x", t + 20 + ABUSE.cooldownMs + 1).ok).toBe(true);
  });
  it("flags the same request repeated rapidly but not different ones", () => {
    resetAbuse();
    const t = 5_000_000;
    let last = checkAbuse("r", "same", t);
    for (let i = 1; i <= ABUSE.repeatMax; i++) last = checkAbuse("r", "same", t + i * 2000);
    expect(last).toMatchObject({ ok: false, reason: "repeat" });
    resetAbuse();
    for (let i = 0; i < 8; i++) expect(checkAbuse("q", `distinct${i}`, t + i * 2000).ok).toBe(true);
  });
});
