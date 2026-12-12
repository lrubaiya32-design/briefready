// Screenshots for the Round 3 README and PDF.
// Usage: node docs/round3/shots.mjs [baseUrl]   (default http://localhost:3200, a server with the AI key)
import { chromium } from "@playwright/test";

const BASE = process.argv[2] ?? "http://localhost:3200";
const OUT = new globalThis.URL("./img/", import.meta.url).pathname.replace(/^\/([A-Z]:)/, "$1");
const FIXTURE = new globalThis.URL("../../tests/fixtures/chat-screenshot.png", import.meta.url).pathname.replace(/^\/([A-Z]:)/, "$1");
const W = 1280;

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: W, height: 860 }, deviceScaleFactor: 2 });
const page = await ctx.newPage();
const ready = (p) => p.locator("[data-ready=true]").waitFor();
const shot = (p, name, loc, pad = 12) =>
  loc.boundingBox().then((b) =>
    p.screenshot({ path: OUT + name, fullPage: true, clip: { x: 0, y: Math.max(0, b.y - pad), width: W, height: b.height + pad * 2 } }),
  );
const between = async (p, name, a, b, pad = 12) => {
  const x = await a.boundingBox(), y = await b.boundingBox();
  await p.screenshot({ path: OUT + name, fullPage: true, clip: { x: 0, y: x.y - pad, width: W, height: y.y + y.height - x.y + pad * 2 } });
};
async function waitReview(p) {
  const t = Date.now();
  await p.getByRole("heading", { name: "Review", level: 2 }).waitFor({ timeout: 240_000 });
  console.log(`  analysis ${Math.round((Date.now() - t) / 1000)}s`);
  await p.waitForTimeout(400);
}

// 1. First screen
await page.goto(BASE);
await ready(page);
await page.screenshot({ path: OUT + "home.png" });

// 2. Upload a screenshot -> check the text
await page.getByLabel("Upload a file").setInputFiles(FIXTURE);
const review = page.getByTestId("file-review");
await review.waitFor({ timeout: 120_000 });
await shot(page, "upload-review.png", page.getByTestId("drop-zone").locator("..").locator(".."));
await page.getByRole("button", { name: "Use this text and analyse" }).click();
await waitReview(page);
await between(page, "review.png", page.getByRole("heading", { name: "Review", level: 2 }), page.getByTestId("group-missing"));

// 3. Client link panel
await page.getByRole("button", { name: "Make answer link" }).click();
await shot(page, "client-link.png", page.locator("section").filter({ has: page.getByRole("heading", { name: "Send questions to your client" }) }));
const qUrl = await page.getByLabel("Answer link for your client").inputValue();

// 4. Client answers on a phone
const phoneCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true });
const phone = await phoneCtx.newPage();
await phone.goto(qUrl);
await phone.getByLabel("Your answer to question 1").fill("Before 20 February 2027, for Valentine's week");
await phone.getByLabel("Your answer to question 2").fill("Customers can see the flowers and send us an order request");
await phone.getByRole("checkbox", { name: "I don't know yet" }).nth(2).check();
await phone.screenshot({ path: OUT + "answer-phone.png" });
await phone.getByRole("button", { name: /make my send-back link/ }).click();
await phone.getByTestId("send-back").scrollIntoViewIfNeeded();
await phone.screenshot({ path: OUT + "answer-sendback.png" });
const aUrl = await phone.getByTestId("send-back-link").inputValue();

// 5. Import back
await page.goto(aUrl);
await page.getByTestId("incoming-answers").waitFor();
await shot(page, "incoming.png", page.getByTestId("incoming-answers"));
await page.getByRole("button", { name: "Add answers to the brief" }).click();
await page.getByTestId("import-note").waitFor();
await between(page, "imported.png", page.getByRole("heading", { name: "Review", level: 2 }), page.getByTestId("group-confirmed"));

// 6. Hindi and Bengali, and the type switch
for (const [label, name] of [["Hindi request", "hindi.png"], ["Bengali request", "bengali.png"]]) {
  await page.getByRole("button", { name: "Start a new brief" }).click();
  await page.getByRole("button", { name: label }).click();
  await page.getByRole("button", { name: "Analyse", exact: true }).click();
  await waitReview(page);
  await between(page, name, page.getByLabel("Project type"), page.getByTestId("questions"), 60);
}
await page.getByRole("button", { name: "Start a new brief" }).click();
await page.getByRole("button", { name: "Logo job" }).click();
await page.getByRole("button", { name: "Analyse", exact: true }).click();
await waitReview(page);
await between(page, "design-type.png", page.getByLabel("Project type"), page.getByTestId("group-missing"), 60);

// 7. Mobile main screen
const m = await phoneCtx.newPage();
await m.goto(BASE);
await ready(m);
await m.screenshot({ path: OUT + "mobile-home.png" });

await browser.close();
console.log("done");
