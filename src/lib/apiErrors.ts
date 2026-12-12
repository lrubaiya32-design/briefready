/** JSON error responses shared by the API routes. SERVER ONLY. */
import { NextResponse } from "next/server";
import { AI_MESSAGES, AiServiceError, upstreamMessage, upstreamStatus } from "./aiCall";

export function errorResponse(
  status: number,
  code: string,
  message: string,
  headers?: HeadersInit,
  detail?: string,
) {
  return NextResponse.json({ error: { code, message, ...(detail ? { detail } : {}) } }, { status, headers });
}

/** Map a failed Gemini call to a clear status, code and message for the user. */
export function aiFailure(err: AiServiceError) {
  if (err.kind === "rate_limit") {
    return {
      status: 429,
      code: "ai_rate_limited",
      message: AI_MESSAGES.rateLimited,
      headers: { "Retry-After": "60" } as HeadersInit,
    };
  }
  if (err.kind === "bad_key") {
    return { status: 502, code: "ai_bad_key", message: AI_MESSAGES.badKey };
  }
  if (err.kind === "timeout") {
    return {
      status: 504,
      code: "ai_timeout",
      message: "The AI took too long to answer. Please try again in a moment.",
    };
  }
  return { status: 503, code: "ai_failed", message: AI_MESSAGES.failed };
}

/** Log the real error (key removed) and answer with a clear message. */
export function aiErrorResponse(err: unknown, key: string | undefined, model: string, what: string) {
  const redact = (t: string) => (key ? t.split(key).join("[redacted]") : t);
  const svc =
    err instanceof AiServiceError
      ? err
      : new AiServiceError("other", redact(upstreamMessage(err)).slice(0, 300), upstreamStatus(err), model);
  console.error(
    `${what} failed: kind=${svc.kind} status=${svc.status ?? "n/a"} model=${svc.model}:`,
    redact(svc.detail),
  );
  const f = aiFailure(svc);
  return errorResponse(f.status, f.code, f.message, "headers" in f ? f.headers : undefined, redact(svc.detail));
}
