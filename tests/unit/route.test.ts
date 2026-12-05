import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/analyse/route";
import { AnalysisSchema } from "@/lib/schemas";

let ipCounter = 0;
function post(body: unknown, ip = `198.51.100.${++ipCounter}`) {
  return POST(
    new Request("http://localhost/api/analyse", {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": ip },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );
}

describe("POST /api/analyse (mock mode)", () => {
  beforeEach(() => {
    vi.stubEnv("GEMINI_API_KEY", "");
  });
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("analyses the example without a key", async () => {
    const res = await post({ text: "Build a modern website quickly" });
    expect(res.status).toBe(200);
    const data = AnalysisSchema.parse(await res.json());
    expect(data.mode).toBe("mock");
    expect(data.confirmed.map((c) => c.quote)).toEqual(["website"]);
    expect(data.questions[0].topic).toBe("deadline");
  });

  it("rejects text over 5,000 characters with 413", async () => {
    const res = await post({ text: "a".repeat(5001) });
    expect(res.status).toBe(413);
    expect((await res.json()).error.code).toBe("too_long");
  });

  it("rejects empty text and bad JSON with 400", async () => {
    expect((await post({ text: "   " })).status).toBe(400);
    expect((await post("{not json")).status).toBe(400);
    expect((await post({})).status).toBe(400);
  });

  it("rate-limits one IP after 10 requests a minute", async () => {
    const ip = "192.0.2.77";
    const statuses: number[] = [];
    for (let i = 0; i < 11; i++) statuses.push((await post({ text: "need a logo" }, ip)).status);
    expect(statuses.slice(0, 10).every((s) => s === 200)).toBe(true);
    const last = await post({ text: "need a logo" }, ip);
    expect(last.status).toBe(429);
    expect(last.headers.get("retry-after")).toBeTruthy();
  });

  it("never returns the API key or other env secrets", async () => {
    vi.stubEnv("BRIEFREADY_FORCE_MOCK", "1");
    vi.stubEnv("GEMINI_API_KEY", "secret-key-123");
    const res = await post({ text: "Build a modern website quickly" });
    const text = await res.text();
    expect(text).not.toContain("secret-key-123");
    expect(JSON.parse(text).mode).toBe("mock");
  });
});
