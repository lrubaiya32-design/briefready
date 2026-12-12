/** Browser-side calls to our API routes, with a timeout and clear messages. */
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
    if (controller.signal.aborted) {
      throw new ApiError("This is taking too long. Please try again in a moment.", "client_timeout");
    }
    const offline = typeof navigator !== "undefined" && navigator.onLine === false;
    throw new ApiError(
      offline ? OFFLINE : "Could not reach BriefReady. Check your connection and try again.",
      "network",
      err instanceof Error ? err.message : undefined,
    );
  } finally {
    clearTimeout(timer);
  }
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

export async function requestAnalysis(text: string, opts: AnalyseOptions = {}): Promise<Analysis> {
  const data = await call("/api/analyse", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text, ...opts }),
  });
  const parsed = AnalysisSchema.safeParse(data);
  if (!parsed.success) {
    throw new ApiError("The server sent an answer we could not read. Please try again.", "bad_response");
  }
  return parsed.data;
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
