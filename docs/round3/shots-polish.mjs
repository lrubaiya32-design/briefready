// Screenshots of the features added in the final polish. They use the bundled
// demo results, so no AI call (and no quota) is needed.
// Usage: node docs/round3/shots-polish.mjs [baseUrl]   (default: the live site)
import { chromium } from "@playwright/test";
import { fileURLToPath } from "node:url";

const BASE = (process.argv[2] ?? "https://briefready-jade-delta.vercel.app").replace(/\/$/, "");
const OUT = fileURLToPath(new URL("./img/", import.meta.url));
const W = 1280;

const browser = await chromium.launch();
const ctx = await browser.newContext({
  viewport: { width: W, height: 860 },
  deviceScaleFactor: 2,
  permissions: ["clipboard-read", "clipboard-write"],
});
const page = await ctx.newPage();
const ready = (p) => p.locator("[data-ready=true]").waitFor({ timeout: 60_000 });
const between = async (p, name, a, b, pad = 12) => {
  const sy = await p.evaluate(() => window.scrollY);
  const x = await a.boundingBox(), y = await b.boundingBox();
  await p.screenshot({ path: OUT + name, fullPage: true, clip: { x: 0, y: x.y + sy - pad, width: W, height: y.y + y.height - x.y + pad * 2 } });
};

// First screen (how it works, Try a demo).
await page.goto(BASE);
await ready(page);
await page.evaluate(() => localStorage.clear());
await page.reload();
await ready(page);
await page.screenshot({ path: OUT + "home.png" });

// Progress while waiting (the request is held, so the steps stay on screen).
await page.route("**/api/analyse", () => {});
await page.getByLabel("Client request").fill("Build a modern website quickly");
await page.getByRole("button", { name: "Analyse", exact: true }).click();
await page.getByTestId("progress").waitFor();
await page.waitForTimeout(1500);
await page.getByTestId("progress").screenshot({ path: OUT + "progress.png" });
await page.getByTestId("progress").getByRole("button", { name: "Cancel" }).click();
await page.unroute("**/api/analyse");

// The demo with readiness explained.
await page.getByRole("button", { name: "Try a demo" }).click();
await page.getByTestId("sample-banner").waitFor();
await page.getByTestId("blockers").getByText("What stops it being ready").click();
await page.waitForTimeout(300);
await between(page, "demo.png", page.getByRole("heading", { name: "Review", level: 2 }), page.getByTestId("blockers"));
await page.getByRole("button", { name: "How is readiness worked out?" }).click();
await page.waitForTimeout(200);
await between(page, "tooltip.png", page.getByTestId("readiness"), page.getByRole("tooltip").filter({ visible: true }), 16);

// Send as a message.
await page.getByLabel("Project name shown to the client").fill("Sam's bakery website");
await page
  .locator("section")
  .filter({ has: page.getByRole("heading", { name: "Send questions to your client" }) })
  .screenshot({ path: OUT + "send-message.png" });
const qUrl = await page.getByLabel("Answer link for your client").inputValue();

// The client answers; What changed.
const phone = await ctx.newPage();
await phone.goto(qUrl);
await phone.getByLabel("Your answer to question 1").fill("When it is live and the order form sends us an email");
await phone.getByLabel("Your answer to question 2").fill("Local families and offices near the bakery");
await phone.getByRole("button", { name: /make my send-back link/ }).click();
const aUrl = await phone.getByTestId("send-back-link").inputValue();
await phone.close();
await page.goto(aUrl);
await page.getByTestId("incoming-answers").getByRole("button").first().click();
await page.getByTestId("what-changed").waitFor();
await page.getByTestId("what-changed").screenshot({ path: OUT + "what-changed.png" });

// Print view (Bengali sample).
await page.getByRole("button", { name: "Start a new brief" }).click();
await page.getByRole("button", { name: "Try a demo" }).click();
await page.getByTestId("sample-banner").getByRole("button", { name: "Bengali message" }).click();
await page.getByTestId("group-confirmed").waitFor();
await page.goto(BASE + "/print");
await page.getByTestId("print-brief").waitFor();
await page.screenshot({ path: OUT + "print.png" });

// My briefs (two of the user's own briefs; demo mode or AI, whichever the server has).
await page.goto(BASE);
await ready(page);
await page.evaluate(() => localStorage.clear());
await page.reload();
await ready(page);
for (const text of ["Need a logo for my tea shop. I want 3 revisions and PNG and SVG files.", "Build a modern website quickly"]) {
  if (await page.getByRole("button", { name: "Start a new brief" }).count()) await page.getByRole("button", { name: "Start a new brief" }).click();
  await page.getByLabel("Client request").fill(text);
  await page.getByRole("button", { name: "Analyse", exact: true }).click();
  await page.getByRole("heading", { name: "Review", level: 2 }).waitFor({ timeout: 170_000 });
}
await page.getByTestId("my-briefs").screenshot({ path: OUT + "my-briefs.png" });

// Phone, mid-journey.
const m = await browser.newContext({ viewport: { width: 360, height: 780 }, deviceScaleFactor: 2, isMobile: true });
const mp = await m.newPage();
await mp.goto(BASE);
await ready(mp);
await mp.getByRole("button", { name: "Try a demo" }).click();
await mp.getByTestId("sample-banner").waitFor();
await mp.evaluate(() => window.scrollTo(0, 0));
await mp.screenshot({ path: OUT + "mobile-demo.png" });

await browser.close();
console.log("done");
