import { describe, expect, it } from "vitest";
import { computeMarks } from "@/lib/highlight";
import { formatQuestions, toMarkdown } from "@/lib/format";
import { mockExtractor, mockWriter } from "@/lib/mock";
import { runPipeline } from "@/lib/pipeline";
import { clientIp, createRateLimiter } from "@/lib/rateLimit";
import { computeReadiness } from "@/lib/readiness";
import { combineReply } from "@/lib/workspace";
import { REQUESTS } from "../fixtures/requests";

describe("rate limiter", () => {
  it("allows up to the limit per window, per key", () => {
    const rl = createRateLimiter(3, 60_000);
    const t = 1_000_000;
    expect([1, 2, 3].map((i) => rl.check("a", t + i).ok)).toEqual([true, true, true]);
    const blocked = rl.check("a", t + 4);
    expect(blocked.ok).toBe(false);
    expect(blocked.retryAfterSec).toBeGreaterThan(0);
    expect(rl.check("b", t + 5).ok).toBe(true);
    expect(rl.check("a", t + 60_002).ok).toBe(true);
  });

  it("reads the client IP from proxy headers", () => {
    expect(clientIp(new Headers({ "x-forwarded-for": "1.2.3.4, 10.0.0.1" }))).toBe("1.2.3.4");
    expect(clientIp(new Headers({ "x-real-ip": "5.6.7.8" }))).toBe("5.6.7.8");
    expect(clientIp(new Headers())).toBe("unknown");
  });
});

describe("readiness", () => {
  it("levels follow Confirmed vs Missing counts", () => {
    expect(computeReadiness(0, 0).level).toBe("ready");
    expect(computeReadiness(0, 1).level).toBe("almost-ready");
    expect(computeReadiness(2, 0).level).toBe("almost-ready");
    expect(computeReadiness(6, 0).level).toBe("needs-answers");
    expect(computeReadiness(8, 2).level).toBe("not-ready");
    expect(computeReadiness(9, 0)).toMatchObject({ covered: 0, percent: 0 });
  });
});

describe("format + export", () => {
  it("numbers questions", () => {
    expect(
      formatQuestions([
        { id: "a", topic: "deadline", itemIds: [], text: "When?" },
        { id: "b", topic: "pages", itemIds: [], text: "Which pages?" },
      ]),
    ).toBe("1. When?\n2. Which pages?");
  });

  it("exports Markdown with the brief, checklist and questions", async () => {
    const r = await runPipeline(REQUESTS.example, { extractor: mockExtractor, writer: mockWriter, mode: "mock" });
    const md = toMarkdown({ ...r, date: new Date("2026-01-02T00:00:00Z"), readinessLabel: "Not ready to build" });
    expect(md).toContain("# Project brief");
    expect(md).toContain("2026-01-02");
    expect(md).toContain("> Build a modern website quickly");
    expect(md).toContain("- **Type of deliverable:** website");
    expect(md).toContain("- [x] Type of deliverable: website");
    expect(md).toContain("- [ ] Deadline: To be confirmed");
    expect(md).toMatch(/## Questions for the client\n\n1\. What date does the website need to go live\?/);
  });
});

describe("reply loop", () => {
  it("combines the request and the client's reply, and the new answers count", async () => {
    const text = combineReply(REQUESTS.example, "  We want 5 pages and it must be live by March 14.  ");
    expect(text).toBe("Build a modern website quickly\n\nClient reply:\nWe want 5 pages and it must be live by March 14.");
    const r = await runPipeline(text, { extractor: mockExtractor, writer: mockWriter, mode: "mock" });
    const missing = r.missing.map((m) => m.topic);
    expect(missing).not.toContain("pages");
    expect(missing).not.toContain("deadline");
  });
});

describe("highlight marks", () => {
  it("highlights confirmed and unclear quotes without overlaps", async () => {
    const r = await runPipeline(REQUESTS.example, { extractor: mockExtractor, writer: mockWriter, mode: "mock" });
    const marks = computeMarks(r.request, [...r.confirmed, ...r.unclear]);
    expect(marks.map((m) => [r.request.slice(m.start, m.end), m.status])).toEqual([
      ["modern", "unclear"],
      ["website", "confirmed"],
      ["quickly", "unclear"],
    ]);
  });
});

describe("readiness blockers", () => {
  it("lists every missing decision, then every vague point, with the item to jump to", async () => {
    const { readinessBlockers } = await import("@/lib/readiness");
    const b = readinessBlockers(
      [
        { id: "m1", text: "Deadline: No go-live date or deadline is given." },
        { id: "m2", text: "Odd item without a colon" },
      ],
      [{ id: "u1", text: '"quickly" is vague.', quote: "quickly" }],
    );
    expect(b).toEqual([
      { itemId: "m1", kind: "missing", label: "Deadline", hint: "Missing: ask the client" },
      { itemId: "m2", kind: "missing", label: "Odd item without a colon", hint: "Missing: ask the client" },
      { itemId: "u1", kind: "unclear", label: "“quickly”", hint: "Vague: ask what it means" },
    ]);
    expect(readinessBlockers([], [])).toEqual([]);
  });

  it("a ready brief has no blockers; a demo brief lists its open points", async () => {
    const { readinessBlockers, computeReadiness } = await import("@/lib/readiness");
    const { loadDemo } = await import("@/lib/demo");
    const ws = await loadDemo("en");
    const b = readinessBlockers(ws.missing, ws.unclear);
    expect(b.length).toBe(ws.missing.length + ws.unclear.length);
    expect(computeReadiness(0, 0, 9).label).toBe("Ready to build");
  });
});
