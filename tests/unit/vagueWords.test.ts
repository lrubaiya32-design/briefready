import { describe, expect, it } from "vitest";
import { findVagueWords, VAGUE_WORDS } from "@/lib/vagueWords";
import { REQUESTS } from "../fixtures/requests";

const quotes = (text: string) => findVagueWords(text).map((m) => m.quote);

describe("findVagueWords", () => {
  it("flags 'modern' and 'quickly' in the example", () => {
    const m = findVagueWords(REQUESTS.example);
    expect(m.map((x) => x.quote)).toEqual(["modern", "quickly"]);
    expect(m.map((x) => x.topic)).toEqual(["design", "deadline"]);
  });

  it("keeps the exact casing from the request", () => {
    expect(quotes("Make it SIMPLE and Clean")).toEqual(["SIMPLE", "Clean"]);
  });

  it("matches whole words only", () => {
    expect(quotes("breakfast menu for a fastidious chef")).toEqual([]);
    expect(quotes("a nicely made thing")).toEqual([]);
  });

  it("prefers the longer phrase and does not double-report", () => {
    expect(quotes("Done as soon as possible!")).toEqual(["as soon as possible"]);
    // A separate, non-overlapping "soon" is its own flag.
    expect(quotes("As soon as possible, or soon after")).toEqual(["As soon as possible", "soon"]);
    expect(quotes("user-friendly and USER FRIENDLY")).toEqual(["user-friendly"]);
  });

  it("finds several vague words in messy text", () => {
    expect(quotes(REQUESTS.messyShort)).toEqual(["asap", "cheap"]);
    expect(quotes(REQUESTS.gymChat)).toEqual(["asap", "simple", "user friendly"]);
    expect(quotes(REQUESTS.bakeryEmail)).toEqual(["clean", "professional"]);
  });

  it("finds nothing in a fully specified request", () => {
    expect(quotes(REQUESTS.fullSpec)).toEqual([]);
  });

  it("accepts a custom (edited) list", () => {
    expect(findVagueWords("Make it pop", [{ phrase: "pop", topic: "design", why: "?" }]).map((m) => m.quote)).toEqual([
      "pop",
    ]);
  });

  it("the default list covers the words from the spec", () => {
    const phrases = VAGUE_WORDS.map((v) => v.phrase);
    for (const w of ["modern", "simple", "quickly", "fast", "asap", "soon", "clean", "nice", "professional", "user-friendly", "cheap", "basic"]) {
      expect(phrases).toContain(w);
    }
  });
});
