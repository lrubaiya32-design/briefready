/**
 * Simple in-memory sliding-window rate limiter, keyed by client IP.
 * Good enough for one server instance; on serverless each warm instance
 * keeps its own window (see DECISIONS.md).
 */
export interface RateLimiter {
  check(key: string, now?: number): { ok: boolean; retryAfterSec: number };
}

export function createRateLimiter(limit: number, windowMs: number): RateLimiter {
  const hits = new Map<string, number[]>();

  return {
    check(key, now = Date.now()) {
      const since = now - windowMs;
      const list = (hits.get(key) ?? []).filter((t) => t > since);
      if (list.length >= limit) {
        hits.set(key, list);
        const retryAfterSec = Math.max(1, Math.ceil((list[0] + windowMs - now) / 1000));
        return { ok: false, retryAfterSec };
      }
      list.push(now);
      hits.set(key, list);
      // Keep memory bounded.
      if (hits.size > 5000) {
        for (const [k, v] of hits) {
          if (v.every((t) => t <= since)) hits.delete(k);
        }
      }
      return { ok: true, retryAfterSec: 0 };
    },
  };
}

export function clientIp(headers: Headers): string {
  const fwd = headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0].trim() || "unknown";
  return headers.get("x-real-ip")?.trim() || "unknown";
}

/**
 * Requests per minute per IP. BRIEFREADY_RATE_LIMIT_PER_MIN overrides the
 * default (the end-to-end tests run many analyses from one address).
 */
export function perMinuteLimit(defaultLimit: number): number {
  const n = Number(process.env.BRIEFREADY_RATE_LIMIT_PER_MIN);
  return Number.isInteger(n) && n > 0 ? n : defaultLimit;
}
