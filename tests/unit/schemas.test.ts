import { describe, expect, it, vi } from "vitest";
import { AiOutputError, callWithValidation, parseAiJson } from "@/lib/aiJson";
import { mockExtractor, mockWriter } from "@/lib/mock";
import { runPipeline } from "@/lib/pipeline";
import {
  AnalyseRequestSchema,
  AnalysisSchema,
  ExtractionSchema,
  MAX_INPUT_CHARS,
  QuestionDraftsSchema,
} from "@/lib/schemas";
import { parseSaved, workspaceFrom } from "@/lib/workspace";
import { REQUESTS } from "../fixtures/requests";

describe("Zod schemas", () => {
  it("accepts a valid extraction", () => {
    const r = ExtractionSchema.safeParse({ items: [{ kind: "deliverable", text: "A website", quote: "website" }] });
    expect(r.success).toBe(true);
  });

  it("rejects items without a quote, with an empty quote, or an unknown kind", () => {
    expect(ExtractionSchema.safeParse({ items: [{ kind: "deliverable", text: "A website" }] }).success).toBe(false);
    expect(ExtractionSchema.safeParse({ items: [{ kind: "deliverable", text: "x", quote: "  " }] }).success).toBe(false);
    expect(ExtractionSchema.safeParse({ items: [{ kind: "wish", text: "x", quote: "y" }] }).success).toBe(false);
    expect(ExtractionSchema.safeParse({ things: [] }).success).toBe(false);
    expect(ExtractionSchema.safeParse([]).success).toBe(false);
  });

  it("validates question drafts", () => {
    expect(QuestionDraftsSchema.safeParse({ questions: [{ id: "q-deadline", question: "When do you go live?" }] }).success).toBe(true);
    expect(QuestionDraftsSchema.safeParse({ questions: [{ id: "q-deadline" }] }).success).toBe(false);
    expect(QuestionDraftsSchema.safeParse({ questions: [{ id: "q", question: "?" }] }).success).toBe(false);
  });

  it("limits API input to 5,000 characters", () => {
    expect(AnalyseRequestSchema.safeParse({ text: "a".repeat(MAX_INPUT_CHARS) }).success).toBe(true);
    const tooLong = AnalyseRequestSchema.safeParse({ text: "a".repeat(MAX_INPUT_CHARS + 1) });
    expect(tooLong.success).toBe(false);
    expect(AnalyseRequestSchema.safeParse({ text: "   " }).success).toBe(false);
    expect(AnalyseRequestSchema.safeParse({}).success).toBe(false);
  });

  it("pipeline output matches the Analysis schema for every sample", async () => {
    for (const text of Object.values(REQUESTS)) {
      const r = await runPipeline(text, { extractor: mockExtractor, writer: mockWriter, mode: "mock" });
      expect(AnalysisSchema.safeParse(r).success).toBe(true);
    }
  });

  it("saved state round-trips and rejects garbage", async () => {
    const r = await runPipeline(REQUESTS.example, { extractor: mockExtractor, writer: mockWriter, mode: "mock" });
    const state = JSON.parse(JSON.stringify({ input: REQUESTS.example, workspace: workspaceFrom(r) }));
    expect(parseSaved(state)).toEqual(state);
    expect(parseSaved({ input: 3 })).toBeNull();
    expect(parseSaved("nope")).toBeNull();
  });
});

describe("parseAiJson", () => {
  it("parses JSON, including ```json fences", () => {
    expect(parseAiJson('{"items":[]}', ExtractionSchema)).toEqual({ items: [] });
    expect(parseAiJson('```json\n{"items":[]}\n```', ExtractionSchema)).toEqual({ items: [] });
  });

  it("throws AiOutputError for empty, invalid or wrong-shaped output", () => {
    expect(() => parseAiJson(undefined, ExtractionSchema)).toThrow(AiOutputError);
    expect(() => parseAiJson("not json", ExtractionSchema)).toThrow(AiOutputError);
    expect(() => parseAiJson('{"items":[{"kind":"deliverable"}]}', ExtractionSchema)).toThrow(AiOutputError);
  });
});

describe("callWithValidation (retry once)", () => {
  it("returns on first valid output", async () => {
    const call = vi.fn().mockResolvedValue('{"items":[]}');
    await expect(callWithValidation(call, ExtractionSchema)).resolves.toEqual({ items: [] });
    expect(call).toHaveBeenCalledTimes(1);
  });

  it("retries once after invalid output", async () => {
    const call = vi.fn().mockResolvedValueOnce("oops").mockResolvedValueOnce('{"items":[]}');
    await expect(callWithValidation(call, ExtractionSchema)).resolves.toEqual({ items: [] });
    expect(call).toHaveBeenCalledTimes(2);
  });

  it("gives up after the retry with AiOutputError", async () => {
    const call = vi.fn().mockResolvedValue('{"bad":true}');
    await expect(callWithValidation(call, ExtractionSchema)).rejects.toBeInstanceOf(AiOutputError);
    expect(call).toHaveBeenCalledTimes(2);
  });

  it("does not swallow network errors", async () => {
    const call = vi.fn().mockRejectedValue(new Error("network down"));
    await expect(callWithValidation(call, ExtractionSchema)).rejects.toThrow("network down");
    expect(call).toHaveBeenCalledTimes(1);
  });
});
