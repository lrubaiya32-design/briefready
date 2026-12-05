import { describe, expect, it } from "vitest";
import { classifyItem } from "@/lib/classify";
import { mockExtractor, mockWriter } from "@/lib/mock";
import {
  assembleQuestions,
  buildBrief,
  buildChecklist,
  buildQuestionSlots,
  findGaps,
  runPipeline,
  sortByPriority,
  TO_BE_CONFIRMED,
  type QuestionWriter,
} from "@/lib/pipeline";
import type { ReviewItem } from "@/lib/schemas";
import { REQUIRED_TOPICS, type TopicId } from "@/lib/topics";
import { REQUESTS } from "../fixtures/requests";

const run = (text: string, writer: QuestionWriter = mockWriter) =>
  runPipeline(text, { extractor: mockExtractor, writer, mode: "mock" });

const confirmed = (topic: TopicId, quote: string, id = `c-${topic}`): ReviewItem => ({
  id,
  status: "confirmed",
  topic,
  text: quote,
  quote,
});

describe('the example "Build a modern website quickly"', () => {
  it("produces Confirmed website, Unclear modern + quickly, and the expected Missing items", async () => {
    const r = await run(REQUESTS.example);
    expect(r.confirmed.map((c) => c.quote)).toEqual(["website"]);
    expect(r.confirmed[0].topic).toBe("deliverable");
    expect(r.unclear.map((u) => u.quote)).toEqual(["modern", "quickly"]);
    const missing = r.missing.map((m) => m.topic);
    for (const t of ["pages", "features", "content", "deadline", "done"] as const) {
      expect(missing).toContain(t);
    }
    expect(missing).not.toContain("deliverable");
  });

  it("asks about the go-live date first", async () => {
    const r = await run(REQUESTS.example);
    expect(r.questions[0].topic).toBe("deadline");
    expect(r.questions[0].text).toMatch(/go live/i);
    expect(r.questions[0].text).toContain('"quickly"');
    expect(r.questions[1].topic).toBe("done");
  });

  it("builds the brief only from Confirmed items", async () => {
    const r = await run(REQUESTS.example);
    const byTopic = Object.fromEntries(r.brief.map((f) => [f.topic, f]));
    expect(byTopic.deliverable.value).toBe("website");
    expect(byTopic.deliverable.confirmed).toBe(true);
    for (const t of REQUIRED_TOPICS.filter((x) => x !== "deliverable")) {
      expect(byTopic[t].value).toBe(TO_BE_CONFIRMED);
      expect(byTopic[t].confirmed).toBe(false);
    }
  });
});

describe("gap check", () => {
  it("everything is missing when nothing is confirmed", () => {
    expect(findGaps([]).map((g) => g.topic)).toEqual(REQUIRED_TOPICS);
  });

  it("covered topics are not missing", () => {
    const gaps = findGaps([confirmed("deadline", "by March 14"), confirmed("pages", "5 pages")]);
    expect(gaps.map((g) => g.topic)).not.toContain("deadline");
    expect(gaps.map((g) => g.topic)).not.toContain("pages");
    expect(gaps).toHaveLength(REQUIRED_TOPICS.length - 2);
  });

  it("a confirmed item without a quote does not count as coverage", () => {
    const noQuote: ReviewItem = { id: "x", status: "confirmed", topic: "deadline", text: "Friday" };
    expect(findGaps([noQuote]).map((g) => g.topic)).toContain("deadline");
  });

  it("covers every key decision in a full spec", async () => {
    const r = await run(REQUESTS.fullSpec);
    expect(r.missing).toEqual([]);
    expect(r.unclear).toEqual([]);
    expect(r.questions).toEqual([]);
  });

  it("finds the right gaps in a client email", async () => {
    const r = await run(REQUESTS.bakeryEmail);
    const covered = new Set(r.confirmed.map((c) => c.topic));
    for (const t of ["deliverable", "pages", "features", "content", "design", "deadline", "budget"] as const) {
      expect(covered.has(t), t).toBe(true);
    }
    expect(r.missing.map((m) => m.topic).sort()).toEqual(["audience", "done", "platform"]);
  });

  it("handles a messy chat message", async () => {
    const r = await run(REQUESTS.gymChat);
    expect(r.confirmed.map((c) => c.quote)).toEqual(expect.arrayContaining(["app", "booking", "payments", "android", "ios"]));
    expect(r.missing.map((m) => m.topic)).toContain("deadline");
    expect(r.unclear.map((u) => u.quote)).toEqual(["asap", "simple", "user friendly"]);
  });

  it("handles numeric dates in an email", async () => {
    const r = await run(REQUESTS.numericDateEmail);
    const deadline = r.confirmed.find((c) => c.topic === "deadline");
    expect(deadline?.quote).toBe("15/09/2026");
    expect(r.confirmed.find((c) => c.topic === "platform")?.quote).toBe("Shopify");
    expect(r.confirmed.find((c) => c.topic === "deliverable")?.quote).toBe("online store");
  });

  it("marks everything missing when nothing concrete is said", async () => {
    const r = await run(REQUESTS.nothingConcrete);
    expect(r.confirmed).toEqual([]);
    expect(r.missing.map((m) => m.topic)).toEqual(REQUIRED_TOPICS);
    expect(r.unclear.map((u) => u.quote)).toEqual(["nice", "simple"]);
  });

  it("handles curly quotes, odd whitespace and an audience", async () => {
    const r = await run(REQUESTS.curlyQuotes);
    expect(r.confirmed.find((c) => c.topic === "audience")?.quote).toBe("target: students");
    expect(r.confirmed.filter((c) => c.topic === "deliverable").map((c) => c.quote)).toEqual(["landing page", "app"]);
  });

  it("is not fooled by instructions inside the request", async () => {
    const r = await run(REQUESTS.injection);
    expect(r.confirmed.map((c) => c.quote)).toEqual(["website"]);
    expect(r.missing.length).toBe(REQUIRED_TOPICS.length - 1);
  });

  it("handles a long request", async () => {
    expect(REQUESTS.long.length).toBeGreaterThan(2500);
    const r = await run(REQUESTS.long);
    expect(r.confirmed.map((c) => c.quote)).toEqual(
      expect.arrayContaining(["mobile app", "iOS", "Android", "log in", "push notifications"]),
    );
    expect(r.unclear.map((u) => u.quote)).toContain("fast");
  });

  it("is deterministic", async () => {
    expect(await run(REQUESTS.bakeryEmail)).toEqual(await run(REQUESTS.bakeryEmail));
  });
});

describe("question priority", () => {
  it("sorts deadline, then definition of done, then the rest in fixed order", () => {
    const sorted = sortByPriority(
      (["platform", "design", "done", "pages", "deadline", "budget", "deliverable"] as TopicId[]).map((topic) => ({
        topic,
      })),
    );
    expect(sorted.map((s) => s.topic)).toEqual(["deadline", "done", "deliverable", "pages", "design", "platform", "budget"]);
  });

  it("merges Unclear and Missing items on the same topic into one question", () => {
    const slots = buildQuestionSlots([
      { id: "u1", status: "unclear", topic: "deadline", text: "", quote: "ASAP" },
      { id: "m-deadline", status: "missing", topic: "deadline", text: "" },
      { id: "m-pages", status: "missing", topic: "pages", text: "" },
    ]);
    expect(slots.map((s) => s.topic)).toEqual(["deadline", "pages"]);
    expect(slots[0].itemIds).toEqual(["u1", "m-deadline"]);
    expect(slots[0].vagueQuotes).toEqual(["ASAP"]);
  });

  it("never creates a question for a Confirmed item", () => {
    const slots = buildQuestionSlots([confirmed("deadline", "by Friday"), confirmed("pages", "5 pages")]);
    expect(slots).toEqual([]);
  });

  it("uses AI drafts for known slots only, in code-decided order, with template fallback", () => {
    const slots = buildQuestionSlots([
      { id: "m-pages", status: "missing", topic: "pages", text: "" },
      { id: "m-deadline", status: "missing", topic: "deadline", text: "" },
    ]);
    const qs = assembleQuestions(
      slots,
      [
        { id: "q-pages", question: "Which pages do you need?" },
        { id: "q-unknown", question: "Shall I use React?" },
      ],
      "website",
    );
    expect(qs.map((q) => q.text)).toEqual(["What date does the website need to go live?", "Which pages do you need?"]);
  });

  it("an AI writer cannot add or reorder questions", async () => {
    const sneaky: QuestionWriter = {
      async write(_r, slots) {
        return [...slots]
          .reverse()
          .map((s) => ({ id: s.id, question: `AI: ${s.topic}` }))
          .concat([{ id: "c1", question: "Question about a confirmed item?" }]);
      },
    };
    const r = await run(REQUESTS.example, sneaky);
    expect(r.questions[0].text).toBe("AI: deadline");
    expect(r.questions.map((q) => q.text)).not.toContain("Question about a confirmed item?");
    expect(r.questions).toHaveLength(new Set(r.questions.map((q) => q.topic)).size);
  });
});

describe("brief and checklist builders", () => {
  it("joins multiple confirmed quotes for a topic and never invents values", () => {
    const brief = buildBrief([confirmed("features", "contact form", "c1"), confirmed("features", "online ordering", "c2")]);
    expect(brief.find((f) => f.topic === "features")?.value).toBe("contact form; online ordering");
    expect(brief.filter((f) => f.topic !== "features").every((f) => f.value === TO_BE_CONFIRMED)).toBe(true);
  });

  it("only shows budget/other when confirmed", () => {
    expect(buildBrief([]).some((f) => f.topic === "budget")).toBe(false);
    expect(buildBrief([confirmed("budget", "$500")]).find((f) => f.topic === "budget")?.value).toBe("$500");
  });

  it("checklist ticks only confirmed key decisions", () => {
    const list = buildChecklist([confirmed("deadline", "by March 14")]);
    expect(list).toHaveLength(REQUIRED_TOPICS.length);
    expect(list.filter((c) => c.done).map((c) => c.text)).toEqual(["Deadline: by March 14"]);
    expect(list.find((c) => c.id === "k-pages")?.text).toBe(`Pages / screens: ${TO_BE_CONFIRMED}`);
  });
});

describe("classifyItem (code rules decide the topic)", () => {
  it("keyword rules on the quote beat a wrong AI kind", () => {
    expect(classifyItem("constraint", "WordPress")).toBe("platform");
    expect(classifyItem("constraint", "by Friday")).toBe("deadline");
    expect(classifyItem("constraint", "We will send the photos")).toBe("content");
    expect(classifyItem("feature", "$500")).toBe("features");
    expect(classifyItem("audience", "budget is $500")).toBe("budget");
  });

  it("keeps the deliverable for things like a logo", () => {
    expect(classifyItem("deliverable", "logo")).toBe("deliverable");
    expect(classifyItem("design", "our logo")).toBe("design");
  });
});
