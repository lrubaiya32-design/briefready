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

  it("returns a friendly 503 when the AI call fails, without leaking details", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    script.push(new Error("upstream exploded key=test-key"));
    const res = await post("Build a modern website quickly");
    expect(res.status).toBe(503);
    const text = await res.text();
    expect(text).not.toContain("test-key");
    expect(text).not.toContain("exploded");
    spy.mockRestore();
  });
});
