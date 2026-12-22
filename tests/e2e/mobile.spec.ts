import { devices, expect, test } from "@playwright/test";
import { answerAll, beginQuestions, buildBlueprint, approve, idea, noHorizontalScroll, startProject } from "./helpers";

test.use({ ...devices["Pixel 7"], permissions: ["clipboard-read", "clipboard-write"] });

test.describe("mobile workflow", () => {
  test("navigation is a bottom tab bar and the sidebar is not shown", async ({ page }) => {
    await page.goto("/app");
    const nav = page.getByRole("navigation", { name: "Main" });
    await expect(nav).toBeVisible();
    await expect(nav.getByRole("link")).toHaveCount(5);
    await expect(page.getByRole("complementary", { name: "Primary" })).toBeHidden();
    await expect(idea(page)).toBeVisible();
    await noHorizontalScroll(page);
    // both start buttons fit on the phone screen
    for (const name of ["Just give me the prompt", "Understand my idea"]) {
      const box = await page.getByRole("button", { name }).boundingBox();
      expect(box!.x + box!.width).toBeLessThanOrEqual(page.viewportSize()!.width);
    }
    for (const [name, path] of [["Projects", "/projects"], ["Library", "/library"], ["Templates", "/templates"], ["Settings", "/settings"]] as const) {
      await nav.getByRole("link", { name }).click();
      await page.waitForURL(`**/app${path}`);
      await noHorizontalScroll(page);
    }
  });

  test("full journey works on a phone with sequential discovery views and no sideways scrolling", async ({ page }) => {
    await startProject(page);
    await noHorizontalScroll(page);
    // stage nav fits fully on screen
    const last = await page.getByRole("button", { name: /Prompt/ }).first().boundingBox();
    expect(last!.x + last!.width).toBeLessThanOrEqual(page.viewportSize()!.width + 1);

    await beginQuestions(page);
    await noHorizontalScroll(page);
    // desktop two-panel layout is NOT squeezed in: panels are sequential
    await expect(page.getByRole("complementary", { name: "What I have so far" })).toBeHidden();
    await page.getByLabel("Students or learners").check();
    await page.getByRole("button", { name: "Next" }).click();
    await page.getByRole("group", { name: "Discovery view" }).getByRole("button", { name: /So far \(1\)/ }).click();
    await expect(page.getByRole("complementary", { name: "What I have so far" })).toBeVisible();
    await expect(page.getByText("Students or learners")).toBeVisible();
    await page.getByRole("group", { name: "Discovery view" }).getByRole("button", { name: "Question" }).click();
    await expect(page.getByText(/Question 2 of/)).toBeVisible();

    await answerAll(page);
    await buildBlueprint(page);
    await noHorizontalScroll(page);
    // sticky approve bar sits above the tab bar, not under it
    const approveBtn = page.getByRole("button", { name: /Approve and (re)?generate prompt/ });
    const nav = await page.getByRole("navigation", { name: "Main" }).boundingBox();
    const b = await approveBtn.boundingBox();
    expect(b!.y + b!.height).toBeLessThanOrEqual(nav!.y + 1);
    await approve(page);
    await noHorizontalScroll(page);

    await page.getByRole("button", { name: /Quality \d+/ }).click();
    await expect(page.getByRole("heading", { name: "Instruction quality assessment" })).toBeVisible();
    await page.getByRole("group", { name: "Prompt view" }).getByRole("button", { name: "Prompt" }).click();
    await page.getByRole("button", { name: "Copy prompt" }).click();
    await expect(page.getByRole("button", { name: "Copied" })).toBeVisible();
  });

  test("touch targets for primary controls are comfortably large", async ({ page }) => {
    await startProject(page);
    await beginQuestions(page);
    for (const label of [page.locator("fieldset label").first(), page.getByRole("button", { name: /I don.t know/ }), page.getByRole("button", { name: "Skip", exact: true })]) {
      const box = await label.boundingBox();
      expect(box!.height).toBeGreaterThanOrEqual(28);
    }
    const opt = await page.locator("fieldset label").first().boundingBox();
    expect(opt!.height).toBeGreaterThanOrEqual(44);
  });
});
