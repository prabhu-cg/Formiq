import { expect, test } from "@playwright/test";
import { answerAll, beginQuestions, idea, startProject, alertBox } from "./helpers";

const fail = (code: string, message: string, status = 503, retryAfterSec?: number) => ({
  status,
  contentType: "application/json",
  body: JSON.stringify({ ok: false, error: { code, message, ...(retryAfterSec ? { retryAfterSec } : {}) } }),
});

test.describe("empty states", () => {
  test("every list explains itself and offers the next step", async ({ page }) => {
    await page.goto("/app");
    await expect(page.getByText("No projects yet")).toBeVisible();
    await page.goto("/app/projects");
    await expect(page.getByText("No projects yet")).toBeVisible();
    await expect(page.getByRole("link", { name: "Describe an idea" })).toBeVisible();
    await page.goto("/app/library");
    await expect(page.getByText("No prompts yet")).toBeVisible();
    await page.goto("/app/templates");
    await expect(page.getByText("Nothing saved yet")).toBeVisible();
    await expect(page.getByText("Product announcement email")).toBeVisible();
  });

  test("an unknown project shows a recoverable message", async ({ page }) => {
    await page.goto("/app/project/does-not-exist");
    await expect(page.getByText("This project isn't on this device")).toBeVisible();
    await page.getByRole("link", { name: "Go to My Projects" }).click();
    await expect(page).toHaveURL(/\/app\/projects$/);
  });

  test("upgrade page is honest and has working links", async ({ page }) => {
    await page.goto("/app/upgrade");
    await expect(page.getByRole("heading", { name: "Plans" })).toBeVisible();
    await expect(page.getByText(/You are on the Free plan/)).toBeVisible();
    await expect(page.getByText(/Paid checkout is not switched on yet/i)).toBeVisible();
    await expect(page.getByText(/payment details/i).first()).toBeVisible();
    await expect(page.getByRole("table", { name: /Comparison of plans/ })).toBeVisible();
    await page.getByRole("link", { name: /Back to the workspace/ }).click();
    await expect(page).toHaveURL(/\/app$/);
  });

  test("unknown route has a 404 page", async ({ page }) => {
    const res = await page.goto("/nope");
    expect(res?.status()).toBe(404);
  });
});

test.describe("input validation", () => {
  test("too-short and too-long descriptions are explained and block submit", async ({ page }) => {
    await page.goto("/app");
    await idea(page).fill("hi");
    await page.getByRole("button", { name: "Understand my idea" }).click();
    await expect(alertBox(page)).toContainText("a few more words");
    await expect(page).toHaveURL(/\/app$/);
    await idea(page).fill("x ".repeat(2100));
    await expect(page.getByText(/over the limit/)).toBeVisible();
    await page.getByRole("button", { name: "Understand my idea" }).click();
    await expect(alertBox(page)).toContainText("over the 4,000 limit");
    await page.getByRole("button", { name: "Clear" }).click();
    await expect(idea(page)).toHaveValue("");
  });
});

test.describe("error states", () => {
  test("analysis failure keeps the description and recovers on retry", async ({ page }) => {
    let calls = 0;
    await page.route("**/api/ai/analyze", (route) => (++calls === 1 ? route.fulfill(fail("provider_error", "The AI provider is busy. Please try again shortly.", 502)) : route.continue()));
    await page.goto("/app");
    await idea(page).fill("Write a blog post about dogs");
    await page.getByRole("button", { name: "Understand my idea" }).click();
    await page.waitForURL(/\/project\//);
    await expect(alertBox(page)).toContainText("The AI provider is busy");
    await expect(page.getByText("Your description is saved")).toBeVisible();
    await page.getByRole("button", { name: "Try again" }).click();
    await expect(page.getByText(/Question 1 of/)).toBeVisible();
  });

  test("AI not configured is explained in plain language", async ({ page }) => {
    await page.route("**/api/ai/analyze", (route) => route.fulfill(fail("not_configured", "No AI provider is configured.")));
    await page.goto("/app");
    await idea(page).fill("Write a blog post about dogs");
    await page.getByRole("button", { name: "Understand my idea" }).click();
    await expect(alertBox(page)).toContainText("AI isn't set up on this server yet");
  });

  test("rate limiting shows the wait time", async ({ page }) => {
    await page.route("**/api/ai/analyze", (route) => route.fulfill(fail("rate_limited", "slow down", 429, 17)));
    await page.goto("/app");
    await idea(page).fill("Write a blog post about dogs");
    await page.getByRole("button", { name: "Understand my idea" }).click();
    await expect(alertBox(page)).toContainText("17 seconds");
  });

  test("network failure is reported and retry succeeds once back online", async ({ page }) => {
    let offline = true;
    await page.route("**/api/ai/analyze", (route) => (offline ? route.abort("failed") : route.continue()));
    await page.goto("/app");
    await idea(page).fill("Write a blog post about dogs");
    await page.getByRole("button", { name: "Understand my idea" }).click();
    await expect(alertBox(page)).toContainText("Couldn't reach the server");
    offline = false;
    await page.getByRole("button", { name: "Try again" }).click();
    await expect(page.getByText(/Question 1 of/)).toBeVisible();
  });

  test("a malformed server response is handled", async ({ page }) => {
    await page.route("**/api/ai/analyze", (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, data: { nonsense: true }, meta: { provider: "mock", kind: "mock" } }) }));
    await page.goto("/app");
    await idea(page).fill("Write a blog post about dogs");
    await page.getByRole("button", { name: "Understand my idea" }).click();
    await expect(alertBox(page)).toContainText("not in the expected format");
  });

  test("question and blueprint failures keep the user's answers and can be retried", async ({ page }) => {
    let q = 0;
    await page.route("**/api/ai/questions", (route) => (++q === 1 ? route.fulfill(fail("provider_timeout", "That took too long.", 504)) : route.continue()));
    await page.goto("/app");
    await idea(page).fill("Write a blog post about dogs");
    await page.getByRole("button", { name: "Understand my idea" }).click();
    await page.waitForURL(/\/project\//);
    await expect(alertBox(page)).toContainText("took too long");
    await page.getByRole("button", { name: /Start the questions/ }).click();
    await expect(page.getByText(/Question 1 of/)).toBeVisible();
    // the last answer builds the prompt automatically; the first attempt fails
    let b = 0;
    await page.route("**/api/ai/blueprint", (route) => (++b === 1 ? route.fulfill(fail("invalid_model_output", "The AI returned a response Formiq could not use. Please try again.", 502)) : route.continue()));
    await answerAll(page);
    await expect(alertBox(page)).toContainText("could not use");
    await expect(page.getByText(/\d+ of \d+ answered/)).toBeVisible();
    await page.getByRole("button", { name: /Build my prompt/ }).first().click();
    await expect(page.getByRole("heading", { name: "Your prompt" })).toBeVisible();
  });

  test("a failed refine leaves the current prompt unchanged", async ({ page }) => {
    await startProject(page);
    await beginQuestions(page);
    await answerAll(page);
    await expect(page.getByRole("heading", { name: "Your prompt" })).toBeVisible();
    const before = await page.getByLabel("Generated prompt text").textContent();
    await page.route("**/api/ai/refine", (route) => route.fulfill(fail("provider_error", "The AI provider is busy.", 502)));
    await page.getByRole("button", { name: "Refine with AI" }).click();
    await expect(alertBox(page)).toContainText("busy");
    await expect(page.getByLabel("Generated prompt text")).toHaveText(before!);
  });
});
