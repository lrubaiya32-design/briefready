import { chromium, type FullConfig } from "@playwright/test";

/**
 * Warm the freshly started server once before the tests: the very first page
 * load, script chunks and API call on a cold `next start` can take longer than
 * a test's 15s wait on a busy machine, which made the first tests flaky.
 */
export default async function globalSetup(config: FullConfig) {
  const baseURL = config.projects[0]?.use.baseURL ?? "http://localhost:3123";
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.goto(baseURL, { timeout: 120_000 });
    await page.locator("[data-ready=true]").waitFor({ timeout: 120_000 });
    await page.getByRole("button", { name: "Try a demo" }).click();
    await page.getByTestId("sample-banner").waitFor({ timeout: 60_000 });
    await page.evaluate(() => localStorage.clear());
    const res = await page.request.post(`${baseURL}/api/analyse`, {
      data: { text: "Build a modern website quickly" },
      headers: { "x-forwarded-for": "198.18.0.1" },
      timeout: 120_000,
    });
    if (!res.ok()) throw new Error(`Warm-up analysis failed: ${res.status()}`);
    for (const path of ["/answer", "/print"]) await page.goto(`${baseURL}${path}`, { timeout: 120_000 });
  } finally {
    await browser.close();
  }
}
