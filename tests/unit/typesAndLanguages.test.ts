import { describe, expect, it } from "vitest";
import { classifyItem } from "@/lib/classify";
import { detectLanguage } from "@/lib/lang";
import { mockExtractor, mockWriter } from "@/lib/mock";
import { cleanQuote, findQuoteSpan, normalize } from "@/lib/normalize";
import { rederive, runPipeline } from "@/lib/pipeline";
import { detectProjectType } from "@/lib/projectType";
import { baseQuestion } from "@/lib/questions";
import { checkQuotes } from "@/lib/quoteCheck";
import { requiredTopics, topicLabel, TYPE_TOPICS, PROJECT_TYPES } from "@/lib/topics";
import { findVagueWords } from "@/lib/vagueWords";

const run = (text: string, opts: Partial<Parameters<typeof runPipeline>[1]> = {}) =>
  runPipeline(text, { extractor: mockExtractor, writer: mockWriter, mode: "mock", ...opts });

const HINDI = "नमस्ते, मुझे अपनी बेकरी के लिए एक आधुनिक वेबसाइट चाहिए। 5 पेज होने चाहिए। बजट ₹20,000 है। फोटो और मेनू हम देंगे। 15 मार्च तक जल्दी चाहिए।";
const BENGALI = "আমার দোকানের জন্য একটা সুন্দর ওয়েবসাইট চাই। ৫ পেজ লাগবে। বাজেট ১৫০০০ টাকা। ছবি আমরা দেব। তাড়াতাড়ি করে দিন।";

describe("project type detection (code decides, AI is a hint)", () => {
  it.each([
    ["Build a modern website for my bakery", "website"],
    // Found in the live check: an online store with "design" in it is still a website job.
    ["हमें अपने कपड़ों की दुकान के लिए एक ऑनलाइन स्टोर चाहिए। डिज़ाइन अच्छा होना चाहिए।", "website"],
    ["আমাদের জন্য একটা অনলাইন শপ চাই, ডিজাইন সুন্দর হতে হবে", "website"],
    ["Need an Android and iOS app for my gym", "app"],
    ["We need a web app with login and a dashboard", "app"],
    ["Design a logo and business cards for my tea shop", "design"],
    ["Write 5 blog articles about yoga, about 800 words each", "content"],
    ["मुझे एक वेबसाइट चाहिए", "website"],
    ["আমার একটা অ্যাপ চাই", "app"],
    ["मेरी दुकान के लिए लोगो बनाइए", "design"],
  ])("%s → %s", (text, type) => {
    const d = detectProjectType(text);
    expect(d.type).toBe(type);
    expect(d.source).toBe("keywords");
    expect(d.keywords.length).toBeGreaterThan(0);
  });

  it("uses the AI's guess only when no keyword matches", () => {
    expect(detectProjectType("Help me with my shop please", "content")).toMatchObject({ type: "content", source: "ai" });
    expect(detectProjectType("Help me with my shop please")).toMatchObject({ type: "other", source: "default" });
  });

  it("ignores an AI guess that contradicts clear words", () => {
    expect(detectProjectType("Design a logo for my cafe", "website")).toMatchObject({ type: "design", source: "keywords" });
  });
});

describe("key decisions per project type", () => {
  it("every type has a deadline and a definition of done", () => {
    for (const t of PROJECT_TYPES) {
      expect(requiredTopics(t)).toContain("deadline");
      expect(requiredTopics(t)).toContain("done");
      expect(new Set(requiredTopics(t)).size).toBe(requiredTopics(t).length);
    }
  });

  it("each type has its own list", () => {
    expect(TYPE_TOPICS.app).toEqual(expect.arrayContaining(["app_platforms", "login", "offline", "store"]));
    expect(TYPE_TOPICS.design).toEqual(expect.arrayContaining(["formats", "revisions", "source_files", "brand_assets"]));
    expect(TYPE_TOPICS.content).toEqual(expect.arrayContaining(["pieces", "word_count", "tone", "seo"]));
    expect(TYPE_TOPICS.website).toHaveLength(9);
    expect(TYPE_TOPICS.other).toEqual(TYPE_TOPICS.website);
    expect(topicLabel("platform", "website")).toBe("Hosting, domain and platform");
  });

  it("classifies items by the project type", () => {
    expect(classifyItem("platform", "Android and iOS", "app")).toBe("app_platforms");
    expect(classifyItem("design", "our existing logo", "design")).toBe("brand_assets");
    expect(classifyItem("format", "PNG and SVG", "design")).toBe("formats");
    expect(classifyItem("quantity", "5 blog articles", "content")).toBe("pieces");
  });

  it("design job: finds formats, revisions and source files; no pages needed", async () => {
    const a = await run("Need a logo for my tea shop. I want 3 revisions and PNG and SVG files. Please send the source files too.");
    expect(a.projectType).toBe("design");
    const topics = a.confirmed.map((c) => c.topic);
    expect(topics).toEqual(expect.arrayContaining(["revisions", "formats", "source_files"]));
    expect(a.missing.map((m) => m.topic)).not.toContain("pages");
    expect(a.missing.map((m) => m.topic)).toContain("deadline");
  });

  it("content job: '5 blog articles' covers the deliverable and the number of pieces", async () => {
    const a = await run("Write 5 blog articles about yoga, 800 words each, friendly tone, SEO keywords please.");
    expect(a.projectType).toBe("content");
    const missing = a.missing.map((m) => m.topic);
    expect(missing).not.toContain("pieces");
    expect(missing).not.toContain("deliverable");
    expect(missing).not.toContain("word_count");
  });

  it("app job: platforms, offline and store", async () => {
    const a = await run("Build an app for Android and iOS that works offline, and publish it on the Play Store.");
    expect(a.projectType).toBe("app");
    expect(a.confirmed.map((c) => c.topic)).toEqual(expect.arrayContaining(["app_platforms", "offline", "store"]));
  });

  it("changing the type re-checks without the AI and keeps the request", async () => {
    const a = await run("Need a logo for my tea shop. I want 3 revisions.");
    const asWebsite = rederive(a, { projectType: "website" });
    expect(asWebsite.projectType).toBe("website");
    expect(asWebsite.typeSource).toBe("user");
    expect(asWebsite.missing.map((m) => m.topic)).toContain("pages");
    expect(asWebsite.request).toBe(a.request);
    expect(asWebsite.confirmed.map((c) => c.quote)).toEqual(a.confirmed.map((c) => c.quote));
  });

  it("a user-chosen type is respected by the pipeline", async () => {
    const a = await run("Need a logo for my tea shop.", { projectType: "website" });
    expect(a.projectType).toBe("website");
    expect(a.typeSource).toBe("user");
  });
});

describe("language detection", () => {
  it("detects Hindi, Bengali, Hinglish and English", () => {
    expect(detectLanguage(HINDI).lang).toBe("hi");
    expect(detectLanguage(BENGALI).lang).toBe("bn");
    expect(detectLanguage("bhai mujhe ek website chahiye jaldi")).toMatchObject({ lang: "hi", hinglish: true });
    expect(detectLanguage("Build a modern website quickly").lang).toBe("en");
    // A single Hinglish-looking word in English text is not enough.
    expect(detectLanguage("Please make the site for our bakery").lang).toBe("en");
  });
});

describe("Hindi and Bengali vague words", () => {
  it("finds Hindi vague words", () => {
    const quotes = findVagueWords(HINDI).map((m) => m.quote);
    expect(quotes).toEqual(expect.arrayContaining(["आधुनिक", "जल्दी"]));
  });

  it("finds Bengali vague words", () => {
    const quotes = findVagueWords(BENGALI).map((m) => m.quote);
    expect(quotes).toEqual(expect.arrayContaining(["সুন্দর", "তাড়াতাড়ি"]));
  });

  it("finds Hinglish vague words but not inside other words", () => {
    const quotes = findVagueWords("website chahiye jaldi, accha design").map((m) => m.quote);
    expect(quotes).toEqual(expect.arrayContaining(["jaldi", "accha"]));
    expect(findVagueWords("jaldikaro").map((m) => m.quote)).not.toContain("jaldi");
  });

  it("does not split a Devanagari word at a vowel sign", () => {
    // "जल्दबाज़ी" starts with "जल्द" but is a different word.
    expect(findVagueWords("जल्दबाज़ी नहीं").map((m) => m.quote)).not.toContain("जल्द");
  });
});

describe("quote check with Indic text", () => {
  it("matches NFC and NFD forms of the same text", () => {
    const nfd = "ওয়েবসাইট".normalize("NFD");
    expect(findQuoteSpan(BENGALI, nfd)).not.toBeNull();
    expect(findQuoteSpan(BENGALI.normalize("NFD"), "ওয়েবসাইট")).not.toBeNull();
  });

  it("ignores zero-width joiners, extra spaces and the danda", () => {
    expect(findQuoteSpan(HINDI, "5‍ पेज")).not.toBeNull();
    expect(findQuoteSpan(HINDI, "बजट   ₹20,000 है।")).not.toBeNull();
    expect(normalize("चाहिए।")).toBe(normalize("चाहिए."));
  });

  it("rejects invented quotes and keeps exact ones in the original script", () => {
    const { verified, rejected } = checkQuotes(HINDI, [
      { kind: "page", text: "5 pages", quote: "5 पेज" },
      { kind: "date", text: "Deadline", quote: "10 अप्रैल तक" },
      { kind: "design", text: "Modern", quote: "आधुनिक" },
    ]);
    expect(verified.map((v) => v.quote)).toEqual(["5 पेज"]);
    expect(rejected.map((r) => r.reason)).toEqual(["not-in-request", "vague-only"]);
  });

  it("treats Bengali digits as digits and cleans quote marks", () => {
    expect(cleanQuote("“৫ পেজ”")).toBe(cleanQuote("৫ পেজ"));
    expect(findQuoteSpan(BENGALI, "১৫০০০ টাকা")).not.toBeNull();
  });
});

describe("questions in the request's language", () => {
  it("writes Hindi questions for a Hindi request and Bengali for Bengali", async () => {
    const hi = await run(HINDI);
    expect(hi.language).toBe("hi");
    expect(hi.questionLang).toBe("hi");
    expect(hi.questions[0].text).toMatch(/[ऀ-ॿ]/);
    expect(hi.confirmed.map((c) => c.quote)).toEqual(expect.arrayContaining(["5 पेज", "₹20,000"]));

    const bn = await run(BENGALI);
    expect(bn.questionLang).toBe("bn");
    expect(bn.questions[0].text).toMatch(/[ঀ-৿]/);
    expect(bn.confirmed.map((c) => c.quote)).toEqual(expect.arrayContaining(["৫ পেজ"]));
  });

  it("switches question language instantly and keeps the client's words quoted", async () => {
    const hi = await run(HINDI);
    const en = rederive(hi, { questionLang: "en" });
    expect(en.questionLang).toBe("en");
    expect(en.questions[0].text).toMatch(/^What /);
    expect(en.questions[0].text).toContain("जल्दी");
    expect(en.confirmed).toEqual(hi.confirmed);
  });

  it("has a template for every topic in every language", () => {
    for (const t of PROJECT_TYPES) {
      for (const topic of requiredTopics(t)) {
        for (const lang of ["en", "hi", "bn"] as const) {
          expect(baseQuestion(topic, lang, "project", t).length).toBeGreaterThan(10);
        }
      }
    }
  });
});
