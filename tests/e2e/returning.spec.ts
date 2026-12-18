import { expect, test } from "@playwright/test";
import { IDEA, beginQuestions, makePrompt, startProject, alertBox } from "./helpers";

test.describe("returning user journey", () => {
  test("unfinished discovery resumes exactly where it was left", async ({ page }) => {
    await startProject(page);
    await beginQuestions(page);
    await page.getByLabel("Colleagues or my team").check();
    await page.getByRole("button", { name: "Next" }).click();
    await expect(page.getByText(/Question 2 of/)).toBeVisible();
    await page.waitForTimeout(700);

    await page.goto("/app");
    const recent = page.getByRole("link", { name: IDEA });
    await expect(recent).toBeVisible();
    await expect(page.getByText("Questions in progress")).toBeVisible();
    await recent.click();
    await expect(page.getByText(/Question 2 of/)).toBeVisible();
    await expect(page.getByText("Colleagues or my team")).toBeVisible(); // answer 1 retained in the ledger
  });

  test("projects can be reopened, renamed, duplicated and deleted (with confirmation)", async ({ page }) => {
    await makePrompt(page);
    await page.waitForTimeout(700);
    await page.goto("/app/projects");
    await expect(page.getByRole("heading", { name: "My Projects" })).toBeVisible();
    await expect(page.getByText("Prompt ready")).toBeVisible();

    // rename
    await page.getByRole("button", { name: `Actions for ${IDEA}` }).click();
    await page.getByRole("menuitem", { name: "Rename" }).click();
    await page.getByLabel("Project name").fill("Dog blog");
    await page.getByRole("button", { name: "Save name" }).click();
    await expect(page.getByRole("link", { name: "Dog blog" })).toBeVisible();

    // duplicate
    await page.getByRole("button", { name: "Actions for Dog blog" }).click();
    await page.getByRole("menuitem", { name: "Duplicate" }).click();
    await expect(page.getByRole("link", { name: "Dog blog (copy)" })).toBeVisible();

    // search
    await page.getByRole("searchbox", { name: "Search projects" }).fill("zzz");
    await expect(page.getByText(/No projects match/)).toBeVisible();
    await page.getByRole("searchbox", { name: "Search projects" }).fill("copy");
    await expect(page.getByRole("link", { name: "Dog blog (copy)" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Dog blog", exact: true })).toHaveCount(0);
    await page.getByRole("searchbox", { name: "Search projects" }).fill("");

    // delete needs confirmation; cancel keeps it
    await page.getByRole("button", { name: "Actions for Dog blog (copy)" }).click();
    await page.getByRole("menuitem", { name: /Delete/ }).click();
    await expect(page.getByRole("alertdialog")).toContainText("can't be undone");
    await page.getByRole("button", { name: "Cancel" }).click();
    await expect(page.getByRole("link", { name: "Dog blog (copy)" })).toBeVisible();
    await page.getByRole("button", { name: "Actions for Dog blog (copy)" }).click();
    await page.getByRole("menuitem", { name: /Delete/ }).click();
    await page.getByRole("button", { name: "Delete project" }).click();
    await expect(page.getByRole("link", { name: "Dog blog (copy)" })).toHaveCount(0);

    // reopen the original: lands on its prompt with the earlier work intact
    await page.getByRole("link", { name: "Dog blog", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Your prompt" })).toBeVisible();
    await page.getByRole("button", { name: /^Blueprint/ }).click();
    await expect(page.getByRole("heading", { name: "Review your blueprint" })).toBeVisible();
  });

  test("the library lists every generated prompt and supports copy, search and filter", async ({ page }) => {
    await makePrompt(page);
    await page.getByRole("button", { name: "Claude", exact: true }).click(); // second version
    await page.waitForTimeout(700);
    await page.goto("/app/library");
    await expect(page.getByRole("heading", { name: "Prompt Library" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Claude-ready" })).toBeVisible();
    await page.getByRole("button", { name: "Claude-ready" }).click();
    await expect(page.getByRole("list", { name: /1 prompts/ })).toBeVisible();
    await page.getByRole("button", { name: "View" }).click();
    await expect(page.getByLabel("Prompt text")).toContainText("<role>");
    await page.getByRole("button", { name: "Copy", exact: true }).click();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toContain("<role>");
  });

  test("backup, delete everything, restore", async ({ page }) => {
    await makePrompt(page);
    await page.waitForTimeout(700);
    await page.goto("/app/settings");
    const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download backup" }).click()]);
    const path = await dl.path();
    expect(dl.suggestedFilename()).toMatch(/^formiq-backup-.*\.json$/);

    await page.getByRole("button", { name: /Delete all my data/ }).click();
    await page.getByRole("button", { name: "Delete everything" }).click();
    await expect(page.getByText("All local data deleted")).toBeVisible();
    await page.goto("/app/projects");
    await expect(page.getByText("No projects yet")).toBeVisible();

    await page.goto("/app/settings");
    await page.getByLabel("Choose a Formiq backup file").setInputFiles(path);
    await expect(page.getByText(/Found 1 project/)).toBeVisible();
    await page.getByRole("button", { name: "Merge with what I have" }).click();
    await expect(page.getByText(/Restored: 1 added/)).toBeVisible();
    await page.goto("/app/projects");
    await expect(page.getByRole("link", { name: IDEA })).toBeVisible();
  });

  test("a damaged or foreign backup file is rejected without touching data", async ({ page }) => {
    await page.goto("/app/settings");
    await page.getByLabel("Choose a Formiq backup file").setInputFiles({ name: "x.json", mimeType: "application/json", buffer: Buffer.from('{"hello":"world"}') });
    await expect(alertBox(page)).toContainText("not a Formiq backup");
    await page.getByLabel("Choose a Formiq backup file").setInputFiles({ name: "y.json", mimeType: "application/json", buffer: Buffer.from("not json at all") });
    await expect(alertBox(page)).toContainText("not valid JSON");
  });

  test("settings persist: theme and defaults survive a reload; templates start a project", async ({ page }) => {
    await page.goto("/app/settings");
    await page.getByRole("button", { name: "Dark" }).click();
    await expect(page.locator("html")).toHaveClass(/dark/);
    await page.reload();
    await expect(page.locator("html")).toHaveClass(/dark/);
    await page.getByRole("button", { name: "Light" }).click();

    await page.goto("/app/templates");
    await page.getByRole("button", { name: "Save a starting point" }).click();
    await page.locator("#t-title").fill("Weekly update");
    await page.locator("#t-text").fill("Write a short weekly update email for my clients about project progress.");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    const mine = page.locator("section[aria-labelledby=mine-h]");
    await expect(mine.getByText("Weekly update", { exact: true })).toBeVisible();
    await mine.getByRole("link", { name: "Use" }).click();
    await expect(page.getByRole("textbox", { name: /describe what you want/i })).toHaveValue(/weekly update email/);
  });
});
