import { describe, expect, it } from "vitest";
import { importAnswers } from "@/lib/answerImport";
import { answerSetKey, type AnswersPayload } from "@/lib/clientLink";
import { mockExtractor, mockWriter } from "@/lib/mock";
import { originalPart, runPipeline } from "@/lib/pipeline";

const REQUEST = "Build a modern website for my bakery quickly.";

async function analyse(text = REQUEST) {
  return runPipeline(text, { extractor: mockExtractor, writer: mockWriter, mode: "mock" });
}

function answers(a: Awaited<ReturnType<typeof analyse>>, map: Record<string, string | null>): AnswersPayload {
  return {
    id: "link0001",
    answeredAt: "2026-12-13T10:00:00.000Z",
    title: "Bakery",
    lang: "en",
    answers: a.questions
      .filter((q) => q.topic in map)
      .map((q) => ({ id: q.id, topic: q.topic, question: q.text, answer: map[q.topic] })),
  };
}

describe("importing client answers", () => {
  it("moves answered topics to Confirmed with the client's words quoted", async () => {
    const a = await analyse();
    expect(a.missing.some((m) => m.topic === "pages")).toBe(true);
    expect(a.unclear.some((u) => u.topic === "deadline")).toBe(true);

    const r = importAnswers(a, answers(a, { pages: "Home, menu and contact pages", deadline: "By 15 March 2027" }), []);
    expect(r.alreadyImported).toBe(false);
    expect(r.added).toBe(2);
    const n = r.analysis;
    expect(n.confirmed.find((c) => c.topic === "pages")?.quote).toBe("Home, menu and contact pages");
    expect(n.confirmed.find((c) => c.topic === "deadline")?.quote).toBe("By 15 March 2027");
    expect(n.missing.some((m) => m.topic === "pages")).toBe(false);
    // "quickly" is settled now that the client gave a date.
    expect(n.unclear.some((u) => u.topic === "deadline")).toBe(false);
    expect(n.questions.some((q) => q.topic === "pages" || q.topic === "deadline")).toBe(false);
    expect(n.missing.some((m) => m.topic === "pages")).toBe(false);
    expect(n.request).toContain("Client answers");
    expect(originalPart(n.request)).toBe(REQUEST);
  });

  it("keeps 'I don't know yet' questions open", async () => {
    const a = await analyse();
    const r = importAnswers(a, answers(a, { pages: null, deadline: "1 April 2027" }), []);
    expect(r.dontKnow).toBe(1);
    expect(r.added).toBe(1);
    expect(r.analysis.missing.some((m) => m.topic === "pages")).toBe(true);
  });

  it("does not confirm an answer that is itself vague", async () => {
    const a = await analyse();
    const r = importAnswers(a, answers(a, { deadline: "soon" }), []);
    expect(r.added).toBe(0);
    expect(r.notConfirmed).toBe(1);
    expect(r.analysis.confirmed.some((c) => c.topic === "deadline")).toBe(false);
  });

  it("does nothing when the same answers are imported twice", async () => {
    const a = await analyse();
    const p = answers(a, { pages: "Home and menu pages" });
    const first = importAnswers(a, p, []);
    const second = importAnswers(first.analysis, p, [first.key]);
    expect(second.alreadyImported).toBe(true);
    expect(second.analysis).toBe(first.analysis);
    expect(first.key).toBe(answerSetKey(p));
  });

  it("skips answers already in the brief even from a new send", async () => {
    const a = await analyse();
    const first = importAnswers(a, answers(a, { pages: "Home and menu pages" }), []);
    const again = { ...answers(a, { pages: "Home and menu pages" }), answeredAt: "2026-12-13T11:00:00.000Z" };
    const second = importAnswers(first.analysis, again, [first.key]);
    expect(second.alreadyImported).toBe(false);
    expect(second.duplicates).toBe(1);
    expect(second.added).toBe(0);
    expect(second.analysis.request.split("Client answers").length).toBe(2);
    expect(second.analysis.confirmed.filter((c) => c.topic === "pages")).toHaveLength(1);
  });

  it("handles a very long answer", async () => {
    const a = await analyse();
    const long = "We want a home page, a menu page and a contact page. ".repeat(18).trim();
    const r = importAnswers(a, answers(a, { pages: long }), []);
    expect(r.added).toBe(1);
    expect(r.analysis.confirmed.find((c) => c.topic === "pages")?.text.length).toBeLessThan(120);
  });
});
