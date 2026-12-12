import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

/** Run axe (WCAG 2.1 A and AA rules) and list any violation with its elements. */
async function axe(page: Page, what: string) {
  const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "best-practice"]).analyze();
  const problems = r.violations.map((v) => `${what}: ${v.id} (${v.impact}) ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`);
  expect(problems).toEqual([]);
}

async function ready(page: Page) {
  await expect(page.locator("[data-ready=true]")).toBeVisible();
}

test("no axe violations: start page, results (demo), print view, answer page", async ({ page }) => {
  await page.goto("/");
  await ready(page);
  await axe(page, "start");

  await page.getByRole("button", { name: "Try a demo" }).click();
  await expect(page.getByTestId("sample-banner")).toBeVisible();
  await page.getByTestId("blockers").getByText("What stops it being ready").click();
  await page.getByRole("button", { name: "Make answer link" }).click();
  await axe(page, "results");

  await page.getByTestId("sample-banner").getByRole("button", { name: "Hindi message" }).click();
  await expect(page.getByTestId("group-confirmed")).toContainText("₹20,000");
  await axe(page, "results (Hindi)");

  await page.goto("/print");
  await expect(page.getByTestId("print-brief")).toBeVisible();
  await axe(page, "print");

  await page.goto("/");
  await ready(page);
  await page.getByRole("button", { name: "Make answer link" }).click();
  const link = await page.getByLabel("Answer link for your client").inputValue();
  await page.goto(link);
  // The open brief is the Hindi sample, so the client's page is in Hindi.
  await expect(page.getByRole("heading", { level: 1 })).toContainText(/[ऀ-ॿ]/);
  await axe(page, "answer");
});

test("works by keyboard alone: analyse, open a tooltip, jump to a blocker, copy questions", async ({ page }) => {
  await page.goto("/");
  await ready(page);
  // Skip link first.
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Skip to main content" })).toBeFocused();

  await page.getByLabel("Client request").focus();
  await page.keyboard.type("Build a modern website quickly");
  // Tab to Analyse: past the file upload.
  for (let i = 0; i < 10; i++) {
    await page.keyboard.press("Tab");
    if (await page.getByRole("button", { name: "Analyse", exact: true }).evaluate((el) => el === document.activeElement)) break;
  }
  await expect(page.getByRole("button", { name: "Analyse", exact: true })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "Review", level: 2 })).toBeFocused();

  // Every interactive element shows a visible focus outline.
  const noOutline = await page.evaluate(async () => {
    const els = Array.from(document.querySelectorAll<HTMLElement>("button, a[href], input, select, textarea, summary"));
    const bad: string[] = [];
    for (const el of els.slice(0, 60)) {
      if (el.offsetParent === null) continue;
      el.focus();
      const s = getComputedStyle(el);
      const visible = (s.outlineStyle !== "none" && parseFloat(s.outlineWidth) > 0) || s.boxShadow !== "none";
      if (document.activeElement === el && !visible && el.matches(":focus-visible")) bad.push(el.outerHTML.slice(0, 80));
    }
    return bad;
  });
  expect(noOutline).toEqual([]);

  const summary = page.getByText("What stops it being ready");
  await summary.focus();
  await page.keyboard.press("Enter");
  const show = page.getByRole("button", { name: "Show missing item: Deadline" });
  await show.focus();
  await page.keyboard.press("Enter");
  await expect(page.locator(":focus")).toContainText("Deadline");

  await page.getByRole("button", { name: "Copy questions" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByText("Copied!")).toBeVisible();
});

test("main journey at 360px: no sideways scrolling, controls big enough to tap", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto("/");
  await ready(page);
  const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(await overflow()).toBeLessThanOrEqual(0);
  await page.getByLabel("Client request").fill("Build a modern website quickly");
  await page.getByRole("button", { name: "Analyse", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Review", level: 2 })).toBeVisible();
  expect(await overflow()).toBeLessThanOrEqual(0);
  await page.getByRole("button", { name: "Make answer link" }).click();
  await page.getByTestId("send-message").getByRole("button", { name: "Copy for WhatsApp" }).click();
  await expect(page.getByText("Copied! Paste it into WhatsApp.")).toBeVisible();
  await page.getByRole("link", { name: "Open print view" }).click();
  await expect(page.getByTestId("print-brief")).toBeVisible();
  expect(await overflow()).toBeLessThanOrEqual(0);
  await page.goBack();
  await ready(page);
  await page.getByRole("button", { name: "Start a new brief" }).click();
  await page.getByRole("button", { name: "Try a demo" }).click();
  await expect(page.getByTestId("sample-banner")).toBeVisible();
  expect(await overflow()).toBeLessThanOrEqual(0);
  // WCAG 2.2 target size (minimum 24×24 px) for every visible button and link.
  const small = await page.evaluate(() =>
    Array.from(document.querySelectorAll<HTMLElement>("button, a[href]"))
      .filter((el) => el.offsetParent !== null && !el.classList.contains("sr-only")) // the skip link is off-screen until focused
      .map((el) => ({ el, r: el.getBoundingClientRect() }))
      .filter(({ r }) => r.width < 24 || r.height < 24)
      .map(({ el, r }) => `${el.textContent?.trim().slice(0, 30)} ${Math.round(r.width)}x${Math.round(r.height)}`),
  );
  expect(small).toEqual([]);
  await page.screenshot({ path: "test-results/m360-demo.png", fullPage: true });
});
