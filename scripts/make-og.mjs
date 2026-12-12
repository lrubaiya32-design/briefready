// Renders the social preview images and the Apple touch icon with Playwright:
//   node scripts/make-og.mjs
// Writes src/app/opengraph-image.png, src/app/twitter-image.png (1200x630)
// and src/app/apple-icon.png (180x180) from src/app/icon.svg.
import { chromium } from "@playwright/test";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const app = path.join(root, "src", "app");
const icon = await readFile(path.join(app, "icon.svg"), "utf8");

const chip = (label, color, bg, quote) => `
  <div style="display:flex;flex-direction:column;gap:10px;background:#fff;border:2px solid #e2e8f0;border-radius:18px;padding:22px 26px;flex:1">
    <span style="align-self:flex-start;background:${bg};color:${color};font-weight:700;font-size:26px;padding:6px 16px;border-radius:999px">${label}</span>
    <span style="font-size:28px;color:#0f172a">${quote}</span>
  </div>`;

const og = `<!doctype html><html><body style="margin:0">
<div style="width:1200px;height:630px;box-sizing:border-box;padding:64px 72px;background:linear-gradient(135deg,#eef2ff,#f8fafc 60%);font-family:'Segoe UI','Nirmala UI',system-ui,sans-serif;display:flex;flex-direction:column;justify-content:space-between">
  <div style="display:flex;align-items:center;gap:24px">
    <div style="width:96px;height:96px">${icon}</div>
    <div style="font-size:72px;font-weight:800;color:#0f172a;letter-spacing:-1px">BriefReady</div>
  </div>
  <div style="font-size:50px;font-weight:700;color:#1e1b4b;line-height:1.15;max-width:1000px">
    Turn a vague client request into a clear brief — and the questions to ask.
  </div>
  <div style="display:flex;gap:20px">
    ${chip("Confirmed", "#064e3b", "#d1fae5", "“5 pages, budget £1,500”")}
    ${chip("Unclear", "#451a03", "#fef3c7", "“quickly”, “modern”")}
    ${chip("Missing", "#881337", "#ffe4e6", "Deadline · Pages")}
  </div>
  <div style="display:flex;justify-content:space-between;font-size:26px;color:#334155">
    <span>English · हिन्दी · বাংলা · screenshots</span><span>Team Starver · Built with Gemini</span>
  </div>
</div></body></html>`;

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  await page.setContent(og);
  for (const name of ["opengraph-image.png", "twitter-image.png"]) {
    await page.screenshot({ path: path.join(app, name), clip: { x: 0, y: 0, width: 1200, height: 630 } });
  }
  const small = await browser.newPage({ viewport: { width: 180, height: 180 } });
  await small.setContent(`<html><body style="margin:0;background:#4338ca"><div style="width:180px;height:180px">${icon.replace('rx="14"', 'rx="0"')}</div></body></html>`);
  await small.screenshot({ path: path.join(app, "apple-icon.png"), clip: { x: 0, y: 0, width: 180, height: 180 } });
  console.log("wrote opengraph-image.png, twitter-image.png, apple-icon.png");
} finally {
  await browser.close();
}
