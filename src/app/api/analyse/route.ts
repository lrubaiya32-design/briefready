import { NextResponse } from "next/server";
import { AiOutputError } from "@/lib/aiJson";
import { getGeminiKey, getGeminiModel } from "@/lib/config";
import { createGemini } from "@/lib/gemini";
import { mockExtractor, mockWriter } from "@/lib/mock";
import { runPipeline } from "@/lib/pipeline";
import { clientIp, createRateLimiter } from "@/lib/rateLimit";
import { AnalyseRequestSchema, AnalysisSchema, MAX_INPUT_CHARS } from "@/lib/schemas";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const limiter = createRateLimiter(10, 60_000);

function error(status: number, code: string, message: string, headers?: HeadersInit) {
  return NextResponse.json({ error: { code, message } }, { status, headers });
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
  const engines = key
    ? { ...createGemini(key, getGeminiModel()), mode: "ai" as const }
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
    // Do not leak internals (or anything key-related) to the client.
    const detail = err instanceof Error ? err.message : "unknown error";
    console.error("analyse failed:", key ? detail.split(key).join("[redacted]") : detail);
    return error(503, "ai_failed", "The AI service could not be reached. Please try again in a moment.");
  }
}
