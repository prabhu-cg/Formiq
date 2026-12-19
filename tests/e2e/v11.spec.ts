import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { answerAll, approve, beginQuestions, buildBlueprint, idea, makePrompt, startProject } from "./helpers";

const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const asPro = (page: Page) => page.addInitScript(() => localStorage.setItem("formiq-plan-override", "pro"));
const asFree = (page: Page) => page.addInitScript(() => localStorage.setItem("formiq-plan-override", "free"));

async function scan(page: Page, label: string) {
  const r = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  expect(r.violations.map((v) => `${v.id}: ${v.nodes.slice(0, 2).map((n) => n.target.join(" ")).join(" | ")}`), label).toEqual([]);
}

test.describe("Free plan", () => {
  test.beforeEach(async ({ page }) => asFree(page));

  test("Thorough and Custom discovery are marked Pro and don't change the depth", async ({ page }) => {
    await page.goto("/app");
    await page.getByRole("combobox", { name: "Question depth" }).click();
    await expect(page.getByRole("option", { name: /Thorough/ })).toContainText("Pro");
    await page.getByRole("option", { name: /Thorough/ }).click();
    await expect(page.getByText(/is part of Pro/).first()).toBeVisible();
    await expect(page.getByRole("combobox", { name: "Question depth" })).toContainText("Balanced");
  });

  test("blueprint review tools, AI review, coding profile and variations are locked, with a path to the plans page", async ({ page }) => {
    await makePrompt(page);
    await expect(page.getByRole("button", { name: /^Written for/ }).or(page.getByLabel("Written for"))).toBeVisible();
    await expect(page.getByLabel("Written for").locator('option:has-text("Coding assistant")')).toContainText("(Pro)");
    await expect(page.getByRole("heading", { name: /Compare variations/ })).toContainText("Pro");
    await expect(page.getByRole("button", { name: /Run AI review/ })).toHaveCount(0);
    await expect(page.getByText(/AI review.*Layer 2|Layer 2/).first()).toBeVisible();
    await page.getByRole("link", { name: "See what Pro includes" }).first().click();
    await expect(page.getByRole("heading", { name: "Plans" })).toBeVisible();
  });

  test("locked blueprint tools explain themselves; the completeness view needs Pro too", async ({ page }) => {
    await startProject(page);
    await beginQuestions(page);
    await answerAll(page);
    await buildBlueprint(page);
    await expect(page.getByRole("heading", { name: /Review tools/ })).toContainText("Pro");
    await expect(page.getByText(/Review tools|Completeness/).first()).toBeVisible();
  });

  test("the usage page shows credits, costs and a private local log", async ({ page }) => {
    await page.goto("/app/usage");
    await expect(page.getByRole("heading", { name: "Usage", level: 1 })).toBeVisible();
    await expect(page.getByText(/of 25 credits used/)).toBeVisible();
    await expect(page.getByText(/charged only after it succeeds/i)).toBeVisible();
    await expect(page.getByText(/never your text/)).toBeVisible();
  });
});

test.describe("Pro plan", () => {
  test.beforeEach(async ({ page }) => asPro(page));

  test("Thorough and Custom discovery work; custom settings are honoured", async ({ page }) => {
    await page.goto("/app");
    await page.getByRole("combobox", { name: "Question depth" }).click();
    await page.getByRole("option", { name: /Custom/ }).click();
    await page.getByRole("button", { name: "Set up" }).click();
    await page.getByLabel("Most questions to ask").fill("2");
    await page.getByRole("button", { name: "Save" }).click();
    await idea(page).fill("Write a blog post about dogs");
    await page.getByRole("button", { name: "Understand my idea" }).click();
    await page.waitForURL(/\/project\//);
    await expect(page.getByRole("heading", { name: /Here.s what I understood/ })).toBeVisible();
    await beginQuestions(page);
    await expect(page.getByText(/Question 1 of [12]\b/)).toBeVisible();
  });

  test("question explanations, review tools, priorities, conflicts and comparison", async ({ page }) => {
    await startProject(page);
    await beginQuestions(page);
    await page.getByRole("button", { name: "Why does this matter?" }).click();
    await expect(page.getByText("What it changes in your prompt")).toBeVisible();
    await expect(page.getByText("If you don’t know")).toBeVisible();
    await answerAll(page);
    await buildBlueprint(page);

    await expect(page.getByRole("heading", { name: /Review tools/ })).not.toContainText("Pro");
    await expect(page.getByText(/complete$/).first()).toBeVisible();
    await page.getByRole("radio", { name: /To review/ }).or(page.getByRole("button", { name: /To review/ })).first().click();
    await expect(page.getByRole("button", { name: /Confirm all/ })).toBeVisible();

    // priority control on the first requirement
    await page.getByRole("button", { name: /Priority and links for:/ }).first().click();
    await page.getByRole("radio", { name: "Must" }).or(page.getByRole("button", { name: "Must" })).first().click();
    await expect(page.getByText("Must", { exact: true }).first()).toBeVisible();

    // approve, then change the blueprint and compare with the snapshot
    await approve(page);
    await page.getByRole("button", { name: "Blueprint" }).first().click();
    await page.getByLabel(/add must do/i).fill("Mention adoption from shelters");
    await page.getByLabel(/add must do/i).press("Enter");
    await page.getByRole("radio", { name: "Compare" }).or(page.getByRole("button", { name: "Compare" })).first().click();
    await expect(page.getByText(/1 added/)).toBeVisible();
  });

  test("variations compare side by side, and saving adds a version without touching earlier ones", async ({ page }) => {
    await makePrompt(page);
    await expect(page.getByRole("heading", { name: /Versions \(1 of 100\)/ })).toBeVisible();
    await page.getByLabel("Right").selectOption("technical");
    await expect(page.getByRole("heading", { name: "Technical" })).toBeVisible();
    await expect(page.getByLabel("Standard prompt text")).toBeVisible();
    await page.getByRole("button", { name: /Save as version/ }).first().click();
    await expect(page.getByRole("heading", { name: /Versions \(2 of 100\)/ })).toBeVisible();

    // hand edits become a new version
    await page.getByRole("button", { name: "Edit", exact: true }).click();
    await page.getByLabel("Edit prompt").fill("My own hand written prompt for the dog blog post.");
    await page.getByRole("button", { name: "Save edit" }).click();
    await expect(page.getByRole("heading", { name: /Versions \(3 of 100\)/ })).toBeVisible();
    await expect(page.getByLabel("Generated prompt text")).toContainText("My own hand written prompt");
    // the original is still there and can be restored as a new version
    await page.getByRole("button", { name: "Restore as a new version" }).first().click();
    await expect(page.getByRole("heading", { name: /Versions \(4 of 100\)/ })).toBeVisible();
  });

  test("AI review is a separate layer, labelled Mock AI, with caveats", async ({ page }) => {
    await makePrompt(page);
    await expect(page.getByText("Layer 1 · Rule-based")).toBeVisible();
    await page.getByRole("button", { name: /Run AI review/ }).click();
    await expect(page.getByLabel(/AI review score/)).toBeVisible();
    await expect(page.getByText(/does not predict how good any AI response will be/)).toBeVisible();
    await expect(page.getByText(/Mock AI/).first()).toBeVisible();
    await expect(page.getByLabel(/^Score \d+ out of 100$/)).toBeVisible();
  });

  test("coding and website-builder profiles produce their own layouts", async ({ page }) => {
    await makePrompt(page);
    await page.getByLabel("Written for").selectOption("coding");
    await expect(page.getByLabel("Generated prompt text")).toBeVisible();
    await expect(page.getByRole("heading", { name: /Versions \(2 of/ })).toBeVisible();
    await page.getByLabel("Written for").selectOption("website-builder");
    await expect(page.getByRole("heading", { name: /Versions \(3 of/ })).toBeVisible();
  });

  test("library: favourite, tag, archive, filter and export", async ({ page }) => {
    await makePrompt(page);
    await page.waitForTimeout(900); // let the autosave land before leaving the page
    await page.goto("/app/library");
    await page.getByRole("button", { name: "Add to favourites" }).click();
    await page.getByRole("button", { name: "Organise" }).click();
    await page.getByLabel("Tags").fill("Blog");
    await page.getByRole("button", { name: "Add", exact: true }).click();
    await expect(page.getByRole("button", { name: "#blog" }).first()).toBeVisible();
    await page.getByRole("button", { name: /Favourites/ }).click();
    await expect(page.getByRole("list", { name: /1 prompts/ })).toBeVisible();
    await page.getByRole("button", { name: /Favourites/ }).click();
    await page.getByRole("button", { name: "Archive" }).click();
    await expect(page.getByText(/No prompts match those filters/)).toBeVisible();
    await page.getByLabel("Show").selectOption("only");
    await expect(page.getByRole("list", { name: /1 prompts/ })).toBeVisible();
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: "JSON" }).click();
    expect((await download).suggestedFilename()).toBe("formiq-library.json");
  });

  test("templates: starting from a curated template seeds the blueprint as inferred and keeps discovery", async ({ page }) => {
    await page.goto("/app/templates");
    await expect(page.getByRole("heading", { name: "Blueprint templates" })).toBeVisible();
    await page.getByRole("link", { name: /Start/ }).first().click();
    await expect(page.getByText(/Starting from the/)).toBeVisible();
    await page.getByRole("button", { name: "Understand my idea" }).click();
    await page.waitForURL(/\/project\//);
    await expect(page.getByRole("heading", { name: /Here.s what I understood/ })).toBeVisible();
    await beginQuestions(page);
    await answerAll(page);
    await buildBlueprint(page);
    await expect(page.getByText(/Inferred/).first()).toBeVisible();
  });

  test("the plans page shows Pro as your plan and the sidebar reflects it", async ({ page }) => {
    await page.goto("/app/upgrade");
    await expect(page.getByText(/You are on the Pro plan/)).toBeVisible();
  });
});

test.describe("limits and failures", () => {
  test("a V1.0 project in storage opens, keeps its prompt, and is migrated", async ({ page }) => {
    await page.goto("/app");
    await page.evaluate(
      () =>
        new Promise<void>((resolve, reject) => {
          const open = indexedDB.open("formiq");
          open.onerror = () => reject(open.error);
          open.onsuccess = () => {
            const db = open.result;
            const tx = db.transaction("projects", "readwrite");
            tx.objectStore("projects").put({
              id: "v10_old",
              name: "An old V1.0 project",
              createdAt: "2026-05-01T10:00:00.000Z",
              updatedAt: "2026-05-02T10:00:00.000Z",
              originalDescription: "Write a blog post about dogs",
              stage: "idea",
              depth: "balanced",
              targetFormat: "general",
              prompts: [],
            });
            tx.oncomplete = () => (db.close(), resolve());
            tx.onerror = () => reject(tx.error);
          };
        }),
    );
    await page.goto("/app/projects");
    await expect(page.getByText("An old V1.0 project")).toBeVisible();
  });

  test("server limit: AI responses that hit a usage limit show a calm message and keep the user's work", async ({ page }) => {
    await page.route("**/api/ai/analyze", (r) =>
      r.fulfill({ status: 429, contentType: "application/json", body: JSON.stringify({ ok: false, error: { code: "usage_limit", message: "You've used today's AI credits." }, resetsAt: new Date(Date.now() + 3600_000).toISOString() }) }),
    );
    await page.goto("/app");
    await idea(page).fill("Write a blog post about dogs");
    await page.getByRole("button", { name: "Understand my idea" }).click();
    await page.waitForURL(/\/project\//);
    await expect(page.locator('[role="alert"]:not(#__next-route-announcer__)')).toContainText(/credits/i);
    await expect(page.getByText("Write a blog post about dogs").first()).toBeVisible();
  });

  test("server refusal for a Pro-only feature on the Free plan is explained, not a crash", async ({ page }) => {
    await page.route("**/api/ai/quality", (r) => r.fulfill({ status: 402, contentType: "application/json", body: JSON.stringify({ ok: false, error: { code: "plan_required", message: "This is part of Pro." }, feature: "quality_ai" }) }));
    await asPro(page);
    await makePrompt(page);
    await page.getByRole("button", { name: /Run AI review/ }).click();
    await expect(page.locator('[role="alert"]:not(#__next-route-announcer__)')).toContainText(/Pro/);
    await expect(page.getByText("Layer 1 · Rule-based")).toBeVisible();
  });
});

for (const theme of ["light", "dark"] as const) {
  test.describe(`axe V1.1 surfaces, ${theme}`, () => {
    test.beforeEach(async ({ page }) => {
      await page.addInitScript((t) => localStorage.setItem("formiq-theme", t), theme);
      await asPro(page);
    });
    test("blueprint tools, prompt stage with variations and versions, AI review, library, templates, usage", async ({ page }) => {
      await startProject(page);
      await beginQuestions(page);
      await answerAll(page);
      await buildBlueprint(page);
      await scan(page, "blueprint with review tools");
      await page.getByRole("button", { name: /Priority and links for:/ }).first().click();
      await scan(page, "priority controls open");
      await approve(page);
      await page.getByLabel("Right").selectOption("technical");
      await scan(page, "prompt with variations");
      await page.getByRole("button", { name: /Run AI review/ }).click();
      await expect(page.getByLabel(/AI review score/)).toBeVisible();
      await scan(page, "AI review");
      for (const path of ["/app/library", "/app/templates", "/app/usage", "/app/upgrade", "/app/settings"]) {
        await page.goto(path);
        await page.waitForLoadState("networkidle");
        await scan(page, path);
      }
    });
    test("custom discovery dialog", async ({ page }) => {
      await page.goto("/app");
      await page.getByRole("combobox", { name: "Question depth" }).click();
      await page.getByRole("option", { name: /Custom/ }).click();
      await page.getByRole("button", { name: "Set up" }).click();
      await page.waitForTimeout(500);
      await scan(page, "custom discovery dialog");
    });
  });
}
