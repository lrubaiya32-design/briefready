import { describe, expect, it } from "vitest";
import { importAnswers } from "@/lib/answerImport";
import type { AnswersPayload } from "@/lib/clientLink";
import { diffWorkspaces, isNoChange } from "@/lib/diff";
import { mockExtractor, mockWriter } from "@/lib/mock";
import { runPipeline } from "@/lib/pipeline";
import { replaceAnalysis, workspaceFrom, WorkspaceSchema } from "@/lib/workspace";

async function start() {
  const a = await runPipeline("Build a modern website for my bakery quickly.", {
    extractor: mockExtractor,
    writer: mockWriter,
    mode: "mock",
  });
  return workspaceFrom(a, "2026-12-13T10:00:00.000Z");
}

describe("What changed (version diff)", () => {
  it("lists what moved to Confirmed, from where, and readiness before → after", async () => {
    const before = await start();
    const payload: AnswersPayload = {
      id: "link0001",
      answeredAt: "2026-12-13T11:00:00.000Z",
      title: "",
      lang: "en",
      answers: before.questions
        .filter((q) => q.topic === "pages" || q.topic === "deadline")
        .map((q) => ({
          id: q.id,
          topic: q.topic,
          question: q.text,
          answer: q.topic === "pages" ? "Home, menu and contact" : "By 15 March 2027",
        })),
    };
    const r = importAnswers(before.analysis, payload, [], before.questions);
    const after = replaceAnalysis(before, r.analysis);
    const c = diffWorkspaces(before, after, "answers", "2026-12-13T11:00:00.000Z");

    expect(c.source).toBe("answers");
    expect(c.nowConfirmed).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ quote: "Home, menu and contact", from: "missing" }),
        // The deadline was Missing (only "quickly" was said); Missing wins, as it counts for readiness.
        expect.objectContaining({ quote: "By 15 March 2027", from: "missing" }),
      ]),
    );
    expect(c.nowConfirmed).toHaveLength(2);
    expect(c.answeredQuestions).toBe(2);
    expect(c.before.covered).toBeLessThan(c.after.covered);
    expect(c.before.unclear).toBeGreaterThan(c.after.unclear);
    expect(c.before.total).toBe(c.after.total);
    expect(isNoChange(c)).toBe(false);
    // It is stored with the brief, so it survives a refresh.
    expect(WorkspaceSchema.safeParse({ ...after, changes: c }).success).toBe(true);
  });

  it("finds new or reworded questions", async () => {
    const before = await start();
    const after = { ...before, questions: [...before.questions, { id: "q-x", topic: "other" as const, itemIds: [], text: "Any pets?" }] };
    expect(diffWorkspaces(before, after, "reply").newQuestions).toEqual(["Any pets?"]);
  });

  it("says when nothing changed", async () => {
    const ws = await start();
    const c = diffWorkspaces(ws, ws, "answers");
    expect(c.nowConfirmed).toEqual([]);
    expect(isNoChange(c)).toBe(true);
  });

  it("old saved data with a broken change summary still loads (the summary is dropped)", async () => {
    const ws = await start();
    const parsed = WorkspaceSchema.parse(JSON.parse(JSON.stringify({ ...ws, changes: { nope: true } })));
    expect(parsed.changes).toBeNull();
  });
});
