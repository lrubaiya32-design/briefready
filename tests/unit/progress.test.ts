import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AiServiceError } from "@/lib/aiCall";
import { ApiError, CANCELLED, readProgressStream, requestAnalysis } from "@/lib/apiClient";
import { mockExtractor, mockWriter } from "@/lib/mock";
import { PipelineAborted, runPipeline, type PipelineStep } from "@/lib/pipeline";
import { AnalysisSchema } from "@/lib/schemas";

const gemini = vi.hoisted(() => ({ fail: false }));
vi.mock("@/lib/gemini", async (orig) => {
  const real = await orig<typeof import("@/lib/gemini")>();
  return {
    ...real,
    createGemini: () => ({
      extractor: {
        extract: async (r: string) => {
          if (gemini.fail) throw new AiServiceError("rate_limit", "Quota exceeded", 429, "test-model");
          return mockExtractor.extract(r);
        },
      },
      writer: mockWriter,
      transcribe: async () => ({ status: "ok", text: "" }),
    }),
  };
});

const { POST } = await import("@/app/api/analyse/route");

function stream(chunks: string[]): ReadableStream<Uint8Array> {
  const enc = new TextEncoder();
  return new ReadableStream({
    start(c) {
      for (const ch of chunks) c.enqueue(enc.encode(ch));
      c.close();
    },
  });
}

async function sampleAnalysis() {
  return runPipeline("Build a modern website quickly", { extractor: mockExtractor, writer: mockWriter, mode: "mock" });
}

describe("progress steps", () => {
  it("the pipeline reports its real steps in order", async () => {
    const steps: PipelineStep[] = [];
    await runPipeline("Build a modern website quickly", {
      extractor: mockExtractor,
      writer: mockWriter,
      mode: "mock",
      onStep: (s) => steps.push(s),
    });
    expect(steps).toEqual(["reading", "quotes", "gaps", "questions"]);
  });

  it("a cancelled analysis stops before the next AI call", async () => {
    const stop = new AbortController();
    const writer = { write: vi.fn(async () => []) };
    const extractor = {
      extract: async (r: string) => {
        stop.abort(); // the user presses Cancel while the AI reads
        return mockExtractor.extract(r);
      },
    };
    await expect(
      runPipeline("Build a modern website quickly", { extractor, writer, mode: "mock", signal: stop.signal }),
    ).rejects.toBeInstanceOf(PipelineAborted);
    expect(writer.write).not.toHaveBeenCalled();
  });
});

describe("reading the progress stream in the browser", () => {
  it("reports steps and returns the result, even when lines are split across chunks", async () => {
    const analysis = await sampleAnalysis();
    const text =
      ['{"type":"step","step":"reading"}', '{"type":"step","step":"quotes"}', JSON.stringify({ type: "result", analysis })].join(
        "\n",
      ) + "\n";
    const chunks = [text.slice(0, 10), text.slice(10, 50), text.slice(50, 200), text.slice(200)];
    const steps: string[] = [];
    const result = await readProgressStream(stream(chunks), (s) => steps.push(s));
    expect(steps).toEqual(["reading", "quotes"]);
    expect(result.confirmed[0].quote).toBe("website");
  });

  it("turns an error event into a clear message with details", async () => {
    const line = JSON.stringify({ type: "error", status: 429, error: { code: "ai_rate_limited", message: "Too many requests", detail: "Quota" } });
    const err = await readProgressStream(stream([line])).catch((e) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err.message).toBe("Too many requests");
    expect(err.code).toBe("ai_rate_limited");
    expect(err.detail).toBe("Quota");
  });

  it("never waits forever: a cut connection or garbage is an error", async () => {
    const cut = await readProgressStream(stream(['{"type":"step","step":"reading"}\n'])).catch((e) => e);
    expect(cut.code).toBe("stream_cut");
    const bad = await readProgressStream(stream(["{oops\n"])).catch((e) => e);
    expect(bad.code).toBe("bad_response");
    const wrong = await readProgressStream(stream(['{"type":"result","analysis":{"nope":1}}\n'])).catch((e) => e);
    expect(wrong.code).toBe("bad_response");
  });
});

describe("Cancel", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("aborts the request and says nothing was changed", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        (_url: string, init: RequestInit) =>
          new Promise((_resolve, reject) => {
            init.signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
          }),
      ),
    );
    const stop = new AbortController();
    const pending = requestAnalysis("Build a website", {}, { signal: stop.signal });
    stop.abort();
    const err = await pending.catch((e) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err.code).toBe(CANCELLED);
    expect(err.message).toBe("Cancelled. Nothing was changed.");
  });
});

describe("POST /api/analyse with progress (NDJSON)", () => {
  let ip = 0;
  const post = (body: unknown) =>
    POST(
      new Request("http://localhost/api/analyse", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          accept: "application/x-ndjson, application/json",
          "x-forwarded-for": `203.0.113.${++ip}`,
        },
        body: typeof body === "string" ? body : JSON.stringify(body),
      }),
    );

  beforeEach(() => {
    gemini.fail = false;
    vi.stubEnv("BRIEFREADY_FORCE_MOCK", "");
  });
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("streams each step, then the result (demo mode)", async () => {
    vi.stubEnv("GEMINI_API_KEY", "");
    const res = await post({ text: "Build a modern website quickly" });
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("application/x-ndjson");
    const lines = (await res.text()).trim().split("\n").map((l) => JSON.parse(l));
    expect(lines.filter((l) => l.type === "step").map((l) => l.step)).toEqual(["reading", "quotes", "gaps", "questions"]);
    const last = lines.at(-1);
    expect(last.type).toBe("result");
    expect(AnalysisSchema.parse(last.analysis).mode).toBe("mock");
  });

  it("an AI failure arrives as an error event with the usual message, never the key", async () => {
    vi.stubEnv("GEMINI_API_KEY", "secret-key-456");
    gemini.fail = true;
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await post({ text: "Build a modern website quickly" });
    const text = await res.text();
    spy.mockRestore();
    expect(text).not.toContain("secret-key-456");
    const last = JSON.parse(text.trim().split("\n").at(-1)!);
    expect(last).toMatchObject({ type: "error", status: 429, error: { code: "ai_rate_limited" } });
  });

  it("bad input is still a plain JSON error with the right status", async () => {
    const res = await post("{not json");
    expect(res.status).toBe(400);
    expect((await res.json()).error.code).toBe("bad_request");
  });
});
