import { describe, expect, it } from "vitest";
import { parseAiJson } from "@/lib/aiJson";
import { assembleQuestions, buildQuestionSlots, toConfirmed } from "@/lib/pipeline";
import { QuestionDraftsSchema } from "@/lib/schemas";
import { looksGarbled, repairDeep, repairMojibake } from "@/lib/textRepair";

/** What a UTF-8 string looks like when its bytes are read as Latin-1. */
const garble = (s: string) => Buffer.from(s, "utf8").toString("latin1");

describe("garbled AI text (mojibake)", () => {
  it("repairs UTF-8 bytes read as Latin-1, in Bengali, Hindi and English", () => {
    for (const s of ["আপনি কবে চান?", "कृपया तारीख बताएँ", "Budget: £1,500 — “soon”"]) {
      const bad = garble(s);
      expect(looksGarbled(bad)).toBe(true);
      expect(repairMojibake(bad)).toBe(s);
    }
    // Only part of the text garbled (as seen from the model): the first letter was fine.
    expect(repairMojibake(`আ${garble("পনি")}`)).toBe("আপনি");
  });

  it("leaves normal text alone", () => {
    for (const s of ["café", "naïve résumé", "আপনি", "₹20,000", "plain text", "Ünïcödé"]) {
      expect(looksGarbled(s)).toBe(false);
      expect(repairMojibake(s)).toBe(s);
    }
  });

  it("cannot repair text with lost bytes, and says so", () => {
    const broken = garble("আপনি").replace("ª", "6");
    expect(looksGarbled(repairMojibake(broken))).toBe(true);
  });

  it("repairs every string in parsed AI JSON", () => {
    const raw = JSON.stringify({ questions: [{ id: "q-deadline", question: garble("আপনি কবে চান?") }] });
    expect(parseAiJson(raw, QuestionDraftsSchema).questions[0].question).toBe("আপনি কবে চান?");
    expect(repairDeep({ a: [garble("জন"), 3, null] })).toEqual({ a: ["জন", 3, null] });
  });

  it("never shows a garbled question: the template is used instead", () => {
    const slots = buildQuestionSlots([
      { id: "m1", status: "missing", topic: "deadline", text: "Deadline" },
      { id: "m2", status: "missing", topic: "budget", text: "Budget" },
    ]);
    const broken = garble("আপনি কবে চান?").replace("ª", "6");
    const good = "বাজেট কত?";
    const qs = assembleQuestions(
      slots,
      [
        { id: slots[0].id, question: broken },
        { id: slots[1].id, question: good },
      ],
      undefined,
      "bn",
    );
    expect(looksGarbled(qs[0].text)).toBe(false);
    expect(qs[0].text).toMatch(/[ঀ-৿]/);
    expect(qs[1].text).toBe(good);
  });

  it("a garbled item label is replaced by its verified quote", () => {
    const [item] = toConfirmed([{ kind: "budget", text: garble("১৫০০০ টাকা").replace("§", "x"), quote: "১৫০০০ টাকা" }]);
    expect(item.text).toBe("১৫০০০ টাকা");
  });
});
