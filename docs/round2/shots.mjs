// Screenshots of the LIVE app for the Round 2 PDF. Usage: node docs/round2/shots.mjs
import { chromium } from "@playwright/test";

const URL = "https://briefready-jade-delta.vercel.app";
const OUT = new globalThis.URL("./img/", import.meta.url).pathname.replace(/^\/([A-Z]:)/, "$1");
const REQUEST =
  "Hi! We run a small bakery and need a modern website with 5 pages and an online order form. " +
  "We will send the photos and menu. Budget is $2000. Can you do it quickly?";

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1360, height: 860 }, deviceScaleFactor: 2 });
const page = await ctx.newPage();
await page.goto(URL);
await page.getByLabel("Client request").fill(REQUEST);
await page.screenshot({ path: OUT + "input.png" });

const t = Date.now();
await page.getByRole("button", { name: "Analyse" }).click();
await page.getByRole("heading", { name: "Review", level: 2 }).waitFor({ timeout: 240_000 });
console.log(`analysis took ${Math.round((Date.now() - t) / 1000)}s`);
await page.waitForTimeout(500);

const box = async (loc) => (await loc.boundingBox());
async function clipBetween(name, topLoc, bottomLoc, pad = 16) {
  const a = await box(topLoc), b = await box(bottomLoc);
  const y = a.y - pad;
  await page.screenshot({ path: OUT + name, fullPage: true,
    clip: { x: 0, y, width: 1360, height: b.y + b.height + pad - y } });
}
const h = (name, level = 3) => page.getByRole("heading", { name, level, exact: true });
const sectionOf = (name, level = 3) => page.locator("section").filter({ has: h(name, level) }).first();

await clipBetween("review.png", page.getByRole("heading", { name: "Review", level: 2 }), page.getByTestId("readiness"));
await clipBetween("sidebyside.png", sectionOf("Original request"), page.getByTestId("group-missing"));
await clipBetween("questions-brief.png", page.getByTestId("questions").locator(".."), page.getByTestId("brief"), 80);

const mobile = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true });
const m = await mobile.newPage();
await m.goto(URL);
await m.getByLabel("Client request").fill(REQUEST);
await m.screenshot({ path: OUT + "mobile.png" });
await browser.close();
console.log("saved to", OUT);
