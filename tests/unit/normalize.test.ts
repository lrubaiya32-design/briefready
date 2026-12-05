import { describe, expect, it } from "vitest";
import { cleanQuote, findQuoteSpan, normalize, normalizeWithMap } from "@/lib/normalize";

describe("normalize", () => {
  it("lower-cases and collapses whitespace", () => {
    expect(normalize("  Build   a\n\nModern\tSite ")).toBe("build a modern site");
  });

  it("maps curly quotes and dashes to plain ones", () => {
    expect(normalize("We’d like “this” — now")).toBe(`we'd like "this" - now`);
  });

  it("keeps a map back to original positions", () => {
    const src = "A  B";
    const { text, map } = normalizeWithMap(src);
    expect(text).toBe("a b");
    expect(map).toEqual([0, 1, 3]);
  });

  it("cleanQuote strips wrapping quotes and trailing punctuation only", () => {
    expect(cleanQuote('"website."')).toBe("website");
    expect(cleanQuote("  “new app”! ")).toBe("new app");
    expect(cleanQuote("web.site")).toBe("web.site");
  });
});

describe("findQuoteSpan", () => {
  it("finds a quote with different case and spacing, returning original positions", () => {
    const req = "Please build a\n  Modern   Website soon";
    const span = findQuoteSpan(req, "modern website");
    expect(span).not.toBeNull();
    expect(req.slice(span!.start, span!.end)).toBe("Modern   Website");
  });

  it("returns null for text that is not in the request", () => {
    expect(findQuoteSpan("Build a modern website quickly", "mobile app")).toBeNull();
  });

  it("returns null for an empty quote", () => {
    expect(findQuoteSpan("anything", '  ""  ')).toBeNull();
  });
});
