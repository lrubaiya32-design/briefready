import { expect, test } from "@playwright/test";

test("example request: review, edit an item, copy questions (mock mode)", async ({ page }) => {
  const consoleErrors: string[] = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(msg.text());
  });
  page.on("pageerror", (err) => consoleErrors.push(err.message));

  await page.goto("/");

  await expect(page.getByRole("heading", { name: "BriefReady", level: 1 })).toBeVisible();
  await expect(page.getByText("Demo mode: no AI key set")).toBeVisible();
  await expect(
    page.getByText("Your text is sent to the Google Gemini API to be read. Nothing is stored on our servers."),
  ).toBeVisible();

  // Paste the example and analyse.
  await page.getByLabel("Client request").fill("Build a modern website quickly");
  await page.getByRole("button", { name: "Analyse" }).click();

  await expect(page.getByRole("heading", { name: "Review", level: 2 })).toBeVisible();
  await expect(page.getByText("AI can misread a request. Check the quotes before using this brief.")).toBeVisible();

  const confirmed = page.getByTestId("group-confirmed");
  const unclear = page.getByTestId("group-unclear");
  const missing = page.getByTestId("group-missing");

  await expect(confirmed.getByTestId("review-item")).toHaveCount(1);
  await expect(confirmed).toContainText("website");
  await expect(unclear).toContainText('"modern" is vague');
  await expect(unclear).toContainText('"quickly" is vague');
  for (const label of ["Deadline", "Definition of done", "Pages / screens", "Main features", "Who provides content"]) {
    await expect(missing).toContainText(label);
  }

  // Original request highlights both kinds of phrase.
  const original = page.getByTestId("original-request");
  await expect(original.locator('mark[data-status="confirmed"]')).toContainText("website");
  await expect(original.locator('mark[data-status="unclear"]')).toHaveCount(2);

  // First question is about the go-live date.
  const questions = page.getByTestId("questions").locator("li");
  await expect(questions.first()).toContainText(/go live/i);

  // Edit an item (the first Unclear item).
  await page.getByRole("button", { name: "Edit unclear item 1" }).click();
  const editBox = page.getByLabel("Edit unclear item 1");
  await editBox.fill("Client says modern: needs examples of sites they like");
  await page.getByRole("button", { name: "Save unclear item 1" }).click();
  await expect(unclear).toContainText("Client says modern: needs examples of sites they like");

  // Edit the first question, then copy all questions.
  await page.getByRole("button", { name: "Edit question 1" }).click();
  await page.getByLabel("Edit question 1").fill("What date should the website go live?");
  await page.getByRole("button", { name: "Save question 1" }).click();

  await page.getByRole("button", { name: "Copy questions" }).click();
  await expect(page.getByText("Copied!")).toBeVisible();
  const clip = await page.evaluate(() => navigator.clipboard.readText());
  expect(clip.startsWith("1. What date should the website go live?")).toBe(true);
  expect(clip).toMatch(/\n2\. /);

  // Brief shows only confirmed facts.
  const brief = page.getByTestId("brief");
  await expect(brief).toContainText("website");
  await expect(brief).toContainText("To be confirmed");

  // State survives a reload (localStorage).
  await page.reload();
  await expect(page.getByTestId("group-unclear")).toContainText("Client says modern");

  expect(consoleErrors).toEqual([]);
});

test("input over 5,000 characters is blocked on the client and the server", async ({ page, request }) => {
  await page.goto("/");
  await page.getByLabel("Client request").fill("a".repeat(5001));
  await expect(page.getByText("(too long)")).toBeVisible();
  await expect(page.getByRole("button", { name: "Analyse" })).toBeDisabled();

  const res = await request.post("/api/analyse", {
    data: { text: "a".repeat(5001) },
    headers: { "x-forwarded-for": "203.0.113.9" },
  });
  expect(res.status()).toBe(413);
});

test("works on a phone-sized screen without sideways scrolling", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 740 });
  await page.goto("/");
  await page.getByLabel("Client request").fill("Build a modern website quickly");
  await page.getByRole("button", { name: "Analyse" }).click();
  await expect(page.getByRole("heading", { name: "Review", level: 2 })).toBeVisible();

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);

  // Original request and the review stack vertically on narrow screens.
  const original = await page.getByTestId("original-request").boundingBox();
  const confirmed = await page.getByTestId("group-confirmed").boundingBox();
  expect(original && confirmed && confirmed.y > original.y).toBe(true);
  await page.screenshot({ path: "test-results/mobile.png", fullPage: true });
});
