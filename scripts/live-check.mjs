// Drives the real page in a browser against a running BriefReady with a Gemini key
// (a local `next start`, or the live site) and prints a short summary. No key here.
//
//   node scripts/live-check.mjs https://briefready-jade-delta.vercel.app
//
// Checks: the demo, then live analyses of an English, a Hindi and a Bengali request
// and one screenshot, the progress steps seen while waiting, the questions' language,
// /answer and the print view.
import { chromium } from "@playwright/test";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const base = (process.argv[2] ?? "http://localhost:3200").replace(/\/$/, "");
const CASES = [
  ["English", "Hi! We need a booking website for our yoga studio, 4 pages, ready by 1 May 2027. Budget $1,200. Something calm and modern.", /^[^ऀ-ॿঀ-৿]*$/],
  ["Hindi", "नमस्ते, हमें अपने कपड़ों की दुकान के लिए एक ऑनलाइन स्टोर चाहिए। लगभग 20 प्रोडक्ट होंगे। बजट ₹30,000 है। जल्दी चाहिए और डिज़ाइन अच्छा होना चाहिए।", /[ऀ-ॿ]/],
  ["Bengali", "আমাদের রেস্টুরেন্টের জন্য একটা অ্যাপ চাই। অনলাইন অর্ডার আর পেমেন্ট থাকবে। বাজেট ৫০০০০ টাকা। যত তাড়াতাড়ি সম্ভব।", /[ঀ-৿]/],
];

const browser = await chromium.launch();
const results = [];
const ok = (name, pass, detail = "") => {
  results.push({ name, pass, detail });
  console.log(`${pass ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
};
try {
  const ctx = await browser.newContext({ permissions: ["clipboard-read", "clipboard-write"] });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(base);
  await page.locator("[data-ready=true]").waitFor({ timeout: 60_000 });
  ok("no demo-mode banner (AI key set)", (await page.getByText("Demo mode: no AI key set").count()) === 0);

  // Demo: instant.
  let t0 = Date.now();
  await page.getByRole("button", { name: "Try a demo" }).click();
  await page.getByTestId("sample-banner").waitFor();
  ok("demo shows at once", true, `${Date.now() - t0}ms`);
  await page.getByRole("button", { name: "Paste your own request" }).click();

  for (const [lang, text, script] of CASES) {
    if (await page.getByRole("button", { name: "Start a new brief" }).count()) {
      await page.getByRole("button", { name: "Start a new brief" }).click();
    }
    await page.getByLabel("Client request").fill(text);
    t0 = Date.now();
    await page.getByRole("button", { name: "Analyse", exact: true }).click();
    const seen = new Set();
    const poll = setInterval(async () => {
      try {
        const t = await page.getByTestId("progress").locator("[aria-current=step]").innerText({ timeout: 200 });
        seen.add(t.split("(")[0].trim());
      } catch {
        /* finished or not shown yet */
      }
    }, 300);
    const done = await Promise.race([
      page.getByRole("heading", { name: "Review", level: 2 }).waitFor({ timeout: 170_000 }).then(() => "ok"),
      page.locator("[role=alert]:not(#__next-route-announcer__)").first().waitFor({ timeout: 170_000 }).then(() => "error"),
    ]);
    clearInterval(poll);
    const secs = ((Date.now() - t0) / 1000).toFixed(1);
    if (done !== "ok") {
      ok(`${lang}: analysis`, false, (await page.locator("[role=alert]").first().innerText()).slice(0, 160));
      continue;
    }
    const confirmed = await page.getByTestId("group-confirmed").getByTestId("review-item").count();
    const qs = await page.getByTestId("questions").innerText();
    const type = await page.getByLabel("Project type").inputValue();
    ok(`${lang}: analysis`, confirmed > 0 && script.test(qs), `${secs}s, type ${type}, ${confirmed} confirmed, steps seen: ${[...seen].join(" → ") || "too fast to see"}`);
  }

  // One screenshot.
  await page.getByRole("button", { name: "Start a new brief" }).click();
  t0 = Date.now();
  await page.getByLabel("Upload a file").setInputFiles(path.join(root, "public", "demo", "chat-screenshot.png"));
  const review = page.getByLabel("Text we read from your file — check it");
  await review.waitFor({ timeout: 120_000 });
  const read = await review.inputValue();
  ok("screenshot read", /flower shop/i.test(read) && /\$800/.test(read), `${((Date.now() - t0) / 1000).toFixed(1)}s`);
  await page.getByRole("button", { name: "Use this text and analyse" }).click();
  await page.getByRole("heading", { name: "Review", level: 2 }).waitFor({ timeout: 170_000 });
  ok("screenshot analysed", (await page.getByTestId("group-confirmed").innerText()).includes("$800"), `${((Date.now() - t0) / 1000).toFixed(1)}s in all`);

  // Messages, print view and the client page.
  await page.getByRole("button", { name: "Make answer link" }).click();
  const link = await page.getByLabel("Answer link for your client").inputValue();
  await page.getByTestId("send-message").getByRole("button", { name: "Copy for WhatsApp" }).click();
  const clip = await page.evaluate(() => navigator.clipboard.readText());
  ok("Copy for WhatsApp includes the link", clip.includes(link) && clip.startsWith("Hi!"));
  await page.goto(`${base}/print`);
  ok("print view", await page.getByTestId("print-brief").isVisible());
  const phone = await ctx.newPage();
  await phone.goto(link);
  await phone.getByRole("heading", { level: 1 }).waitFor();
  ok("/answer opens the questions", (await phone.getByRole("heading", { level: 1 }).innerText()).length > 0);
  ok("no page errors", errors.length === 0, errors.join(" | ").slice(0, 200));
} finally {
  await browser.close();
}
const failed = results.filter((r) => !r.pass).length;
console.log(failed ? `${failed} check(s) failed` : "all checks passed");
process.exit(failed ? 1 : 0);
