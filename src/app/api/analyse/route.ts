import { NextResponse } from "next/server";
import { AI_MESSAGES, AiServiceError, upstreamMessage, upstreamStatus } from "@/lib/aiCall";
import { AiOutputError } from "@/lib/aiJson";
import { getGeminiKey, getGeminiModel } from "@/lib/config";
import { createGemini } from "@/lib/gemini";
import { mockExtractor, mockWriter } from "@/lib/mock";
import { runPipeline } from "@/lib/pipeline";
import { clientIp, createRateLimiter } from "@/lib/rateLimit";
import { AnalyseRequestSchema, AnalysisSchema, MAX_INPUT_CHARS } from "@/lib/schemas";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
// Two Gemini calls, each with a 30s per-attempt timeout, one retry and up to two
// fallback models. 300s is the Vercel Hobby maximum with Fluid compute (deploys fine).
export const maxDuration = 300;

const limiter = createRateLimiter(10, 60_000);

function error(status: number, code: string, message: string, headers?: HeadersInit, detail?: string) {
  return NextResponse.json({ error: { code, message, ...(detail ? { detail } : {}) } }, { status, headers });
}

/** Map a failed Gemini call to a clear status, code and message for the user. */
function aiFailure(err: AiServiceError) {
  if (err.kind === "rate_limit") {
    return { status: 429, code: "ai_rate_limited", message: AI_MESSAGES.rateLimited, headers: { "Retry-After": "60" } };
  }
  if (err.kind === "bad_key") {
    return { status: 502, code: "ai_bad_key", message: AI_MESSAGES.badKey };
  }
  return { status: 503, code: "ai_failed", message: AI_MESSAGES.failed };
}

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

  try {
    const analysis = await runPipeline(parsed.data.text, engines);
    return NextResponse.json(AnalysisSchema.parse(analysis));
  } catch (err) {
    if (err instanceof AiOutputError) {
      return error(
        502,
        "ai_invalid",
        "The AI returned an answer we could not read, even after a retry. Please try again.",
      );
    }
    // Log the real error for Vercel Logs and show Gemini's text, never the key.
    const redact = (t: string) => (key ? t.split(key).join("[redacted]") : t);
    const svc =
      err instanceof AiServiceError
        ? err
        : new AiServiceError("other", redact(upstreamMessage(err)).slice(0, 300), upstreamStatus(err), model);
    console.error(`analyse failed: kind=${svc.kind} status=${svc.status ?? "n/a"} model=${svc.model}:`, redact(svc.detail));
    const f = aiFailure(svc);
    return error(f.status, f.code, f.message, "headers" in f ? f.headers : undefined, redact(svc.detail));
  }
}
