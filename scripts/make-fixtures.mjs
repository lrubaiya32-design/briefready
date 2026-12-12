// Builds tests/fixtures/chat-screenshot.png: a rendered chat screenshot whose text is
// also stored in a PNG tEXt chunk, so demo mode (no AI) can "read" it in e2e tests.
// Usage: node scripts/make-fixtures.mjs
import { chromium } from "@playwright/test";
import { crc32 } from "node:zlib";
import { writeFileSync } from "node:fs";

const MESSAGES = [
  "Hi! I need a website for my flower shop.",
  "About 4 pages: home, shop, about and contact.",
  "We will send the photos. Budget is $800.",
  "Can it be ready soon? Thanks!",
];
const TEXT = MESSAGES.join("\n");

const html = `<!doctype html><html><body style="margin:0;font:16px system-ui;background:#e5ddd5;width:380px">
<div style="background:#075e54;color:#fff;padding:12px 16px;font-weight:600">Priya (client)</div>
<div style="padding:12px;display:flex;flex-direction:column;gap:8px">
${MESSAGES.map((m) => `<div style="background:#fff;border-radius:8px;padding:8px 10px;max-width:300px">${m}</div>`).join("")}
</div></body></html>`;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 380, height: 300 } });
await page.setContent(html);
const png = await page.screenshot({ fullPage: true });
await browser.close();

function chunk(type, data) {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, "latin1");
  data.copy(out, 8);
  out.writeUInt32BE(crc32(Buffer.concat([Buffer.from(type, "latin1"), data])) >>> 0, 8 + data.length);
  return out;
}
// Insert tEXt right after IHDR (8-byte signature + 25-byte IHDR chunk).
const text = chunk("tEXt", Buffer.concat([Buffer.from("Description\0", "latin1"), Buffer.from(TEXT, "latin1")]));
const out = Buffer.concat([png.subarray(0, 33), text, png.subarray(33)]);
writeFileSync(new URL("../tests/fixtures/chat-screenshot.png", import.meta.url), out);
console.log(`wrote tests/fixtures/chat-screenshot.png (${out.length} bytes)`);
