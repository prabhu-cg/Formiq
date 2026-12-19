import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { makePrompt, startProject, beginQuestions, buildBlueprint, answerAll } from "./helpers";

const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

async function scan(page: Page, label: string) {
  const r = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  const summary = r.violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(" | ")}`);
  expect(summary, `${label}: accessibility violations`).toEqual([]);
}

for (const theme of ["light", "dark"] as const) {
  test.describe(`axe, ${theme} theme`, () => {
    test.beforeEach(async ({ page }) => {
      await page.addInitScript((t) => localStorage.setItem("formiq-theme", t), theme);
    });

    test("workspace and list pages", async ({ page }) => {
      for (const path of ["/app", "/app/projects", "/app/library", "/app/templates", "/app/settings", "/app/upgrade", "/app/usage"]) {
        await page.goto(path);
        await page.waitForLoadState("networkidle");
        await scan(page, path);
      }
    });

    test("every stage of a project", async ({ page }) => {
      await startProject(page);
      await scan(page, "understand");
      await beginQuestions(page);
      await scan(page, "question");
      await answerAll(page);
      await scan(page, "discovery complete");
      await buildBlueprint(page);
      await scan(page, "blueprint");
      await page.getByRole("button", { name: /Approve and generate prompt/ }).click();
      await expect(page.getByRole("heading", { name: "Your prompt" })).toBeVisible();
      await scan(page, "prompt");
    });

    test("open menus and dialogs", async ({ page }) => {
      await makePrompt(page);
      await page.getByRole("button", { name: "Export" }).click();
      await page.waitForTimeout(500);
      await scan(page, "export menu");
      await page.keyboard.press("Escape");
      await page.getByRole("button", { name: "Project actions" }).click();
      await page.getByRole("menuitem", { name: /Delete/ }).click();
      await expect(page.getByRole("alertdialog")).toBeVisible();
      await page.waitForTimeout(500); // let the open animation finish so contrast is measured at full opacity
      await scan(page, "delete dialog");
    });
  });
}
