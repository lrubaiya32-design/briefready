import { NextResponse } from "next/server";
import { AiOutputError } from "@/lib/aiJson";
import { aiErrorResponse, errorResponse } from "@/lib/apiErrors";
import { getGeminiKey, getGeminiModel } from "@/lib/config";
import { createGemini } from "@/lib/gemini";
import { mockExtractor, mockWriter } from "@/lib/mock";
import { PipelineAborted, runPipeline, type PipelineStep } from "@/lib/pipeline";
import { clientIp, createRateLimiter, perMinuteLimit } from "@/lib/rateLimit";
import { AnalyseRequestSchema, AnalysisSchema, MAX_INPUT_CHARS } from "@/lib/schemas";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
// Two Gemini calls, each with a 30s per-attempt timeout, one retry and up to two
// fallback models. 300s is the Vercel Hobby maximum with Fluid compute (deploys fine).
export const maxDuration = 300;

const limiter = createRateLimiter(perMinuteLimit(10), 60_000);

const error = errorResponse;

export async function POST(req: Request) {
  const rl = limiter.check(clientIp(req.headers));
  if (!rl.ok) {
    return error(
      429,
      "rate_limited",
      `Too many requests. Please wait ${rl.retryAfterSec} seconds and try again.`,
      { "Retry-After": String(rl.retryAfterSec) },
    );
  }

  let raw: string;
  try {
    raw = await req.text();
  } catch {
    return error(400, "bad_request", "Could not read the request.");
  }
  // JSON overhead aside, the body can never legitimately be much bigger than the text limit.
  if (raw.length > MAX_INPUT_CHARS * 4 + 1000) {
    return error(413, "too_long", `The request is too long (max ${MAX_INPUT_CHARS} characters).`);
  }

  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return error(400, "bad_request", "The request body must be JSON.");
  }
  const parsed = AnalyseRequestSchema.safeParse(body);
  if (!parsed.success) {
    const tooLong = parsed.error.issues.some((i) => i.code === "too_big");
    const message = parsed.error.issues[0]?.message ?? "Invalid input.";
    return error(tooLong ? 413 : 400, tooLong ? "too_long" : "bad_request", message);
  }

  const key = getGeminiKey();
  const model = getGeminiModel();
  const engines = key
    ? { ...createGemini(key, model), mode: "ai" as const }
    : { extractor: mockExtractor, writer: mockWriter, mode: "mock" as const };

  const run = (onStep?: (s: PipelineStep) => void, signal?: AbortSignal) =>
    runPipeline(parsed.data.text, {
      ...engines,
      projectType: parsed.data.projectType,
      questionLang: parsed.data.questionLang,
      onStep,
      signal,
    }).then((a) => AnalysisSchema.parse(a));

  const failure = (err: unknown) => {
    if (err instanceof AiOutputError) {
      return error(
        502,
        "ai_invalid",
        "The AI returned an answer we could not read, even after a retry. Please try again.",
      );
    }
    // Log the real error for Vercel Logs and show Gemini's text, never the key.
    return aiErrorResponse(err, key, model, "analyse");
  };

  // The page asks for progress: one JSON object per line, as each step starts,
  // then the result (or the error). Anyone else gets the plain JSON answer.
  if ((req.headers.get("accept") ?? "").includes(NDJSON)) {
    return streamAnalysis(run, failure, req.signal);
  }
  try {
    return NextResponse.json(await run());
  } catch (err) {
    return failure(err);
  }
}

const NDJSON = "application/x-ndjson";

function streamAnalysis(
  run: (onStep: (s: PipelineStep) => void, signal: AbortSignal) => Promise<unknown>,
  failure: (err: unknown) => Response,
  requestSignal: AbortSignal,
): Response {
  const stop = new AbortController();
  requestSignal.addEventListener("abort", () => stop.abort(), { once: true });
  const encoder = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: object) => {
        if (stop.signal.aborted) return;
        try {
          controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
        } catch {
          stop.abort(); // the browser went away
        }
      };
      try {
        const analysis = await run((step) => send({ type: "step", step }), stop.signal);
        send({ type: "result", analysis });
      } catch (err) {
        if (!(err instanceof PipelineAborted)) {
          const res = failure(err);
          send({ type: "error", status: res.status, ...((await res.json()) as object) });
        }
      } finally {
        try {
          controller.close();
        } catch {
          /* already closed */
        }
      }
    },
    cancel() {
      stop.abort(); // the user pressed Cancel or left the page: skip the next AI call
    },
  });
  return new Response(body, {
    headers: {
      "Content-Type": `${NDJSON}; charset=utf-8`,
      "Cache-Control": "no-cache, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
}
