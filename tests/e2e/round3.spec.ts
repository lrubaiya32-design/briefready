import { expect, test, type Page } from "@playwright/test";
import path from "node:path";

const FIXTURE = path.join(__dirname, "..", "fixtures", "chat-screenshot.png");

function trackConsole(page: Page) {
  const errors: string[] = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text());
  });
  page.on("pageerror", (err) => errors.push(err.message));
  return errors;
}

/** Our alerts (Next.js adds an empty role=alert route announcer). */
const alerts = (page: Page) => page.locator("[role=alert]:not(#__next-route-announcer__)");

async function analyse(page: Page, text: string) {
  await page.getByLabel("Client request").fill(text);
  await page.getByRole("button", { name: "Analyse", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Review", level: 2 })).toBeVisible();
}

test("client answer link: make link, answer on the phone page, send back, import once", async ({ page, context }) => {
  const errors = trackConsole(page);
  await page.goto("/");
  await expect(page.locator("[data-ready=true]")).toBeVisible();
  await analyse(page, "Build a modern website quickly");
  await expect(page.getByTestId("group-missing")).toContainText("Deadline");

  // 1. Freelancer makes the answer link.
  await page.getByRole("button", { name: "Make answer link" }).click();
  const questionsUrl = await page.getByLabel("Answer link for your client").inputValue();
  expect(questionsUrl).toMatch(/\/answer#q=/);

  // 2. Client opens it on a phone.
  const phone = await context.newPage();
  const phoneErrors = trackConsole(phone);
  await phone.setViewportSize({ width: 375, height: 740 });
  await phone.goto(questionsUrl);
  await expect(phone.getByRole("heading", { name: "A few questions about your project" })).toBeVisible();
  await expect(phone.getByText("Project:")).toBeVisible();
  // Nothing technical on the client's page.
  const body = (await phone.locator("body").innerText()).toLowerCase();
  for (const word of ["json", "api", "localstorage", "gemini", "url", "fragment"]) expect(body).not.toContain(word);
  const overflow = await phone.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);

  await phone.getByLabel("Your answer to question 1").fill("By 15 March 2027");
  await phone.getByRole("checkbox", { name: "I don't know yet" }).nth(1).check();
  await phone.getByRole("button", { name: /make my send-back link/ }).click();
  const sendBack = phone.getByTestId("send-back-link");
  await expect(sendBack).toBeVisible();
  const answersUrl = await sendBack.inputValue();
  expect(answersUrl).toMatch(/\/#a=/);
  await phone.getByRole("button", { name: "Copy link" }).click();
  expect(phoneErrors).toEqual([]);

  // 3. Freelancer opens the link they got back.
  await page.goto(answersUrl);
  const panel = page.getByTestId("incoming-answers");
  await expect(panel).toContainText("Your client sent answers");
  await expect(panel).toContainText("By 15 March 2027");
  await expect(panel).toContainText("I don't know yet");
  await panel.getByRole("button", { name: "Add answers to the brief" }).click();

  const confirmed = page.getByTestId("group-confirmed");
  await expect(confirmed).toContainText("By 15 March 2027");
  await expect(page.getByTestId("import-note")).toContainText("Added 1 answer");
  await expect(page.getByTestId("import-note")).toContainText("still open");
  await expect(page.getByTestId("group-missing")).not.toContainText("Deadline");
  await expect(page.getByTestId("group-unclear")).not.toContainText('"quickly"');
  expect(page.url()).not.toContain("#a=");
  const count = await confirmed.getByTestId("review-item").count();

  // 4. The same link opened again changes nothing.
  await page.goto(answersUrl);
  await page.getByTestId("incoming-answers").getByRole("button", { name: "Add answers to the brief" }).click();
  await expect(page.getByTestId("import-note")).toContainText("already added");
  await expect(confirmed.getByTestId("review-item")).toHaveCount(count);

  // 5. A broken link gets a friendly message.
  await page.goto(answersUrl.slice(0, -25));
  await expect(page.getByTestId("incoming-answers")).toContainText("could not be opened");
  await phone.goto(questionsUrl.replace("#q=", "#q=xx"));
  await expect(phone.getByRole("heading", { name: "This link could not be opened" })).toBeVisible();

  // 6. Pasting the link into the reply box also works (and is still de-duplicated).
  await page.getByLabel("Import client answers").fill(`Here are my answers: ${answersUrl}`);
  await page.getByRole("button", { name: "Update brief" }).click();
  await expect(page.getByTestId("incoming-answers")).toContainText("By 15 March 2027");

  expect(errors).toEqual([]);
});

test("Hindi and Bengali requests: understood, questions in the same language, switchable", async ({ page }) => {
  const errors = trackConsole(page);
  await page.goto("/");
  await expect(page.locator("[data-ready=true]")).toBeVisible();

  await page.getByRole("button", { name: "Hindi request" }).click();
  await page.getByRole("button", { name: "Analyse", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Review", level: 2 })).toBeVisible();
  await expect(page.getByTestId("group-confirmed")).toContainText("5 पेज");
  await expect(page.getByTestId("group-confirmed")).toContainText("₹20,000");
  await expect(page.getByTestId("group-unclear")).toContainText("जल्दी");
  await expect(page.getByTestId("group-unclear")).toContainText("आधुनिक");
  await expect(page.getByRole("radio", { name: "हिन्दी" })).toBeChecked();
  await expect(page.getByTestId("questions")).toContainText(/[ऀ-ॿ]/);
  await page.screenshot({ path: "test-results/hindi.png", fullPage: true });

  // Switch the questions to English: instant, no AI call.
  await page.getByRole("radio", { name: "English" }).check();
  // English wording; the client's own word stays quoted as they wrote it.
  await expect(page.getByTestId("questions").locator("li").first()).toContainText(/^1\.\s*What /);

  await page.getByRole("button", { name: "Start a new brief" }).click();
  await page.getByRole("button", { name: "Bengali request" }).click();
  await page.getByRole("button", { name: "Analyse", exact: true }).click();
  await expect(page.getByTestId("group-confirmed")).toContainText("৫ পেজ");
  await expect(page.getByTestId("group-confirmed")).toContainText("১৫০০০ টাকা");
  await expect(page.getByTestId("group-unclear")).toContainText("তাড়াতাড়ি");
  await expect(page.getByRole("radio", { name: "বাংলা" })).toBeChecked();
  await expect(page.getByTestId("questions")).toContainText(/[ঀ-৿]/);

  // Bengali glyphs really render (not empty boxes): the text has width.
  const width = await page.getByTestId("questions").locator("li").first().evaluate((el) => el.getBoundingClientRect().width);
  expect(width).toBeGreaterThan(100);
  await page.screenshot({ path: "test-results/bengali.png", fullPage: true });
  expect(errors).toEqual([]);
});

test("project type: detected from the words, and changing it re-checks at once", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("[data-ready=true]")).toBeVisible();
  await page.getByRole("button", { name: "Logo job" }).click();
  await page.getByRole("button", { name: "Analyse", exact: true }).click();
  const type = page.getByLabel("Project type");
  await expect(type).toHaveValue("design");
  await expect(page.getByTestId("type-source")).toContainText("logo");
  await expect(page.getByTestId("group-confirmed")).toContainText("3 revisions");
  const missing = page.getByTestId("group-missing");
  await expect(missing).not.toContainText("Pages / screens");

  await type.selectOption("website");
  await expect(missing).toContainText("Pages / screens");
  await expect(page.getByTestId("type-source")).toContainText("Chosen by you");
  // The previous version was kept.
  await expect(page.getByRole("heading", { name: "Previous versions" })).toBeVisible();
});

test("upload a screenshot: check the text we read, then analyse it", async ({ page }) => {
  const errors = trackConsole(page);
  await page.goto("/");
  await expect(page.locator("[data-ready=true]")).toBeVisible();
  await page.getByLabel("Upload a file").setInputFiles(FIXTURE);
  const review = page.getByLabel("Text we read from your file — check it");
  await expect(review).toBeVisible();
  await expect(review).toHaveValue(/flower shop/);
  await review.fill((await review.inputValue()).replace("$800", "$900"));
  await page.getByRole("button", { name: "Use this text and analyse" }).click();
  await expect(page.getByRole("heading", { name: "Review", level: 2 })).toBeVisible();
  await expect(page.getByTestId("group-confirmed")).toContainText("4 pages");
  await expect(page.getByTestId("group-confirmed")).toContainText("$900");
  await expect(page.getByTestId("group-unclear")).toContainText('"soon"');
  await expect(page.getByLabel("Client request")).toHaveValue(/flower shop/);
  expect(errors).toEqual([]);
});

test("file errors are friendly; text and email files are read in the browser", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("[data-ready=true]")).toBeVisible();
  const upload = page.getByLabel("Upload a file");

  await upload.setInputFiles({ name: "brief.docx", mimeType: "application/msword", buffer: Buffer.from("x") });
  await expect(alerts(page)).toContainText("This file type is not supported");

  await upload.setInputFiles({ name: "empty.txt", mimeType: "text/plain", buffer: Buffer.alloc(0) });
  await expect(alerts(page)).toContainText("This file is empty");

  await upload.setInputFiles({ name: "big.png", mimeType: "image/png", buffer: Buffer.alloc(4 * 1024 * 1024 + 1) });
  await expect(alerts(page)).toContainText("The limit is 4 MB");

  await upload.setInputFiles({ name: "fake.png", mimeType: "image/png", buffer: Buffer.from("not really a picture") });
  await expect(alerts(page)).toContainText("does not look like a real image");

  const eml = "Subject: Shop logo\nFrom: Ravi <ravi@example.com>\nContent-Type: text/plain; charset=utf-8\n\nPlease design a logo. Need it in 2 weeks.";
  await upload.setInputFiles({ name: "mail.eml", mimeType: "message/rfc822", buffer: Buffer.from(eml) });
  await expect(page.getByLabel("Text we read from your file — check it")).toHaveValue(/Subject: Shop logo[\s\S]*Please design a logo/);
  await page.getByRole("button", { name: "Cancel" }).click();

  await upload.setInputFiles({ name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("मुझे वेबसाइट चाहिए") });
  await expect(page.getByLabel("Text we read from your file — check it")).toHaveValue("मुझे वेबसाइट चाहिए");
});

test("refresh: results come back, an interrupted analysis can be re-run, bad saved data is survived", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("[data-ready=true]")).toBeVisible();
  await analyse(page, "Build a modern website quickly");
  await page.reload();
  await expect(page.getByTestId("group-confirmed")).toContainText("website");
  await expect(page.getByLabel("Client request")).toHaveValue("Build a modern website quickly");

  // Refresh while the analysis is still running.
  await page.route("/api/analyse", async (route) => {
    await new Promise((r) => setTimeout(r, 3000));
    await route.continue().catch(() => {});
  });
  await page.getByRole("button", { name: "Start a new brief" }).click();
  await page.getByLabel("Client request").fill("Need an app for my gym");
  await page.getByRole("button", { name: "Analyse", exact: true }).click();
  await expect(page.getByText("this can take up to a minute")).toBeVisible();
  await page.reload();
  await page.unroute("/api/analyse");
  await expect(page.getByText("did not finish")).toBeVisible();
  await page.getByRole("button", { name: "Run it again" }).click();
  await expect(page.getByLabel("Project type")).toHaveValue("app");

  // Corrupted saved data.
  await page.evaluate(() => localStorage.setItem("briefready:v1:current", "{not json"));
  await page.reload();
  await expect(page.getByText("could not be read, so BriefReady started fresh")).toBeVisible();
  await analyse(page, "Build a modern website quickly");

  // Cleared storage.
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expect(page.getByRole("heading", { name: "How it works" })).toBeVisible();
});

test("double-clicking Analyse sends one request", async ({ page }) => {
  let calls = 0;
  await page.route("/api/analyse", async (route) => {
    calls++;
    await new Promise((r) => setTimeout(r, 800));
    await route.continue();
  });
  await page.goto("/");
  await expect(page.locator("[data-ready=true]")).toBeVisible();
  await page.getByLabel("Client request").fill("Build a modern website quickly");
  await page.getByRole("button", { name: "Analyse", exact: true }).dblclick();
  await expect(page.getByRole("button", { name: "Analysing…" })).toBeDisabled();
  await expect(page.getByRole("heading", { name: "Review", level: 2 })).toBeVisible();
  expect(calls).toBe(1);
});

test("AI errors, timeouts and offline show a clear message and a retry button", async ({ page, context }) => {
  await page.goto("/");
  await expect(page.locator("[data-ready=true]")).toBeVisible();
  await page.getByLabel("Client request").fill("Build a modern website quickly");

  await page.route("/api/analyse", (route) =>
    route.fulfill({
      status: 429,
      contentType: "application/json",
      body: JSON.stringify({ error: { code: "ai_rate_limited", message: "Too many requests right now. Please wait a minute and try again.", detail: "Quota exceeded" } }),
    }),
  );
  await page.getByRole("button", { name: "Analyse", exact: true }).click();
  const alert = alerts(page);
  await expect(alert).toContainText("Too many requests right now");
  await expect(alert.getByText("Quota exceeded")).toBeHidden(); // technical detail is folded away
  await alert.getByText("Details").click();
  await expect(alert.getByText("Quota exceeded")).toBeVisible();

  await page.unroute("/api/analyse");
  await page.route("/api/analyse", (route) => route.fulfill({ status: 200, contentType: "application/json", body: "{oops" }));
  await alert.getByRole("button", { name: "Try again" }).click();
  await expect(alerts(page)).toContainText("could not read");

  await page.unroute("/api/analyse");
  await context.setOffline(true);
  await alerts(page).getByRole("button", { name: "Try again" }).click();
  await expect(alerts(page)).toContainText("offline");
  await context.setOffline(false);
  await alerts(page).getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("heading", { name: "Review", level: 2 })).toBeVisible();
});

test("edge inputs: spaces only, one word, emojis, Hinglish; back and forward keep the brief", async ({ page, request }) => {
  await page.goto("/");
  await expect(page.locator("[data-ready=true]")).toBeVisible();
  await page.getByLabel("Client request").fill("    ");
  await expect(page.getByRole("button", { name: "Analyse", exact: true })).toBeDisabled();

  await analyse(page, "website");
  await expect(page.getByTestId("group-confirmed")).toContainText("website");

  const emoji = await request.post("/api/analyse", {
    data: { text: "🎂🎉 Need a website for my cake shop 🍰 asap!!" },
    headers: { "x-forwarded-for": "203.0.113.50" },
  });
  expect(emoji.status()).toBe(200);
  const hinglish = await request.post("/api/analyse", {
    data: { text: "bhai mujhe ek website chahiye jaldi, accha sa design" },
    headers: { "x-forwarded-for": "203.0.113.51" },
  });
  const h = await hinglish.json();
  expect(h.language).toBe("hi");
  expect(h.unclear.map((u: { quote: string }) => u.quote)).toEqual(expect.arrayContaining(["jaldi"]));

  await page.goto("/answer");
  await expect(page.getByRole("heading", { name: "This link could not be opened" })).toBeVisible();
  await page.goBack();
  await expect(page.getByTestId("group-confirmed")).toContainText("website");
  await page.goForward();
  await expect(page.getByRole("heading", { name: "This link could not be opened" })).toBeVisible();
});
