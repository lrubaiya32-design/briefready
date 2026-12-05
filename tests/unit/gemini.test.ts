import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/** Fake Gemini SDK: each call pops the next scripted response text. */
const script: Array<string | Error> = [];
const calls: Array<{ model: string; config: Record<string, unknown> }> = [];

vi.mock("@google/genai", () => {
  class GoogleGenAI {
    models = {
      generateContent: async (req: { model: string; config: Record<string, unknown> }) => {
        calls.push(req);
        const next = script.shift();
        if (next instanceof Error) throw next;
        return { text: next };
      },
    };
  }
  const Type = { OBJECT: "OBJECT", ARRAY: "ARRAY", STRING: "STRING" };
  return { GoogleGenAI, Type };
});

const { POST } = await import("@/app/api/analyse/route");
const { timing } = await import("@/lib/gemini");

/** Shaped like the SDK's ApiError: numeric status, JSON body as message. */
function apiError(status: number, message: string, extra = "") {
  return Object.assign(
    new Error(JSON.stringify({ error: { code: status, message, status: "X" } }) + extra),
    { status },
  );
}

let ip = 0;
const post = (text: string) =>
  POST(
    new Request("http://localhost/api/analyse", {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": `203.0.113.${++ip}` },
      body: JSON.stringify({ text }),
    }),
  );

describe("AI mode (Gemini SDK mocked)", () => {
  beforeEach(() => {
    script.length = 0;
    calls.length = 0;
    vi.stubEnv("GEMINI_API_KEY", "test-key");
    vi.stubEnv("GEMINI_MODEL", "gemini-test-model");
  });
  afterEach(() => vi.unstubAllEnvs());

  it("uses Gemini with JSON output, verifies quotes, and keeps code-decided order", async () => {
    script.push(
      JSON.stringify({
        items: [
          { kind: "deliverable", text: "A website", quote: "website" },
          { kind: "date", text: "Deadline Friday", quote: "by Friday" }, // hallucinated
          { kind: "date", text: "Fast delivery", quote: "quickly" }, // vague-only
        ],
      }),
      JSON.stringify({
        questions: [
          { id: "q-design", question: "What does “modern” look like to you?" },
          { id: "q-deadline", question: "When should the website go live?" },
        ],
      }),
    );
    const res = await post("Build a modern website quickly");
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.mode).toBe("ai");
    expect(data.confirmed.map((c: { quote: string }) => c.quote)).toEqual(["website"]);
    expect(data.rejectedCount).toBe(2);
    expect(data.missing.map((m: { topic: string }) => m.topic)).toContain("deadline");
    expect(data.questions[0].text).toBe("When should the website go live?");
    expect(data.questions.find((q: { topic: string }) => q.topic === "design").text).toMatch(/modern/);

    expect(calls).toHaveLength(2);
    expect(calls[0].model).toBe("gemini-test-model");
    expect(calls[0].config.responseMimeType).toBe("application/json");
    expect(calls[0].config.responseSchema).toBeTruthy();
  });

  it("retries once on invalid JSON and then succeeds", async () => {
    script.push("not json", JSON.stringify({ items: [] }), JSON.stringify({ questions: [] }));
    const res = await post("Build a modern website quickly");
    expect(res.status).toBe(200);
    expect(calls).toHaveLength(3);
    // Questions the AI skipped fall back to templates, so none is lost.
    const data = await res.json();
    expect(data.questions.length).toBe(9);
  });

  it("returns a friendly 502 after two invalid outputs", async () => {
    script.push('{"wrong":1}', '{"wrong":2}');
    const res = await post("Build a modern website quickly");
    expect(res.status).toBe(502);
    const body = await res.json();
    expect(body.error.code).toBe("ai_invalid");
    expect(JSON.stringify(body)).not.toContain("test-key");
  });

  it("returns a 503 with the error text when the AI call fails, never the key", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    script.push(new Error("upstream exploded key=test-key"));
    const res = await post("Build a modern website quickly");
    expect(res.status).toBe(503);
    const text = await res.text();
    expect(text).not.toContain("test-key");
    expect(JSON.parse(text).error.detail).toBe("upstream exploded key=[redacted]");
    expect(JSON.stringify(spy.mock.calls)).not.toContain("test-key");
    spy.mockRestore();
  });

  describe("upstream errors", () => {
    let sleeps: number[];
    let errSpy: ReturnType<typeof vi.spyOn>;
    beforeEach(() => {
      sleeps = [];
      vi.spyOn(timing, "sleep").mockImplementation(async (ms) => {
        sleeps.push(ms);
      });
      errSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    });
    afterEach(() => vi.restoreAllMocks());

    it("retries a 429 once and succeeds", async () => {
      script.push(
        apiError(429, "Resource exhausted"),
        JSON.stringify({ items: [] }),
        JSON.stringify({ questions: [] }),
      );
      const res = await post("Build a modern website quickly");
      expect(res.status).toBe(200);
      expect(calls).toHaveLength(3);
      expect(sleeps).toHaveLength(1);
    });

    it("honours Gemini's retryDelay, capped at 10s", async () => {
      script.push(apiError(429, "Quota", ' "retryDelay": "7s"'), JSON.stringify({ items: [] }), JSON.stringify({ questions: [] }));
      await post("Build a modern website quickly");
      expect(sleeps).toEqual([7000]);
      sleeps.length = 0;
      script.push(apiError(429, "Quota", ' "retryDelay": "45s"'), JSON.stringify({ items: [] }), JSON.stringify({ questions: [] }));
      await post("Build a modern website quickly");
      expect(sleeps).toEqual([10000]);
    });

    it("returns a clear 429 'wait a minute' after the retry also fails", async () => {
      script.push(apiError(429, "Quota exceeded for test-key"), apiError(429, "Quota exceeded for test-key"));
      const res = await post("Build a modern website quickly");
      expect(res.status).toBe(429);
      expect(res.headers.get("Retry-After")).toBe("60");
      const body = await res.json();
      expect(body.error.code).toBe("ai_rate_limited");
      expect(body.error.message).toMatch(/too many requests.*wait a minute/i);
      expect(body.error.detail).toBe("Quota exceeded for [redacted]");
      expect(calls).toHaveLength(2);
      expect(JSON.stringify(errSpy.mock.calls)).not.toContain("test-key");
    });

    it("retries a 503 overload once, then explains it", async () => {
      const msg = "This model is currently experiencing high demand.";
      script.push(apiError(503, msg), apiError(503, msg));
      const res = await post("Build a modern website quickly");
      expect(res.status).toBe(503);
      const body = await res.json();
      expect(body.error.code).toBe("ai_busy");
      expect(body.error.detail).toBe(msg);
      expect(calls).toHaveLength(2);
    });

    it("does not retry a 404 and names the model", async () => {
      script.push(apiError(404, "This model models/gemini-test-model is no longer available"));
      const res = await post("Build a modern website quickly");
      expect(res.status).toBe(502);
      const body = await res.json();
      expect(body.error.code).toBe("ai_model");
      expect(body.error.message).toContain("gemini-test-model");
      expect(calls).toHaveLength(1);
      expect(sleeps).toHaveLength(0);
    });
  });
});
