import { expect, type Page } from "@playwright/test";

export const IDEA = "Write a blog post about dogs";
export const idea = (page: Page) => page.getByRole("textbox", { name: /describe what you want to achieve/i });

/** Create a project from the workspace. Analysis runs automatically and lands on the first question. */
export async function startProject(page: Page, text = IDEA) {
  await page.goto("/app");
  await idea(page).fill(text);
  await page.getByRole("button", { name: "Understand my idea" }).click();
  await page.waitForURL(/\/project\//);
  await expect(page.getByText(/Question 1 of/)).toBeVisible();
}

/** Open one of the project step tabs (Understand, Questions, Blueprint, Prompt). */
export async function openStep(page: Page, name: RegExp | string) {
  await page.getByRole("navigation", { name: "Project steps" }).getByRole("button", { name }).click();
}

/** Kept for readability: starting a project already opens the questions. */
export async function beginQuestions(page: Page) {
  await expect(page.getByText(/Question 1 of/)).toBeVisible();
}

/** Answer every remaining question by picking the first option (or typing text). */
export async function answerAll(page: Page, text = "Some detail") {
  for (let i = 0; i < 15; i++) {
    // Once the last question is answered the prompt is built automatically, so the question form simply goes away.
    if (!(await page.getByText(/Question \d+ of/).isVisible())) return;
    const opt = page.locator("fieldset label").first();
    if (await opt.count()) await opt.click();
    else await page.locator("form textarea").first().fill(text);
    await page.getByRole("button", { name: /^(Next|Save and continue)/ }).click();
    await page.waitForTimeout(80);
  }
}

/** Open the blueprint. Finishing the questions already built the prompt, so go back and review the blueprint behind it. */
export async function buildBlueprint(page: Page) {
  const build = page.getByRole("button", { name: /Build my prompt/ }).first();
  if (await build.isVisible().catch(() => false)) await build.click();
  await expect(page.getByRole("heading", { name: "Your prompt" })).toBeVisible();
  await page.getByRole("navigation", { name: "Project steps" }).getByRole("button", { name: /Blueprint/ }).click();
  await expect(page.getByRole("heading", { name: "Review your blueprint" })).toBeVisible();
}

export async function approve(page: Page) {
  await page.getByRole("button", { name: /Approve and (re)?generate prompt/ }).click();
  await expect(page.getByRole("heading", { name: "Your prompt" })).toBeVisible();
}

/** Full journey to a generated prompt. */
export async function makePrompt(page: Page, text = IDEA) {
  await startProject(page, text);
  await beginQuestions(page);
  await answerAll(page);
  await expect(page.getByRole("heading", { name: "Your prompt" })).toBeVisible();
}

export async function noHorizontalScroll(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow, "page should not scroll sideways").toBeLessThanOrEqual(1);
}

/** App alerts only (Next.js also renders a route announcer with role="alert"). */
export const alertBox = (page: Page) => page.locator('[role="alert"]:not(#__next-route-announcer__)');
