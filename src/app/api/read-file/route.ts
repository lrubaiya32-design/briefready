/**
 * POST /api/read-file: read the text in a screenshot or PDF.
 * The file is checked, sent to the AI for transcription, and forgotten:
 * nothing is stored. Text files and emails are read in the browser instead.
 */
import { NextResponse } from "next/server";
import { AiOutputError } from "@/lib/aiJson";
import { aiErrorResponse, errorResponse } from "@/lib/apiErrors";
import { getGeminiKey, getGeminiModel } from "@/lib/config";
import {
  checkFile,
  FILE_MESSAGES,
  isEncryptedPdf,
  MAX_FILE_BYTES,
  readPngText,
  SNIFFED_MIME,
  sniffType,
  tidyFileText,
} from "@/lib/files";
import { createGemini } from "@/lib/gemini";
import { clientIp, createRateLimiter, perMinuteLimit } from "@/lib/rateLimit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
// One transcription call: 60s per attempt, one retry and fallback models.
export const maxDuration = 300;

const limiter = createRateLimiter(perMinuteLimit(6), 60_000);

export async function POST(req: Request) {
  const rl = limiter.check(clientIp(req.headers));
  if (!rl.ok) {
    return errorResponse(
      429,
      "rate_limited",
      `Too many files in a short time. Please wait ${rl.retryAfterSec} seconds and try again.`,
      { "Retry-After": String(rl.retryAfterSec) },
    );
  }

  const declared = Number(req.headers.get("content-length") ?? "0");
  if (declared > MAX_FILE_BYTES + 64 * 1024) {
    return errorResponse(413, "too_big", FILE_MESSAGES.tooBig(declared));
  }

  let file: File;
  try {
    const form = await req.formData();
    const f = form.get("file");
    if (!(f instanceof File)) return errorResponse(400, "bad_request", "No file was sent.");
    file = f;
  } catch {
    return errorResponse(400, "bad_request", "Could not read the uploaded file.");
  }

  const check = checkFile(file);
  if (!check.ok) {
    const code = file.size === 0 ? "empty" : file.size > MAX_FILE_BYTES ? "too_big" : "wrong_type";
    return errorResponse(code === "too_big" ? 413 : 415, code, check.message);
  }
  if (check.kind !== "image" && check.kind !== "pdf") {
    // .txt and .eml are read in the browser.
    return errorResponse(415, "wrong_type", FILE_MESSAGES.wrongType);
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  const sniffed = sniffType(bytes);
  if (!sniffed || (check.kind === "pdf") !== (sniffed === "pdf")) {
    return errorResponse(415, "not_what_it_says", FILE_MESSAGES.notWhatItSays);
  }
  if (sniffed === "pdf" && isEncryptedPdf(bytes)) {
    return errorResponse(422, "pdf_locked", FILE_MESSAGES.pdfLocked);
  }

  const key = getGeminiKey();
  if (!key) {
    // Demo mode: no AI. A PNG with its text stored inside (our test fixture) can still be read.
    const embedded = sniffed === "png" ? readPngText(bytes) : null;
    if (embedded) return NextResponse.json({ text: tidyFileText(embedded), mode: "mock" });
    return errorResponse(501, "needs_ai", FILE_MESSAGES.needsAi);
  }

  const model = getGeminiModel();
  try {
    const out = await createGemini(key, model).transcribe(Buffer.from(bytes), SNIFFED_MIME[sniffed]);
    const text = tidyFileText(out.text);
    if (out.status === "unreadable") return errorResponse(422, "unreadable", FILE_MESSAGES.unreadable);
    if (out.status === "no_text" || !text) return errorResponse(422, "no_text", FILE_MESSAGES.noText);
    return NextResponse.json({ text, mode: "ai" });
  } catch (err) {
    if (err instanceof AiOutputError) {
      return errorResponse(502, "ai_invalid", FILE_MESSAGES.failed);
    }
    return aiErrorResponse(err, key, model, "read-file");
  }
}
