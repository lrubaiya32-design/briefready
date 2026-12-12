/**
 * Resilient AI calls: per-call timeout, one retry on 429/503, and a model
 * fallback chain. SDK-independent so it can be unit-tested without Gemini.
 * SERVER ONLY.
 */

/** User-facing messages for AI failures. */
export const AI_MESSAGES = {
  rateLimited: "Too many requests right now. Please wait a minute and try again.",
  badKey: "The AI key is not valid. Check GEMINI_API_KEY.",
  failed: "The AI service could not be reached. Please try again in a moment.",
} as const;

/** Tried in order after the configured model (duplicates are skipped). */
export const FALLBACK_MODELS = ["gemini-3.6-flash", "gemini-3.5-flash-lite"] as const;

export type AiErrorKind =
  | "rate_limit" // 429
  | "overloaded" // 503 "high demand"
  | "model_unavailable" // 404, or 403 for a model the project cannot use
  | "bad_key" // 401, or 400/403 that says the API key is invalid
  | "timeout" // no answer within the per-call timeout
  | "other";

/** The final error after every retry and fallback failed. */
export class AiServiceError extends Error {
  constructor(
    readonly kind: AiErrorKind,
    /** Gemini's own error text (already redacted). */
    readonly detail: string,
    readonly status: number | undefined,
    readonly model: string,
  ) {
    super(`${kind} (status ${status ?? "n/a"}, model ${model}): ${detail}`);
    this.name = "AiServiceError";
  }
}

export class AiTimeoutError extends Error {
  constructor(ms: number) {
    super(`No answer from the AI within ${Math.round(ms / 1000)}s`);
    this.name = "AiTimeoutError";
  }
}

/** Tunables, swappable in tests so nothing waits for real. */
export const aiTiming = {
  /** Per-attempt limit. gemini-3.8-flash can take ~50s under load; better to fall back. */
  callTimeoutMs: 30_000,
  /** Short backoff before the one retry on 429/503. */
  retryBackoffMs: 1_500,
  /** A model that failed with a fallback-worthy error is skipped for this long. */
  cooldownMs: 60_000,
  sleep: (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)),
  now: () => Date.now(),
};

/** model -> time until which it is skipped (shared across requests in one server instance). */
const cooldownUntil = new Map<string, number>();

export function resetModelCooldowns() {
  cooldownUntil.clear();
}

/** HTTP status of an SDK error (ApiError has a numeric `status`), if any. */
export function upstreamStatus(err: unknown): number | undefined {
  if (err && typeof err === "object" && "status" in err) {
    const s = (err as { status: unknown }).status;
    if (typeof s === "number") return s;
  }
  return undefined;
}

/** Gemini's human-readable error text. The SDK message is often a JSON body. */
export function upstreamMessage(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  try {
    const parsed = JSON.parse(raw) as { error?: { message?: unknown } };
    if (typeof parsed?.error?.message === "string") return parsed.error.message;
  } catch {
    /* not JSON: use as-is */
  }
  return raw;
}

const KEY_PROBLEM = /api[ _-]?key|API_KEY_INVALID|unregistered callers|credential|unauthenticated/i;

export function classifyAiError(err: unknown): AiErrorKind {
  if (err instanceof AiTimeoutError) return "timeout";
  const status = upstreamStatus(err);
  const text = err instanceof Error ? err.message : String(err);
  if (status === 429) return "rate_limit";
  if (status === 503) return "overloaded";
  if (status === 404) return "model_unavailable";
  if (status === 401) return "bad_key";
  if (status === 400 || status === 403) {
    if (KEY_PROBLEM.test(text)) return "bad_key";
    return status === 403 ? "model_unavailable" : "other";
  }
  return "other";
}

const RETRY_SAME_MODEL: ReadonlySet<AiErrorKind> = new Set(["rate_limit", "overloaded"]);
const TRY_NEXT_MODEL: ReadonlySet<AiErrorKind> = new Set([
  "rate_limit",
  "overloaded",
  "model_unavailable",
  "timeout",
]);

/** The configured model first, then the fallbacks; models cooling down go last. */
export function modelChain(primary: string, now = aiTiming.now()): string[] {
  const all = [primary, ...FALLBACK_MODELS.filter((m) => m !== primary)];
  const ready = all.filter((m) => (cooldownUntil.get(m) ?? 0) <= now);
  const cooling = all.filter((m) => !ready.includes(m));
  return [...ready, ...cooling];
}

function withTimeout<T>(run: (signal: AbortSignal) => Promise<T>, ms: number): Promise<T> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new AiTimeoutError(ms));
    }, ms);
  });
  return Promise.race([run(controller.signal), timeout]).finally(() => clearTimeout(timer));
}

export interface RunOptions {
  primaryModel: string;
  /** Removes secrets from any text before it is logged or returned. */
  redact: (s: string) => string;
  log?: (msg: string) => void;
  /** Per-attempt limit for this call (default aiTiming.callTimeoutMs). */
  callTimeoutMs?: number;
}

/**
 * Call `attempt(model, signal)` along the model chain:
 * - 429/503: wait a short backoff and retry the same model once;
 * - 429/503/404/403-model/timeout: move on to the next model;
 * - bad key / anything else: stop at once.
 * Throws AiServiceError when nothing worked.
 */
export async function runWithFallback<T>(
  attempt: (model: string, signal: AbortSignal) => Promise<T>,
  { primaryModel, redact, log = (m) => console.error(m), callTimeoutMs }: RunOptions,
): Promise<T> {
  let last: { kind: AiErrorKind; err: unknown; model: string } | undefined;
  let sawRateLimit = false;

  for (const model of modelChain(primaryModel)) {
    for (let tryNo = 1; tryNo <= 2; tryNo++) {
      try {
        return await withTimeout((signal) => attempt(model, signal), callTimeoutMs ?? aiTiming.callTimeoutMs);
      } catch (err) {
        const kind = classifyAiError(err);
        const status = upstreamStatus(err);
        log(
          `[gemini] model=${model} try=${tryNo} status=${status ?? "n/a"} kind=${kind}: ${redact(
            err instanceof Error ? err.message : String(err),
          ).slice(0, 500)}`,
        );
        last = { kind, err, model };
        if (kind === "rate_limit") sawRateLimit = true;
        if (tryNo === 1 && RETRY_SAME_MODEL.has(kind)) {
          await aiTiming.sleep(aiTiming.retryBackoffMs);
          continue;
        }
        break;
      }
    }
    if (!last || !TRY_NEXT_MODEL.has(last.kind)) break;
    cooldownUntil.set(model, aiTiming.now() + aiTiming.cooldownMs);
  }

  const final = last!;
  // If any model said "rate limited", that is the most useful thing to tell the user.
  const kind = final.kind !== "bad_key" && sawRateLimit ? "rate_limit" : final.kind;
  throw new AiServiceError(
    kind,
    redact(upstreamMessage(final.err)).slice(0, 300),
    upstreamStatus(final.err),
    final.model,
  );
}
