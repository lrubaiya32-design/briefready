import { describe, expect, it } from "vitest";
import { loadDemo } from "@/lib/demo";
import { mockExtractor, mockWriter } from "@/lib/mock";
import { runPipeline, TO_BE_CONFIRMED } from "@/lib/pipeline";
import { formatPrintDate, printModel } from "@/lib/printModel";
import { workspaceFrom } from "@/lib/workspace";

const NOW = "2026-12-13T10:00:00.000Z";

describe("print / PDF brief content", () => {
  it("has the title, date, type, readiness, confirmed quotes, open items, questions and checklist", async () => {
    const a = await runPipeline("Build a modern website quickly", { extractor: mockExtractor, writer: mockWriter, mode: "mock" });
    const ws = { ...workspaceFrom(a, NOW), title: "Bakery site" };
    const m = printModel(ws, NOW);
    expect(m.title).toBe("Bakery site");
    expect(m.date).toBe("13 December 2026");
    expect(m.typeLabel).toBe("Website");
    expect(m.readiness).toBe("Not ready to build");
    expect(m.readinessDetail).toMatch(/^1 of 9 key decisions confirmed · 2 unclear$/);
    expect(m.confirmed).toEqual([{ text: expect.any(String), quote: "website" }]);
    // Open items: every missing decision, then each vague word with its quote.
    const labels = m.toBeConfirmed.map((t) => t.label);
    expect(labels).toEqual(expect.arrayContaining(["Deadline", "Definition of done", "“modern”", "“quickly”"]));
    expect(m.questions.length).toBe(ws.questions.length);
    expect(m.checklist.length).toBe(ws.checklist.length);
    // The brief never guesses: anything not confirmed reads "To be confirmed".
    for (const f of m.brief.filter((x) => !x.confirmed)) expect(f.value).toBe(TO_BE_CONFIRMED);
    expect(m.sample).toBe(false);
  });

  it("works for Hindi and Bengali: quotes and questions stay in the client's script", async () => {
    for (const [id, script] of [
      ["hi", /[ऀ-ॿ]/],
      ["bn", /[ঀ-৿]/],
    ] as const) {
      const m = printModel(await loadDemo(id), NOW);
      expect(m.requestLang).toBe(id);
      expect(m.questionLang).toBe(id);
      expect(m.confirmed.some((c) => c.quote && script.test(c.quote))).toBe(true);
      expect(m.questions.every((q) => script.test(q))).toBe(true);
      expect(m.toBeConfirmed.some((t) => script.test(t.label))).toBe(true); // the vague word, quoted
      expect(m.sample).toBe(true);
    }
  });

  it("formats dates safely", () => {
    expect(formatPrintDate("not a date")).toBe("");
    expect(formatPrintDate("2027-03-15T00:00:00.000Z")).toBe("15 March 2027");
  });
});
