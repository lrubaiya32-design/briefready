// Export BriefReady-Round3.html to PDF with Playwright. Usage: node docs/round3/export.mjs
import { chromium } from "@playwright/test";
import { pathToFileURL, fileURLToPath } from "node:url";
const here = fileURLToPath(new URL(".", import.meta.url));
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1456, height: 819 } });
await page.goto(pathToFileURL(here + "BriefReady-Round3.html").href, { waitUntil: "networkidle" });
await page.evaluate(() => document.fonts.ready);
const problems = await page.$$eval(".slide", (slides) => slides.flatMap((s, i) => {
  const body = s.querySelector(".body"), foot = s.querySelector(".foot");
  const out = [];
  if (body.scrollHeight > body.clientHeight + 1) out.push(`slide ${i + 1}: content overflows by ${body.scrollHeight - body.clientHeight}px`);
  const last = [...body.querySelectorAll("*")].reduce((m, e) => Math.max(m, e.getBoundingClientRect().bottom), 0);
  if (last > foot.getBoundingClientRect().top - 4) out.push(`slide ${i + 1}: content reaches footer (${Math.round(last)} vs ${Math.round(foot.getBoundingClientRect().top)})`);
  return out;
}));
console.log(problems.length ? problems.join("\n") : "layout ok: no overflow");
console.log("fonts:", await page.evaluate(() => [...document.fonts].filter(f => f.status === "loaded").map(f => f.family).join(", ")));
await page.pdf({ path: here + "../../BriefReady-Round3.pdf", width: "1456px", height: "819px", printBackground: true, preferCSSPageSize: true });
if (process.argv.includes("--png")) {
  const n = await page.$$eval(".slide", (s) => s.length);
  for (let i = 0; i < n; i++) await page.locator(".slide").nth(i).screenshot({ path: here + `preview/p${i + 1}.png` });
}
await browser.close();
console.log("wrote BriefReady-Round3.pdf");
