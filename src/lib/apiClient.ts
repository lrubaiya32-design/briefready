/** Browser-side calls to our API routes, with a timeout and clear messages. */
import { PIPELINE_STEPS, type PipelineStep } from "./pipeline";
import { AnalysisSchema, type Analysis } from "./schemas";
import type { Lang } from "./lang";
import type { ProjectType } from "./topics";

/** The server may try several models; give it a little longer than its own limits. */
export const CLIENT_TIMEOUT_MS = 150_000;

export class ApiError extends Error {
  constructor(
    message: string,
    readonly code: string,
    /** Technical detail, shown only under "Details". */
    readonly detail?: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

const OFFLINE = "You seem to be offline. Check your internet connection and try again.";

async function call(url: string, init: RequestInit): Promise<unknown> {
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    throw new ApiError(OFFLINE, "offline");
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), CLIENT_TIMEOUT_MS);
  let res: Response;
  try {
    res = await fetch(url, { ...init, signal: controller.signal });
  } catch (err) {
    throw networkError(err, controller.signal.aborted, false);
  } finally {
    clearTimeout(timer);
  }
  return readJson(res);
}

/** The JSON body of a response; a failed status becomes an ApiError with the server's message. */
async function readJson(res: Response): Promise<unknown> {
  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    /* handled below */
  }
  if (!res.ok) {
    const e =
      data && typeof data === "object" && "error" in data
        ? (data as { error?: { message?: string; detail?: string; code?: string } }).error
        : undefined;
    throw new ApiError(
      e?.message || "Something went wrong. Please try again.",
      e?.code || `http_${res.status}`,
      e?.detail,
    );
  }
  return data;
}

export interface AnalyseOptions {
  projectType?: ProjectType;
  questionLang?: Lang;
}

const BAD_RESPONSE = "The server sent an answer we could not read. Please try again.";
export const CANCELLED = "cancelled";

export interface ProgressHooks {
  /** Called as the server starts each step of the analysis. */
  onStep?: (step: PipelineStep) => void;
  /** Abort to cancel: the request stops and nothing changes. */
  signal?: AbortSignal;
}

function asAnalysis(data: unknown): Analysis {
  const parsed = AnalysisSchema.safeParse(data);
  if (!parsed.success) throw new ApiError(BAD_RESPONSE, "bad_response");
  return parsed.data;
}

/**
 * Read the server's progress stream: one JSON object per line
 * ({type: "step"}, then {type: "result"} or {type: "error"}).
 */
export async function readProgressStream(
  body: ReadableStream<Uint8Array>,
  onStep?: (step: PipelineStep) => void,
): Promise<Analysis> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  const handle = (line: string): Analysis | null => {
    if (!line.trim()) return null;
    let event: { type?: string; step?: string; analysis?: unknown; error?: { message?: string; code?: string; detail?: string } };
    try {
      event = JSON.parse(line);
    } catch {
      throw new ApiError(BAD_RESPONSE, "bad_response");
    }
    if (event.type === "step" && (PIPELINE_STEPS as readonly string[]).includes(event.step ?? "")) {
      onStep?.(event.step as PipelineStep);
      return null;
    }
    if (event.type === "result") return asAnalysis(event.analysis);
    if (event.type === "error") {
      throw new ApiError(
        event.error?.message || "Something went wrong. Please try again.",
        event.error?.code || "stream_error",
        event.error?.detail,
      );
    }
    return null;
  };
  for (;;) {
    const { value, done } = await reader.read();
    if (value) buffer += decoder.decode(value, { stream: true });
    if (done) buffer += decoder.decode();
    let nl: number;
    while ((nl = buffer.indexOf("\n")) >= 0) {
      const line = buffer.slice(0, nl);
      buffer = buffer.slice(nl + 1);
      const result = handle(line);
      if (result) {
        void reader.cancel().catch(() => {});
        return result;
      }
    }
    if (done) {
      const result = handle(buffer);
      if (result) return result;
      // The connection closed without a result: never leave the page waiting.
      throw new ApiError("The connection was cut before the result arrived. Please try again.", "stream_cut");
    }
  }
}

export async function requestAnalysis(
  text: string,
  opts: AnalyseOptions = {},
  hooks: ProgressHooks = {},
): Promise<Analysis> {
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    throw new ApiError(OFFLINE, "offline");
  }
  const timeout = new AbortController();
  const timer = setTimeout(() => timeout.abort(), CLIENT_TIMEOUT_MS);
  const onCancel = () => timeout.abort();
  hooks.signal?.addEventListener("abort", onCancel, { once: true });
  const cancelled = () => hooks.signal?.aborted === true;
  try {
    let res: Response;
    try {
      res = await fetch("/api/analyse", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/x-ndjson, application/json" },
        body: JSON.stringify({ text, ...opts }),
        signal: timeout.signal,
      });
    } catch (err) {
      throw networkError(err, timeout.signal.aborted, cancelled());
    }
    const type = res.headers.get("content-type") ?? "";
    if (res.ok && type.includes("application/x-ndjson") && res.body) {
      try {
        return await readProgressStream(res.body, hooks.onStep);
      } catch (err) {
        if (err instanceof ApiError) throw err;
        throw networkError(err, timeout.signal.aborted, cancelled());
      }
    }
    return asAnalysis(await readJson(res));
  } finally {
    clearTimeout(timer);
    hooks.signal?.removeEventListener("abort", onCancel);
  }
}

function networkError(err: unknown, aborted: boolean, cancelled: boolean): ApiError {
  if (cancelled) return new ApiError("Cancelled. Nothing was changed.", CANCELLED);
  if (aborted) return new ApiError("This is taking too long. Please try again in a moment.", "client_timeout");
  const offline = typeof navigator !== "undefined" && navigator.onLine === false;
  return new ApiError(
    offline ? OFFLINE : "Could not reach BriefReady. Check your connection and try again.",
    "network",
    err instanceof Error ? err.message : undefined,
  );
}

export async function requestFileText(file: File): Promise<string> {
  const form = new FormData();
  form.append("file", file);
  const data = await call("/api/read-file", { method: "POST", body: form });
  const text = data && typeof data === "object" && "text" in data ? (data as { text: unknown }).text : null;
  if (typeof text !== "string") {
    throw new ApiError("The server sent an answer we could not read. Please try again.", "bad_response");
  }
  return text;
}
