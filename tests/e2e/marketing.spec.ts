import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { noHorizontalScroll } from "./helpers";

test.describe("marketing website", () => {
  test("the landing page shows the offer, the sheet and a working action", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Say it loosely.");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Get it exactly.");
    await expect(page.getByText("Example sheet. Every line is marked with where it came from.")).toBeVisible();
    for (const mark of ["You said", "Inferred", "Assumed"]) await expect(page.getByText(mark, { exact: true }).first()).toBeVisible();
    await expect(page.getByRole("textbox", { name: "Describe what you want to achieve" })).toHaveAttribute("placeholder", /It doesn't have to be perfect\./);
  });

  test("one click on the hero starts the project with the idea typed there", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("textbox", { name: "Describe what you want to achieve" }).fill("Plan a launch campaign for our new running shoe");
    await page.getByRole("button", { name: "Understand my idea" }).click();
    // one click is enough: the app starts from the idea you typed instead of asking again
    await page.waitForURL(/\/app\/project\//);
    await expect(page.getByText(/Question 1 of/)).toBeVisible();
    await expect(page.getByText("Plan a launch campaign for our new running shoe").first()).toBeVisible();
  });

  test("navigation: anchors, privacy page, app link and 404", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("link", { name: "How it works" }).first().click();
    await expect(page).toHaveURL(/#how$/);
    await expect(page.getByRole("heading", { name: /From a half-formed thought/ })).toBeVisible();
    await page.getByRole("navigation", { name: "Site" }).getByRole("link", { name: "Privacy" }).click();
    await expect(page.getByRole("heading", { name: "Privacy", level: 1 })).toBeVisible();
    await expect(page.getByText(/never contain your text/i)).toBeVisible();
    await expect(page.getByText(/Mock AI/).first()).toBeVisible();
    await page.getByRole("link", { name: "Download backup" }).click();
    await expect(page).toHaveURL(/\/app\/settings#backup$/);
    await page.goto("/");
    await page.getByRole("navigation", { name: "Site" }).getByRole("link", { name: "Try Formiq" }).click();
    await expect(page).toHaveURL(/\/app$/);
    const res = await page.goto("/definitely-not-a-page");
    expect(res?.status()).toBe(404);
    await expect(page.getByRole("heading", { name: /That page isn.t here/ })).toBeVisible();
  });

  test("FAQ answers open and close, and make no promises the product can't keep", async ({ page }) => {
    await page.goto("/");
    const q = page.getByText("Which AI does it use?");
    await q.click();
    await expect(page.getByText(/labelled .Mock AI. wherever its results appear/)).toBeVisible();
    await q.click();
    await expect(page.getByText(/labelled .Mock AI. wherever its results appear/)).toBeHidden();
    const body = (await page.locator("main").innerText()).toLowerCase();
    for (const banned of ["testimonial", "trusted by", "% faster", "guarantee", "#1"]) expect(body).not.toContain(banned);
  });

  test("the theme toggle switches and remembers dark", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("html")).not.toHaveClass(/dark/);
    await page.getByRole("button", { name: "Switch to the dark theme" }).click();
    await expect(page.locator("html")).toHaveClass(/dark/);
    await page.reload();
    await expect(page.locator("html")).toHaveClass(/dark/);
    await page.getByRole("button", { name: "Switch to the light theme" }).click();
    await expect(page.locator("html")).not.toHaveClass(/dark/);
  });

  test("the header stays pinned while scrolling, and anchors land below it", async ({ page }) => {
    await page.goto("/");
    const header = page.locator("header").first();
    expect((await header.boundingBox())!.y).toBe(0);
    await page.evaluate(() => window.scrollTo(0, 2400));
    await page.waitForTimeout(200);
    const box = (await header.boundingBox())!;
    expect(box.y).toBe(0);
    await expect(header).toBeInViewport();
    expect(await header.evaluate((el) => getComputedStyle(el).position)).toBe("sticky");
    await page.getByRole("link", { name: "FAQ" }).first().click();
    await page.waitForTimeout(600);
    const faqTop = (await page.locator("#faq").boundingBox())!.y;
    expect(faqTop).toBeGreaterThanOrEqual(box.height - 2); // not hidden under the header
  });

  test("sections alternate cream and white, starting cream and ending white before a cream footer", async ({ page }) => {
    await page.goto("/");
    const bgs = await page.locator("main > section").evaluateAll((els) => els.map((e) => getComputedStyle(e).backgroundColor));
    const CREAM = "rgb(252, 250, 243)";
    const WHITE = "rgb(255, 255, 255)";
    expect(bgs.length).toBeGreaterThanOrEqual(7);
    bgs.forEach((c, i) => expect(c, `section ${i}`).toBe(i % 2 === 0 ? CREAM : WHITE));
    expect(bgs.at(-1)).toBe(WHITE);
    expect(await page.locator("footer").evaluate((e) => getComputedStyle(e).backgroundColor)).toBe(CREAM);
  });

  test("the Formiq logo and favicon are served", async ({ page, request }) => {
    await page.goto("/");
    const mark = page.locator("header svg").first();
    await expect(mark).toBeVisible();
    expect(await mark.evaluate((el) => el.querySelectorAll("path").length)).toBe(2);
    for (const [path, type] of [["/icon.svg", "image/svg+xml"], ["/favicon.ico", "image/"], ["/apple-icon.png", "image/png"], ["/opengraph-image.png", "image/png"], ["/formiq-logo.svg", "image/svg+xml"]] as const) {
      const res = await request.get(path);
      expect(res.status(), path).toBe(200);
      expect(res.headers()["content-type"], path).toContain(type);
    }
    const links = await page.locator('link[rel~="icon"], link[rel="apple-touch-icon"]').evaluateAll((els) => els.map((e) => e.getAttribute("href")));
    expect(links.join(" ")).toMatch(/icon/);
  });

  test("privacy: the contents rail stays below the sticky header and its links land correctly", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/privacy");
    const header = (await page.locator("header").first().boundingBox())!;
    await page.evaluate(() => window.scrollTo(0, 600));
    await page.waitForTimeout(400);
    const rail = page.getByRole("navigation", { name: "On this page" });
    const box = (await rail.boundingBox())!;
    expect(box.y, "rail must not slide under the header").toBeGreaterThanOrEqual(header.height);
    await expect(rail).toBeInViewport({ ratio: 1 });
    await rail.getByRole("link", { name: "Your controls" }).click();
    // "Your controls" is the last section, so the page cannot scroll it to the very top; it must be on screen and clear of the header.
    await expect(page.locator("#control")).toBeInViewport();
    await expect.poll(async () => (await page.locator("#control").boundingBox())!.y, { timeout: 4000 }).toBeGreaterThanOrEqual(header.height - 2);
  });

  test("nav anchors scroll smoothly below the header, mark the section, and flash its heading", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/");
    const header = (await page.locator("header").first().boundingBox())!;
    expect(await page.evaluate(() => getComputedStyle(document.documentElement).scrollBehavior)).toBe("smooth");
    await page.getByRole("navigation", { name: "Site" }).getByRole("link", { name: "How it works" }).click();
    await expect(page).toHaveURL(/#how$/);
    await expect.poll(async () => (await page.locator("#how").boundingBox())!.y, { timeout: 4000 }).toBeGreaterThanOrEqual(header.height - 2);
    await expect.poll(async () => (await page.locator("#how").boundingBox())!.y).toBeLessThan(120);
    await expect(page.locator("#how-h")).toHaveClass(/anchor-flash/);
    await expect(page.getByRole("navigation", { name: "Site" }).getByRole("link", { name: "How it works" })).toHaveAttribute("aria-current", "location");
    await page.getByRole("navigation", { name: "Site" }).getByRole("link", { name: "FAQ" }).click();
    await expect.poll(async () => (await page.locator("#faq").boundingBox())!.y, { timeout: 4000 }).toBeLessThan(120);
    await expect(page.getByRole("navigation", { name: "Site" }).getByRole("link", { name: "FAQ" })).toHaveAttribute("aria-current", "location");
  });

  test("sections below the fold ease in once; reduced motion never hides anything", async ({ page, browser }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/");
    const faq = page.locator("#faq [data-reveal]").first();
    await expect(faq).toHaveAttribute("data-reveal", "hidden");
    await page.locator("#faq").scrollIntoViewIfNeeded();
    await expect(faq).toHaveAttribute("data-reveal", "shown");
    await expect(faq).toHaveCSS("opacity", "1");
    const ctx = await browser.newContext({ reducedMotion: "reduce", viewport: { width: 1440, height: 900 } });
    const rm = await ctx.newPage();
    await rm.goto("http://localhost:3100/");
    await rm.waitForTimeout(500);
    expect(await rm.locator("[data-reveal]").count()).toBe(0);
    expect(await rm.evaluate(() => getComputedStyle(document.documentElement).scrollBehavior)).toBe("auto");
    await ctx.close();
  });

  test("the footer line is centred on every page that has a footer", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    for (const path of ["/", "/privacy", "/definitely-not-a-page"]) {
      await page.goto(path);
      const line = page.getByText("Formiq V1.0. No accounts, no analytics, no ads.");
      expect(await line.evaluate((e) => getComputedStyle(e).textAlign), path).toBe("center");
      const box = (await line.boundingBox())!;
      expect(Math.abs(box.x + box.width / 2 - 720), path).toBeLessThanOrEqual(2);
    }
  });

  test("security headers are present", async ({ request }) => {
    const res = await request.get("/");
    expect(res.headers()["content-security-policy"]).toContain("default-src 'self'");
    expect(res.headers()["x-content-type-options"]).toBe("nosniff");
  });
});

test.describe("marketing website on a phone", () => {
  test.use({ viewport: { width: 393, height: 851 }, hasTouch: true, isMobile: true });
  test("fits the screen, keeps the action reachable and avoids sideways scroll", async ({ page }) => {
    for (const path of ["/", "/privacy"]) {
      await page.goto(path);
      await noHorizontalScroll(page);
    }
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByRole("button", { name: "Understand my idea" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Try Formiq" }).first()).toBeVisible();
    const h1 = await page.getByRole("heading", { level: 1 }).boundingBox();
    expect(h1!.x + h1!.width).toBeLessThanOrEqual(page.viewportSize()!.width);
  });
});

for (const theme of ["light", "dark"] as const) {
  test(`axe: landing and privacy pass WCAG 2.2 AA in the ${theme} theme`, async ({ page }) => {
    await page.addInitScript((t) => localStorage.setItem("formiq-theme", t), theme);
    for (const path of ["/", "/privacy", "/definitely-not-a-page"]) {
      await page.goto(path);
      await page.waitForLoadState("networkidle");
      await page.waitForTimeout(1500); // let the hero sheet finish its one-time entrance
      const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
      expect(r.violations.map((v) => `${v.id}: ${v.nodes.slice(0, 2).map((n) => n.target.join(" ")).join(" | ")}`), path).toEqual([]);
    }
  });
}

test.describe("marketing on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  for (const path of ["/", "/privacy"]) {
    test(`${path} fits the screen with no sideways scroll`, async ({ page }) => {
      await page.goto(path);
      await page.waitForLoadState("networkidle");
      const w = await page.evaluate(() => ({ doc: document.documentElement.scrollWidth, inner: window.innerWidth, client: document.documentElement.clientWidth }));
      expect(w.doc).toBeLessThanOrEqual(w.client + 1);
      expect(w.inner).toBeLessThanOrEqual(w.client + 1); // a wide page makes mobile browsers zoom out
    });
  }
});
