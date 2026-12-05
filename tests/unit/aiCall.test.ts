import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  AiServiceError,
  AiTimeoutError,
  aiTiming,
  classifyAiError,
  modelChain,
  resetModelCooldowns,
  runWithFallback,
  upstreamMessage,
} from "@/lib/aiCall";

const apiError = (status: number, message: string) =>
  Object.assign(new Error(JSON.stringify({ error: { code: status, message } })), { status });

describe("classifyAiError", () => {
  it.each([
    [apiError(429, "Resource exhausted"), "rate_limit"],
    [apiError(503, "high demand"), "overloaded"],
    [apiError(404, "model not found"), "model_unavailable"],
    [apiError(403, "Permission denied for this model"), "model_unavailable"],
    [apiError(403, "Method doesn't allow unregistered callers"), "bad_key"],
    [apiError(401, "Request had invalid authentication credentials"), "bad_key"],
    [apiError(400, "API key not valid. Please pass a valid API key."), "bad_key"],
    [apiError(400, "Invalid JSON payload"), "other"],
    [new AiTimeoutError(30_000), "timeout"],
    [new Error("fetch failed"), "other"],
  ])("%s -> %s", (err, kind) => {
    expect(classifyAiError(err)).toBe(kind);
  });
});

describe("upstreamMessage", () => {
  it("unwraps the JSON body the SDK puts in error.message", () => {
    expect(upstreamMessage(apiError(503, "busy"))).toBe("busy");
    expect(upstreamMessage(new Error("plain"))).toBe("plain");
  });
});

describe("runWithFallback", () => {
  const redact = (s: string) => s.split("SECRET").join("[redacted]");
  let logs: string[];
  beforeEach(() => {
    logs = [];
    resetModelCooldowns();
    vi.spyOn(aiTiming, "sleep").mockResolvedValue();
  });
  afterEach(() => vi.restoreAllMocks());
  const opts = () => ({ primaryModel: "gemini-3.8-flash", redact, log: (m: string) => logs.push(m) });

  it("puts the configured model first and does not repeat it", () => {
    expect(modelChain("gemini-3.8-flash")).toEqual(["gemini-3.8-flash", "gemini-3.6-flash", "gemini-3.5-flash-lite"]);
    expect(modelChain("gemini-3.6-flash")).toEqual(["gemini-3.6-flash", "gemini-3.5-flash-lite"]);
  });

  it("moves a failed model to the end for the cooldown period", async () => {
    let n = 0;
    await runWithFallback(async (m) => {
      if (n++ === 0) throw apiError(404, `${m} gone`);
      return m;
    }, opts());
    expect(modelChain("gemini-3.8-flash")).toEqual(["gemini-3.6-flash", "gemini-3.5-flash-lite", "gemini-3.8-flash"]);
    const later = aiTiming.now() + aiTiming.cooldownMs + 1;
    expect(modelChain("gemini-3.8-flash", later)[0]).toBe("gemini-3.8-flash");
  });

  it("returns the first success and logs each failure without secrets", async () => {
    const seen: string[] = [];
    const out = await runWithFallback(async (m) => {
      seen.push(m);
      if (m === "gemini-3.8-flash") throw apiError(429, "quota for SECRET");
      return "ok";
    }, opts());
    expect(out).toBe("ok");
    expect(seen).toEqual(["gemini-3.8-flash", "gemini-3.8-flash", "gemini-3.6-flash"]);
    expect(logs).toHaveLength(2);
    expect(logs[0]).toContain("status=429");
    expect(logs.join()).not.toContain("SECRET");
  });

  it("stops at once on a bad key", async () => {
    const attempt = vi.fn(async () => {
      throw apiError(400, "API key not valid SECRET");
    });
    const err = await runWithFallback(attempt, opts()).catch((e) => e);
    expect(err).toBeInstanceOf(AiServiceError);
    expect(err.kind).toBe("bad_key");
    expect(err.detail).toBe("API key not valid [redacted]");
    expect(attempt).toHaveBeenCalledTimes(1);
  });

  it("does not fall back on unknown errors", async () => {
    const attempt = vi.fn(async () => {
      throw new Error("socket hang up");
    });
    const err = await runWithFallback(attempt, opts()).catch((e) => e);
    expect(err.kind).toBe("other");
    expect(attempt).toHaveBeenCalledTimes(1);
  });

  it("reports rate_limit if any model was rate limited, even if the last one was overloaded", async () => {
    const attempt = vi.fn(async (m: string) => {
      throw m === "gemini-3.8-flash" ? apiError(429, "quota") : apiError(503, "busy");
    });
    const err = await runWithFallback(attempt, opts()).catch((e) => e);
    expect(err.kind).toBe("rate_limit");
    expect(attempt).toHaveBeenCalledTimes(6);
  });
});
