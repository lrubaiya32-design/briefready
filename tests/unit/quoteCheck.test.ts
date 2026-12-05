import { describe, expect, it } from "vitest";
import { normalize } from "@/lib/normalize";
import { runPipeline, type Extractor } from "@/lib/pipeline";
import { checkQuotes, isVagueOnly } from "@/lib/quoteCheck";
import { mockExtract, mockWriter } from "@/lib/mock";
import type { ExtractedItem } from "@/lib/schemas";
import { REQUESTS } from "../fixtures/requests";

const item = (quote: string, kind: ExtractedItem["kind"] = "feature", text = "x"): ExtractedItem => ({
  kind,
  text,
  quote,
});

describe("checkQuotes", () => {
  it("accepts a real quote and returns the original text", () => {
    const { verified, rejected } = checkQuotes(REQUESTS.example, [item("WEBSITE", "deliverable")]);
    expect(rejected).toHaveLength(0);
    expect(verified).toHaveLength(1);
    expect(verified[0].quote).toBe("website");
  });

  it("tolerates curly vs straight quotes and extra whitespace", () => {
    const { verified } = checkQuotes(REQUESTS.curlyQuotes, [
      item('"landing page" for our new app', "deliverable"),
      item("We'd like", "constraint"),
    ]);
    // A quote mark at the very edge of the AI's quote is ignored (see cleanQuote),
    // so the shown quote starts at "landing"; the rest is the original text as written.
    expect(verified.map((v) => v.quote)).toEqual([
      "landing page”   for our\n\nnew app",
      "We’d like",
    ]);
  });

  it("rejects hallucinated quotes that are not in the request", () => {
    const fakes = [
      item("React frontend", "platform"),
      item("deadline is Friday", "date"),
      item("5 pages", "page"),
      item("modern websites", "deliverable"), // plural: not a substring
      item("website quickly please", "deliverable"), // extra words
    ];
    const { verified, rejected } = checkQuotes(REQUESTS.example, fakes);
    expect(verified).toHaveLength(0);
    expect(rejected.map((r) => r.reason)).toEqual(Array(5).fill("not-in-request"));
  });

  it("rejects quotes that are vague-only, so 'quickly' is never a confirmed deadline", () => {
    const { verified, rejected } = checkQuotes(REQUESTS.example, [item("quickly", "date"), item("modern", "design")]);
    expect(verified).toHaveLength(0);
    expect(rejected.map((r) => r.reason)).toEqual(["vague-only", "vague-only"]);
  });

  it("rejects too-short and duplicate quotes", () => {
    const { verified, rejected } = checkQuotes(REQUESTS.example, [
      item("a", "deliverable"),
      item("website", "deliverable"),
      item("Website", "deliverable"),
    ]);
    expect(verified).toHaveLength(1);
    expect(rejected.map((r) => r.reason)).toEqual(["too-short", "duplicate"]);
  });

  it("isVagueOnly", () => {
    expect(isVagueOnly("quickly")).toBe(true);
    expect(isVagueOnly("as soon as possible")).toBe(true);
    expect(isVagueOnly("make it modern and simple")).toBe(true);
    expect(isVagueOnly("modern website")).toBe(false);
    expect(isVagueOnly("by March 14")).toBe(false);
  });
});

describe("no Confirmed item ever appears without a real quote", () => {
  /** An extractor that mixes real phrases with invented ones. */
  function adversarialExtractor(request: string): Extractor {
    return {
      async extract() {
        const words = request.split(/\s+/).filter(Boolean);
        const real: ExtractedItem[] = words.slice(0, 6).map((w, i) => item(w, "constraint", `real ${i}`));
        const fake: ExtractedItem[] = [
          item("The client wants a React app", "platform"),
          item("budget of $10,000", "budget"),
          item("due on 1 January 2030", "date"),
          item(`${words[0] ?? "x"} INVENTED PHRASE`, "feature"),
          item("Logo design included", "deliverable"),
        ];
        return [...real, ...fake, ...mockExtract(request)];
      },
    };
  }

  for (const [name, request] of Object.entries(REQUESTS)) {
    it(`holds for the "${name}" request`, async () => {
      const result = await runPipeline(request, {
        extractor: adversarialExtractor(request),
        writer: mockWriter,
        mode: "mock",
      });
      const normReq = normalize(request);
      for (const c of result.confirmed) {
        expect(c.quote, `confirmed item ${c.id} has no quote`).toBeTruthy();
        // The shown quote is cut from the request itself.
        expect(request.includes(c.quote!)).toBe(true);
        expect(normReq.includes(normalize(c.quote!))).toBe(true);
      }
      for (const u of result.unclear) {
        expect(request.includes(u.quote!)).toBe(true);
      }
      const confirmedQuotes = result.confirmed.map((c) => c.quote);
      expect(confirmedQuotes).not.toContain("The client wants a React app");
      expect(confirmedQuotes).not.toContain("budget of $10,000");
      expect(confirmedQuotes).not.toContain("Logo design included");
      expect(result.rejectedCount).toBeGreaterThanOrEqual(4);
    });
  }
});
