import { expect, test, type Page } from "@playwright/test";

function trackConsole(page: Page) {
  const errors: string[] = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text());
  });
  page.on("pageerror", (err) => errors.push(err.message));
  return errors;
}

async function ready(page: Page) {
  await expect(page.locator("[data-ready=true]")).toBeVisible();
}

async function analyse(page: Page, text: string) {
  await page.getByLabel("Client request").fill(text);
  await page.getByRole("button", { name: "Analyse", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Review", level: 2 })).toBeVisible();
}

/** The Windows clipboard turns "\n" into "\r\n"; compare with plain newlines. */
const readClipboard = async (page: Page) =>
  (await page.evaluate(() => navigator.clipboard.readText())).replace(/\r\n/g, "\n");

const briefKeys = (page: Page) =>
  page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("briefready:")));

test("My briefs: saved across refresh; rename, search, duplicate, open, delete", async ({ page }) => {
  const errors = trackConsole(page);
  await page.goto("/");
  await ready(page);
  const panel = page.getByTestId("my-briefs");
  await expect(panel).toContainText("No saved briefs yet");

  await analyse(page, "Build a modern website quickly");
  await page.getByRole("button", { name: "Start a new brief" }).click();
  await analyse(page, "Need a logo for my tea shop. I want 3 revisions.");

  await page.reload();
  await ready(page);
  const entries = panel.getByTestId("brief-entry");
  await expect(entries).toHaveCount(2);
  await expect(entries.first()).toContainText("(open now)");
  await expect(entries.first()).toContainText("Design");
  await expect(entries.nth(1)).toContainText("Build a modern website quickly");
  await expect(entries.nth(1)).toContainText("Not ready to build");

  // Rename the website brief.
  await panel.getByRole("button", { name: "Rename Build a modern website quickly" }).click();
  await panel.getByLabel("New name for Build a modern website quickly").fill("Bakery site");
  await panel.getByRole("button", { name: "Save name" }).click();
  await expect(panel).toContainText("Bakery site");

  // Search.
  await panel.getByLabel("Search my briefs").fill("tea");
  await expect(entries).toHaveCount(1);
  await panel.getByLabel("Search my briefs").fill("zzz");
  await expect(panel).toContainText("No briefs match");
  await panel.getByLabel("Search my briefs").fill("");

  // Duplicate, then open the copy.
  await panel.getByRole("button", { name: "Duplicate Bakery site" }).click();
  await expect(entries).toHaveCount(3);
  await panel.getByRole("button", { name: "Open Copy of Bakery site" }).click();
  await expect(page.getByLabel("Client request")).toHaveValue("Build a modern website quickly");
  await expect(page.getByTestId("group-unclear")).toContainText('"modern" is vague');
  await expect(entries.first()).toContainText("Copy of Bakery site");

  // Delete asks first; "Keep it" keeps it.
  await panel.getByRole("button", { name: "Delete Bakery site", exact: true }).click();
  await panel.getByRole("button", { name: "Keep it" }).click();
  await expect(entries).toHaveCount(3);
  await panel.getByRole("button", { name: "Delete Bakery site", exact: true }).click();
  await panel.getByRole("button", { name: "Yes, delete" }).click();
  await expect(entries).toHaveCount(2);

  // Deleting the open brief closes it.
  await panel.getByRole("button", { name: "Delete Copy of Bakery site" }).click();
  await panel.getByRole("button", { name: "Yes, delete" }).click();
  await expect(page.getByTestId("results")).toHaveCount(0);
  await expect(entries).toHaveCount(1);

  await page.reload();
  await ready(page);
  await expect(entries).toHaveCount(1);
  expect(errors).toEqual([]);
});

test("Delete all my data clears everything BriefReady saved", async ({ page }) => {
  await page.goto("/");
  await ready(page);
  await analyse(page, "Build a modern website quickly");
  await page.evaluate(() => localStorage.setItem("briefready:v1:answers:abc", "{}"));
  await page.evaluate(() => localStorage.setItem("other-site", "keep"));
  expect((await briefKeys(page)).length).toBeGreaterThan(1);

  const panel = page.getByTestId("my-briefs");
  await panel.getByRole("button", { name: "Delete all my data" }).click();
  await panel.getByRole("button", { name: "Keep my data" }).click();
  await expect(panel.getByTestId("brief-entry")).toHaveCount(1);
  await panel.getByRole("button", { name: "Delete all my data" }).click();
  await panel.getByRole("button", { name: "Yes, delete everything" }).click();

  await expect(page.getByText("All BriefReady data was deleted from this browser.")).toBeVisible();
  await expect(page.getByTestId("results")).toHaveCount(0);
  await expect(page.getByLabel("Client request")).toHaveValue("");
  expect(await briefKeys(page)).toEqual([]);
  expect(await page.evaluate(() => localStorage.getItem("other-site"))).toBe("keep");

  await page.reload();
  await ready(page);
  await expect(page.getByTestId("my-briefs")).toContainText("No saved briefs yet");
  expect(await briefKeys(page)).toEqual([]);
});

test("broken saved briefs are skipped with a note; full storage is reported", async ({ page }) => {
  await page.goto("/");
  await ready(page);
  await page.evaluate(() => localStorage.setItem("briefready:v1:briefs", "[{\"id\":\"x\"}]"));
  await page.reload();
  await ready(page);
  await expect(page.getByText("Some saved briefs could not be read and were skipped.")).toBeVisible();

  // Simulate a full browser storage.
  await page.evaluate(() => {
    Storage.prototype.setItem = function () {
      throw new DOMException("full", "QuotaExceededError");
    };
  });
  await analyse(page, "Build a modern website quickly");
  await expect(page.getByText("Browser storage is full")).toBeVisible();
});

test("Try a demo: instant sample results in English, Hindi, Bengali and a screenshot, with no AI call", async ({ page }) => {
  const errors = trackConsole(page);
  let apiCalls = 0;
  page.on("request", (r) => {
    if (r.url().includes("/api/")) apiCalls++;
  });
  await page.goto("/");
  await ready(page);
  await page.getByRole("button", { name: "Try a demo" }).click();

  const banner = page.getByTestId("sample-banner");
  await expect(banner).toContainText("Sample result — paste your own request to analyse it live");
  await expect(page.getByRole("heading", { name: "Review", level: 2 })).toBeFocused();
  await expect(page.getByTestId("group-confirmed")).toContainText("£1,500");
  await expect(page.getByTestId("group-unclear")).toContainText('"clean"');
  await expect(page.getByTestId("brief")).toContainText("To be confirmed");

  await banner.getByRole("button", { name: "Hindi message" }).click();
  await expect(page.getByTestId("group-confirmed")).toContainText("₹20,000");
  await expect(page.getByTestId("questions")).toContainText(/[ऀ-ॿ]/);

  await banner.getByRole("button", { name: "Bengali message" }).click();
  await expect(page.getByTestId("group-confirmed")).toContainText("১৫০০০ টাকা");
  await expect(page.getByTestId("questions")).toContainText(/[ঀ-৿]/);

  await banner.getByRole("button", { name: "Chat screenshot" }).click();
  const img = page.getByRole("img", { name: /Chat screenshot from Priya/ });
  await expect(img).toBeVisible();
  await img.scrollIntoViewIfNeeded();
  await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.naturalWidth)).toBeGreaterThan(0);
  await expect(page.getByTestId("group-confirmed")).toContainText("$800");

  // Samples are not saved as the user's own briefs, and nothing called the server.
  await expect(page.getByTestId("my-briefs")).toContainText("No saved briefs yet");
  expect(apiCalls).toBe(0);

  // "Paste your own request" starts fresh; a real analysis is not a sample.
  await banner.getByRole("button", { name: "Paste your own request" }).click();
  await expect(page.getByLabel("Client request")).toBeFocused();
  await analyse(page, "Build a modern website quickly");
  await expect(page.getByTestId("sample-banner")).toHaveCount(0);
  await expect(page.getByTestId("my-briefs").getByTestId("brief-entry")).toHaveCount(1);
  expect(errors).toEqual([]);
});

test("waiting: real steps, Cancel stops the analysis safely and keeps the open brief", async ({ page }) => {
  const errors = trackConsole(page);
  await page.goto("/");
  await ready(page);
  await analyse(page, "Build a modern website quickly");

  await page.route("/api/analyse", async (route) => {
    await new Promise((r) => setTimeout(r, 4000));
    await route.continue().catch(() => {});
  });
  await page.getByLabel("Client request").fill("Need a logo for my tea shop");
  await page.getByRole("button", { name: "Analyse", exact: true }).click();
  const progress = page.getByTestId("progress");
  await expect(progress).toContainText("Reading the request");
  await expect(progress).toContainText("Checking every quote");
  await expect(progress).toContainText("Finding gaps");
  await expect(progress).toContainText("Writing questions");
  await expect(progress).toContainText("This can take up to a minute");
  await progress.getByRole("button", { name: "Cancel" }).click();

  await expect(page.getByText("Cancelled. Nothing was changed.")).toBeVisible();
  await expect(page.getByTestId("progress")).toHaveCount(0);
  await expect(page.getByTestId("group-unclear")).toContainText('"modern" is vague'); // old brief untouched
  await expect(page.getByRole("button", { name: "Analyse", exact: true })).toBeEnabled();
  await page.unroute("/api/analyse");

  // A refresh after a cancel offers no "did not finish".
  await page.reload();
  await ready(page);
  await expect(page.getByText("did not finish")).toHaveCount(0);

  // And the next analysis works, showing its result.
  await page.getByRole("button", { name: "Analyse", exact: true }).click();
  await expect(page.getByLabel("Project type")).toHaveValue("design");
  expect(errors.filter((e) => !e.includes("Failed to load resource"))).toEqual([]);
});

test("print view and Download PDF: a clean brief, also in Hindi", async ({ page }) => {
  const errors = trackConsole(page);
  await page.goto("/");
  await ready(page);
  await analyse(page, "Build a modern website quickly");

  // Download PDF prints only the clean brief: the app itself is hidden on paper.
  await expect(page.getByRole("button", { name: "Download PDF" })).toBeVisible();
  await page.emulateMedia({ media: "print" });
  await expect(page.getByTestId("print-brief")).toBeVisible();
  await expect(page.getByLabel("Client request")).toBeHidden();
  const pdf = await page.pdf({ format: "A4" });
  expect(pdf.byteLength).toBeGreaterThan(10_000);
  await page.emulateMedia({ media: "screen" });
  await expect(page.getByTestId("print-brief")).toBeHidden();

  // The print view page.
  await page.getByRole("link", { name: "Open print view" }).click();
  await expect(page).toHaveURL(/\/print$/);
  const brief = page.getByTestId("print-brief");
  await expect(brief.getByRole("heading", { level: 1 })).toHaveText("Build a modern website quickly");
  for (const h of ["Brief", "Confirmed (1)", "To be confirmed", "Open questions for the client", "Checklist"]) {
    await expect(brief.getByRole("heading", { name: h })).toBeVisible();
  }
  await expect(brief).toContainText("client wrote: website"); // <q> adds the quote marks
  await expect(brief).toContainText("To be confirmed");
  await expect(page.getByRole("button", { name: "Download PDF" })).toBeVisible();

  // Hindi.
  await page.getByRole("link", { name: "Back to BriefReady" }).click();
  await ready(page);
  await page.getByRole("button", { name: "Start a new brief" }).click();
  await page.getByRole("button", { name: "Try a demo" }).click();
  await page.getByTestId("sample-banner").getByRole("button", { name: "Hindi message" }).click();
  await expect(page.getByTestId("group-confirmed")).toContainText("₹20,000");
  await page.goto("/print");
  await expect(page.getByTestId("print-brief")).toContainText("₹20,000");
  await expect(page.getByTestId("print-brief").locator("ol")).toContainText(/[ऀ-ॿ]/);
  const width = await page.getByTestId("print-brief").locator("ol li").first().evaluate((el) => el.getBoundingClientRect().width);
  expect(width).toBeGreaterThan(100);
  await page.emulateMedia({ media: "print" });
  await expect(page.getByRole("button", { name: "Download PDF" })).toBeHidden();
  expect((await page.pdf({ format: "A4" })).byteLength).toBeGreaterThan(10_000);

  // Nothing open: a clear message.
  await page.emulateMedia({ media: "screen" });
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expect(page.getByRole("heading", { name: "No brief to print" })).toBeVisible();
  expect(errors).toEqual([]);
});

test("Copy for WhatsApp and Copy for email: polite numbered messages with the answer link", async ({ page }) => {
  await page.goto("/");
  await ready(page);
  await analyse(page, "Build a modern website quickly");
  const send = page.getByTestId("send-message");

  // Before a link exists: no link in the message.
  await send.getByRole("button", { name: "Copy for WhatsApp" }).click();
  await expect(send.getByText("Copied! Paste it into WhatsApp.")).toBeVisible();
  let clip = await readClipboard(page);
  expect(clip.startsWith("Hi! 👋 Thank you for your message about")).toBe(true);
  expect(clip).toMatch(/\n1\. .+\n2\. /);
  expect(clip).not.toContain("http");
  expect(clip.endsWith("Thank you!")).toBe(true);

  // A link with the automatic name: the message says "your project", not the client's first line.
  await page.getByRole("button", { name: "Make answer link" }).click();
  const autoLink = await page.getByLabel("Answer link for your client").inputValue();
  await send.getByRole("button", { name: "Copy for WhatsApp" }).click();
  clip = await readClipboard(page);
  expect(clip).toContain("about your project.");
  expect(clip).toContain(autoLink);

  await page.getByLabel("Project name shown to the client").fill("Bakery site");
  const link = await page.getByLabel("Answer link for your client").inputValue();
  await send.getByRole("button", { name: "Copy for WhatsApp" }).click();
  clip = await readClipboard(page);
  expect(clip).toContain("“Bakery site”");
  expect(clip).toContain(link);

  await send.getByRole("button", { name: "Copy for email" }).click();
  clip = await readClipboard(page);
  expect(clip.startsWith("Subject: A few questions about “Bakery site”\n\nHello,")).toBe(true);
  expect(clip).toContain(link);
  expect(clip.endsWith("Best regards,")).toBe(true);

  // Hindi questions give a Hindi message.
  await page.getByRole("radio", { name: "हिन्दी" }).check();
  await send.getByRole("button", { name: "Copy for WhatsApp" }).click();
  clip = await readClipboard(page);
  expect(clip.startsWith("नमस्ते! 🙏")).toBe(true);
  expect(clip.endsWith("धन्यवाद!")).toBe(true);
  await page.getByRole("radio", { name: "বাংলা" }).check();
  await send.getByRole("button", { name: "Copy for email" }).click();
  clip = await readClipboard(page);
  expect(clip.startsWith("বিষয়:")).toBe(true);
  expect(clip.endsWith("শুভেচ্ছা সহ,")).toBe(true);
});

test("What changed: after the client's answers, shows what moved and readiness before → after", async ({ page, context }) => {
  const errors = trackConsole(page);
  await page.goto("/");
  await ready(page);
  await analyse(page, "Build a modern website quickly");
  await page.getByRole("button", { name: "Make answer link" }).click();
  const questionsUrl = await page.getByLabel("Answer link for your client").inputValue();

  const phone = await context.newPage();
  await phone.goto(questionsUrl);
  await phone.getByLabel("Your answer to question 1").fill("By 15 March 2027");
  await phone.getByLabel("Your answer to question 3").fill("Home, menu and contact pages");
  await phone.getByRole("button", { name: /make my send-back link/ }).click();
  const answersUrl = await phone.getByTestId("send-back-link").inputValue();
  await phone.close();

  await page.goto(answersUrl);
  await page.getByTestId("incoming-answers").getByRole("button", { name: "Add answers to the brief" }).click();
  const changed = page.getByTestId("what-changed");
  await expect(changed).toContainText("What changed after the client's answers");
  await expect(changed.getByTestId("readiness-change")).toContainText("Not ready to build →");
  await expect(changed.getByTestId("readiness-change")).toContainText("1 → 3 of 9 key decisions confirmed");
  await expect(changed).toContainText("Now confirmed (2)");
  await expect(changed).toContainText("By 15 March 2027");
  await expect(changed).toContainText("was Missing");
  await expect(changed).toContainText("2 questions are no longer needed");

  // Kept with the brief across a refresh; Hide removes it.
  await page.reload();
  await ready(page);
  await expect(page.getByTestId("what-changed")).toContainText("Now confirmed (2)");
  await page.getByTestId("what-changed").getByRole("button", { name: "Hide" }).click();
  await expect(page.getByTestId("what-changed")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("first-run guidance, tooltips and readiness blockers with a jump to each", async ({ page }) => {
  const errors = trackConsole(page);
  await page.goto("/");
  await ready(page);
  const how = page.getByRole("region", { name: "How it works" });
  for (const step of ["Paste or upload", "Review", "Ask your client", "Ready brief"]) await expect(how).toContainText(step);
  await expect(page.getByTestId("empty-review")).toContainText("Your review will appear here");

  await analyse(page, "Build a modern website quickly");
  await expect(page.getByTestId("empty-review")).toHaveCount(0);

  // Tooltips: keyboard focus shows them, Escape hides them; they describe the button.
  const tipButton = page.getByRole("button", { name: "What does Confirmed mean?" });
  await tipButton.focus();
  await page.keyboard.press("Shift+Tab"); // reach it with the keyboard, as a keyboard user would
  await page.keyboard.press("Tab");
  await expect(tipButton).toBeFocused();
  const tip = page.getByRole("tooltip").filter({ hasText: "exact words" });
  await expect(tip).toBeVisible();
  await expect(tipButton).toHaveAccessibleDescription(/exact words/);
  await page.keyboard.press("Escape");
  await expect(tip).toBeHidden();
  for (const name of ["What does Unclear mean?", "What does Missing mean?", "How is readiness worked out?"]) {
    await page.getByRole("button", { name }).click();
    await expect(page.getByRole("tooltip").filter({ visible: true })).toHaveCount(1);
  }

  // Readiness explained: each blocker jumps to its item.
  const blockers = page.getByTestId("blockers");
  await blockers.getByText("What stops it being ready").click();
  await expect(blockers).toContainText("Deadline");
  await expect(blockers).toContainText("“quickly”");
  await blockers.getByRole("button", { name: "Show missing item: Deadline" }).click();
  const focused = page.locator(":focus");
  await expect(focused).toHaveAttribute("data-testid", "review-item");
  await expect(focused).toContainText("Deadline");
  await blockers.getByRole("button", { name: "Show unclear item: “quickly”" }).click();
  await expect(page.locator(":focus")).toContainText('"quickly" is vague');
  await expect(page.locator(":focus")).toBeInViewport();
  expect(errors).toEqual([]);
});

test("polish: title, social preview, icons, footer, About and privacy", async ({ page, request }) => {
  await page.goto("/");
  await ready(page);
  await expect(page).toHaveTitle("BriefReady: turn a vague client request into a clear brief");
  const meta = (sel: string) => page.locator(sel).first().getAttribute("content");
  expect(await meta('meta[name="description"]')).toContain("Confirmed");
  expect(await meta('meta[property="og:title"]')).toContain("BriefReady");
  expect(await meta('meta[name="twitter:card"]')).toBe("summary_large_image");
  const og = await meta('meta[property="og:image"]');
  expect(og).toMatch(/^https:\/\/.+\/opengraph-image/);
  expect(await meta('meta[property="og:image:alt"]')).toContain("BriefReady");
  // The images and icons are really served.
  for (const path of [new URL(og!).pathname + new URL(og!).search, "/icon.svg", "/apple-icon.png"]) {
    const res = await request.get(path);
    expect(res.status(), path).toBe(200);
  }
  expect(await page.locator('link[rel="icon"]').first().getAttribute("href")).toMatch(/icon\.svg/);

  const footer = page.locator("footer");
  await expect(footer).toContainText("Team Starver");
  await expect(footer).toContainText("Built with Gemini");
  await expect(footer).toContainText("nothing is stored on our servers");
  await expect(footer.getByRole("link", { name: /Source code on GitHub/ })).toHaveAttribute(
    "href",
    "https://github.com/lrubaiya32-design/briefready",
  );
  await footer.getByRole("link", { name: "About and privacy" }).click();
  const about = page.getByRole("region", { name: "About BriefReady and your privacy" });
  await expect(about).toBeInViewport();
  await expect(about).toContainText("AI reads, code decides");
  await expect(about).toContainText("No account and no sign-up");

  // The answer page's share preview talks to the client, not about BriefReady.
  await page.goto("/answer");
  expect(await meta('meta[property="og:title"]')).toBe("Questions about your project");
});
