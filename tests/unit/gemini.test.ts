import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/** Fake Gemini SDK: each call pops the next scripted response text. */
const script: Array<string | Error | "HANG"> = [];
const calls: Array<{ model: string; config: Record<string, unknown> }> = [];

vi.mock("@google/genai", () => {
  class GoogleGenAI {
    models = {
      generateContent: async (req: { model: string; config: Record<string, unknown> }) => {
        calls.push(req);
        const next = script.shift();
        if (next === "HANG") return new Promise(() => {}); // never answers
        if (next instanceof Error) throw next;
        return { text: next };
      },
    };
  }
  const Type = { OBJECT: "OBJECT", ARRAY: "ARRAY", STRING: "STRING" };
  return { GoogleGenAI, Type };
});

const { POST } = await import("@/app/api/analyse/route");
const { aiTiming, resetModelCooldowns } = await import("@/lib/aiCall");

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

  describe("upstream errors: retry, fallback, messages", () => {
    let sleeps: number[];
    let errSpy: ReturnType<typeof vi.spyOn>;
    const ok = () => [JSON.stringify({ items: [] }), JSON.stringify({ questions: [] })];
    const models = () => calls.map((c) => c.model);
    beforeEach(() => {
      sleeps = [];
      resetModelCooldowns();
      vi.spyOn(aiTiming, "sleep").mockImplementation(async (ms: number) => {
        sleeps.push(ms);
      });
      errSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    });
    afterEach(() => vi.restoreAllMocks());

    it("retries a 429 once on the same model and succeeds", async () => {
      script.push(apiError(429, "Resource exhausted"), ...ok());
      const res = await post("Build a modern website quickly");
      expect(res.status).toBe(200);
      expect(models()).toEqual(["gemini-test-model", "gemini-test-model", "gemini-test-model"]);
      expect(sleeps).toEqual([aiTiming.retryBackoffMs]);
    });

    it("falls back to gemini-3.6-flash after a 429 retry also fails", async () => {
      script.push(apiError(429, "Quota"), apiError(429, "Quota"), ...ok());
      const res = await post("Build a modern website quickly");
      expect(res.status).toBe(200);
      expect((await res.json()).mode).toBe("ai");
      // The question writer goes straight to the working model (primary is cooling down).
      expect(models()).toEqual(["gemini-test-model", "gemini-test-model", "gemini-3.6-flash", "gemini-3.6-flash"]);
    });

    it("falls back on 404 without retrying the same model", async () => {
      script.push(apiError(404, "models/gemini-test-model is not found"), ...ok());
      const res = await post("Build a modern website quickly");
      expect(res.status).toBe(200);
      expect(models().slice(0, 2)).toEqual(["gemini-test-model", "gemini-3.6-flash"]);
      expect(sleeps).toHaveLength(0);
    });

    it("falls back on a 403 that is about the model, then to gemini-3.5-flash-lite", async () => {
      script.push(
        apiError(403, "Permission denied on this model"),
        apiError(404, "not found"),
        ...ok(),
      );
      const res = await post("Build a modern website quickly");
      expect(res.status).toBe(200);
      expect(models().slice(0, 3)).toEqual(["gemini-test-model", "gemini-3.6-flash", "gemini-3.5-flash-lite"]);
    });

    it("falls back when a model does not answer within the timeout", async () => {
      vi.spyOn(aiTiming, "callTimeoutMs", "get").mockReturnValue(20);
      script.push("HANG", ...ok());
      const res = await post("Build a modern website quickly");
      expect(res.status).toBe(200);
      expect(models().slice(0, 2)).toEqual(["gemini-test-model", "gemini-3.6-flash"]);
      expect(calls[0].config.abortSignal).toBeInstanceOf(AbortSignal);
      expect((calls[0].config.abortSignal as AbortSignal).aborted).toBe(true);
    });

    it("says 'too many requests, wait a minute' when every model is rate limited", async () => {
      for (let i = 0; i < 6; i++) script.push(apiError(429, "Quota exceeded for test-key"));
      const res = await post("Build a modern website quickly");
      expect(res.status).toBe(429);
      expect(res.headers.get("Retry-After")).toBe("60");
      const body = await res.json();
      expect(body.error.code).toBe("ai_rate_limited");
      expect(body.error.message).toBe("Too many requests right now. Please wait a minute and try again.");
      expect(body.error.detail).toBe("Quota exceeded for [redacted]");
      expect(calls).toHaveLength(6); // 3 models x (try + one retry)
      expect(JSON.stringify(errSpy.mock.calls)).not.toContain("test-key");
      expect(JSON.stringify(errSpy.mock.calls)).toContain("status=429");
    });

    it("says the key is not valid on a bad key, without trying other models", async () => {
      script.push(apiError(400, "API key not valid. Please pass a valid API key.", " API_KEY_INVALID"));
      const res = await post("Build a modern website quickly");
      expect(res.status).toBe(502);
      const body = await res.json();
      expect(body.error.code).toBe("ai_bad_key");
      expect(body.error.message).toBe("The AI key is not valid. Check GEMINI_API_KEY.");
      expect(calls).toHaveLength(1);
    });

    it("uses the friendly message for anything else (e.g. 503 everywhere)", async () => {
      for (let i = 0; i < 6; i++) script.push(apiError(503, "This model is currently experiencing high demand."));
      const res = await post("Build a modern website quickly");
      expect(res.status).toBe(503);
      const body = await res.json();
      expect(body.error.code).toBe("ai_failed");
      expect(body.error.message).toBe("The AI service could not be reached. Please try again in a moment.");
      expect(body.error.detail).toBe("This model is currently experiencing high demand.");
    });
  });
});
