import { describe, expect, it } from "vitest";
import LZString from "lz-string";
import {
  answersAsText,
  answersLink,
  checksum,
  cleanAnswer,
  decodeAnswers,
  decodeQuestions,
  encodeAnswers,
  encodeQuestions,
  findLinkInText,
  fragmentParam,
  LINK_MAX_CHARS,
  LINK_WARN_CHARS,
  linkSize,
  MAX_ANSWER_CHARS,
  newLinkId,
  questionsAsText,
  questionsLink,
  type AnswersPayload,
  type QuestionsPayload,
} from "@/lib/clientLink";

const Q: QuestionsPayload = {
  id: "abc12345",
  title: "Bakery website",
  lang: "en",
  questions: [
    { id: "q-deadline", topic: "deadline", text: "What date should the website go live?" },
    { id: "q-budget", topic: "budget", text: "What is your budget?" },
  ],
};

const A: AnswersPayload = {
  id: "abc12345",
  answeredAt: "2026-12-13T10:00:00.000Z",
  title: "Bakery website",
  lang: "en",
  answers: [
    { id: "q-deadline", topic: "deadline", question: "What date?", answer: "By 15 March 2027" },
    { id: "q-budget", topic: "budget", question: "Budget?", answer: null },
  ],
};

describe("client link encode/decode", () => {
  it("round-trips questions", () => {
    const r = decodeQuestions(encodeQuestions(Q));
    expect(r).toEqual({ ok: true, data: Q });
  });

  it("round-trips answers, including 'I don't know yet'", () => {
    const r = decodeAnswers(encodeAnswers(A));
    expect(r).toEqual({ ok: true, data: A });
  });

  it("round-trips Hindi and Bengali text and emojis", () => {
    const q: QuestionsPayload = {
      ...Q,
      lang: "hi",
      title: "बेकरी वेबसाइट 🎂",
      questions: [{ id: "q1", topic: "deadline", text: "वेबसाइट किस तारीख तक चाहिए? ওয়েবসাইট কবে লাগবে?" }],
    };
    expect(decodeQuestions(encodeQuestions(q))).toEqual({ ok: true, data: q });
  });

  it("produces URL-safe text", () => {
    expect(encodeQuestions(Q)).toMatch(/^[A-Za-z0-9+\-$_]+$/);
  });

  it("rejects an empty link", () => {
    expect(decodeQuestions("")).toEqual({ ok: false, error: "empty" });
    expect(decodeAnswers("   ")).toEqual({ ok: false, error: "empty" });
  });

  it("rejects a cut-short link", () => {
    const enc = encodeQuestions(Q);
    expect(decodeQuestions(enc.slice(0, Math.floor(enc.length / 2)))).toEqual({ ok: false, error: "corrupt" });
  });

  it("rejects random garbage", () => {
    expect(decodeAnswers("hello-world")).toEqual({ ok: false, error: "corrupt" });
  });

  it("rejects a link whose content was edited (checksum mismatch)", () => {
    const enc = encodeAnswers(A);
    const json = JSON.parse(LZString.decompressFromEncodedURIComponent(enc));
    json.d.as[0].a = "Tomorrow";
    const tampered = LZString.compressToEncodedURIComponent(JSON.stringify(json));
    expect(decodeAnswers(tampered)).toEqual({ ok: false, error: "edited" });
  });

  it("rejects valid JSON with the wrong shape", () => {
    const body = { v: 1, k: "q", id: "abc12345", t: "x", l: "en", qs: [] };
    const enc = LZString.compressToEncodedURIComponent(
      JSON.stringify({ d: body, h: checksum(JSON.stringify(body)) }),
    );
    expect(decodeQuestions(enc)).toEqual({ ok: false, error: "corrupt" });
  });

  it("tells a questions link from an answers link", () => {
    expect(decodeAnswers(encodeQuestions(Q))).toEqual({ ok: false, error: "wrong_kind" });
    expect(decodeQuestions(encodeAnswers(A))).toEqual({ ok: false, error: "wrong_kind" });
  });

  it("reports links from a newer version", () => {
    const body = { v: 99, k: "q" };
    const enc = LZString.compressToEncodedURIComponent(
      JSON.stringify({ d: body, h: checksum(JSON.stringify(body)) }),
    );
    expect(decodeQuestions(enc)).toEqual({ ok: false, error: "unsupported" });
  });

  it("caps very long answers and treats blank answers as 'I don't know yet'", () => {
    expect(cleanAnswer("x".repeat(5000))).toHaveLength(MAX_ANSWER_CHARS);
    expect(cleanAnswer("   \n ")).toBeNull();
    expect(cleanAnswer("  two\n\nlines ")).toBe("two lines");
    const long = { ...A, answers: [{ ...A.answers[0], answer: "y".repeat(3000) }] };
    const r = decodeAnswers(encodeAnswers(long));
    expect(r.ok && r.data.answers[0].answer).toHaveLength(MAX_ANSWER_CHARS);
  });
});

describe("link helpers", () => {
  it("reads fragment params", () => {
    expect(fragmentParam("#q=abc", "q")).toBe("abc");
    expect(fragmentParam("a=xyz&q=1", "a")).toBe("xyz");
    expect(fragmentParam("#q=abc", "a")).toBeNull();
  });

  it("finds a link inside pasted text", () => {
    const enc = encodeAnswers(A);
    const link = answersLink("https://example.com", enc);
    expect(findLinkInText(`Here you go: ${link} thanks!`)).toEqual({ kind: "answers", encoded: enc });
    const qlink = questionsLink("https://example.com", encodeQuestions(Q));
    expect(findLinkInText(qlink).kind).toBe("questions");
    expect(findLinkInText("no link here").kind).toBe("none");
  });

  it("sizes links", () => {
    expect(linkSize("x".repeat(100))).toBe("ok");
    expect(linkSize("x".repeat(LINK_WARN_CHARS + 1))).toBe("long");
    expect(linkSize("x".repeat(LINK_MAX_CHARS + 1))).toBe("too_long");
  });

  it("makes unique ids", () => {
    const ids = new Set(Array.from({ length: 50 }, newLinkId));
    expect(ids.size).toBe(50);
  });

  it("formats text versions", () => {
    expect(questionsAsText("Bakery", Q.questions)).toContain("1. What date should the website go live?");
    const t = answersAsText(A);
    expect(t).toContain("By 15 March 2027");
    expect(t).toContain("I don't know yet");
  });
});
