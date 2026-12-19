import { defineConfig, devices } from "@playwright/test";

const PORT = 3100;

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  reporter: [["list"]],
  timeout: 45_000,
  expect: { timeout: 8_000 },
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    permissions: ["clipboard-read", "clipboard-write"],
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  // Production build with the deterministic mock provider enabled explicitly (production never defaults to mock).
  webServer: {
    command: `npm run build && npm run start -- -p ${PORT}`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env.CI,
    timeout: 240_000,
    env: { NEXT_DIST_DIR: ".next-e2e", AI_PROVIDER: "mock", RATE_LIMIT_PER_MIN: "600", FORMIQ_LOG_USAGE: "false", FORMIQ_ALLOW_PLAN_HEADER: "true", FORMIQ_ABUSE_BURST_MAX: "10000", FORMIQ_ABUSE_REPEAT_MAX: "10000" },
  },
});
