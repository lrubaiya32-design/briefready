import { NextResponse } from "next/server";
import { AiOutputError } from "@/lib/aiJson";
import { getGeminiKey, getGeminiModel } from "@/lib/config";
import { createGemini, upstreamMessage, upstreamStatus } from "@/lib/gemini";
import { mockExtractor, mockWriter } from "@/lib/mock";
import { runPipeline } from "@/lib/pipeline";
import { clientIp, createRateLimiter } from "@/lib/rateLimit";
import { AnalyseRequestSchema, AnalysisSchema, MAX_INPUT_CHARS } from "@/lib/schemas";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
// Two Gemini calls (plus a possible retry each) can take 20-40s each under load.
// 300s is the Vercel Hobby maximum with Fluid compute.
export const maxDuration = 300;

const limiter = createRateLimiter(10, 60_000);

function error(status: number, code: string, message: string, headers?: HeadersInit, detail?: string) {
  return NextResponse.json({ error: { code, message, ...(detail ? { detail } : {}) } }, { status, headers });
}

/** Map a failed Gemini call to a clear status, code and message for the user. */
function aiFailure(upstream: number | undefined, model: string) {
  switch (upstream) {
    case 429:
      return {
        status: 429,
        code: "ai_rate_limited",
        message: "Too many requests to the AI service. Please wait a minute and try again.",
        headers: { "Retry-After": "60" },
      };
    case 503:
      return {
        status: 503,
        code: "ai_busy",
        message: "The AI model is overloaded right now. Please wait a minute and try again.",
        headers: { "Retry-After": "60" },
      };
    case 404:
      return {
        status: 502,
        code: "ai_model",
        message: `The AI model "${model}" is not available for this API key. Set GEMINI_MODEL to a supported model.`,
      };
    case 400:
    case 401:
    case 403:
      return {
        status: 502,
        code: "ai_rejected",
        message: "The AI service rejected the request. Check that GEMINI_API_KEY is valid and enabled.",
      };
    default:
      return {
        status: 503,
        code: "ai_failed",
        message: "The AI service could not be reached. Please try again in a moment.",
      };
  }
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
    // Show Gemini's own error text, but never the key.
    const redact = (s: string) => (key ? s.split(key).join("[redacted]") : s);
    const upstream = upstreamStatus(err);
    const detail = redact(upstreamMessage(err)).slice(0, 300);
    console.error(`analyse failed (upstream ${upstream ?? "n/a"}):`, redact(err instanceof Error ? err.message : String(err)));
    const f = aiFailure(upstream, model);
    return error(f.status, f.code, f.message, f.headers, detail);
  }
}
