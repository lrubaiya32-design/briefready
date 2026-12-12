import { DATE_PATTERN, DATE_PATTERN_INDIC, DIGIT } from "./classify";
import type { Extractor, QuestionWriter } from "./pipeline";
import type { ExtractKind, ExtractedItem } from "./schemas";

/**
 * Deterministic stand-in for Gemini, used when GEMINI_API_KEY is not set
 * (and in tests). It finds stated items with fixed keyword patterns, and
 * always quotes the matching text exactly as written.
 */

interface Pattern {
  kind: ExtractKind;
  re: RegExp;
  label: (m: string) => string;
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Unicode-aware word boundaries (JS \b only knows ASCII letters). */
const B = "(?<![\\p{L}\\p{M}\\p{N}])";
const E = "(?![\\p{L}\\p{M}\\p{N}])";
const words = (alternatives: string) => new RegExp(`${B}(?:${alternatives})${E}`, "giu");
const NUM = `(?:${DIGIT}+|one|two|three|four|five|six|seven|eight|nine|ten|twelve|twenty)`;

// Order matters: earlier patterns claim text first. Counts of pieces come
// before deliverables so "5 blog articles" is not read as "a blog".
// Responsibilities come before dates so "we will send the text next week"
// stays one content item; design comes before deliverables so "our existing
// logo" is branding, not the thing to build.
const PATTERNS: Pattern[] = [
  {
    kind: "quantity",
    re: new RegExp(
      `${B}${NUM}\\s+(?:(?:blog |seo )?articles?|(?:blog |instagram |social media )?posts|captions|product descriptions|लेख|आर्टिकल|পোস্ট|আর্টিকেল|লেখা)${E}`,
      "giu",
    ),
    label: (m) => `Pieces: ${m}`,
  },
  {
    kind: "length",
    re: new RegExp(`${DIGIT}[\\d,]*\\s*(?:-\\s*${DIGIT}+\\s*)?(?:words?|शब्द|শব্দ)${E}`, "giu"),
    label: (m) => `Length: ${m}`,
  },
  {
    kind: "revisions",
    re: new RegExp(
      `${B}${NUM}\\s+(?:rounds? of (?:changes|revisions|edits)|revisions?|रिविज़न|राउंड|রিভিশন|রাউন্ড)${E}`,
      "giu",
    ),
    label: (m) => `Revisions: ${m}`,
  },
  {
    kind: "files",
    re: words("source files?|editable files?|(?:psd|ai|figma|eps) files?|सोर्स फ़ाइल|সোর্স ফাইল"),
    label: (m) => `Source files: ${m}`,
  },
  {
    kind: "format",
    re: new RegExp(`${B}(?:png|svg|jpe?g|print|instagram (?:post|story)s?|a4|a3)${E}|${DIGIT}+\\s?[x×]\\s?${DIGIT}+(?:\\s?px)?`, "giu"),
    label: (m) => `Format: ${m}`,
  },
  {
    kind: "tone",
    re: /\b(?:friendly|formal|casual|fun|witty|conversational)\s+tone\b|\btone\s+(?:should be|is)\s+\w+/gi,
    label: (m) => `Tone: ${m}`,
  },
  {
    kind: "seo",
    re: /\bseo keywords?\b[^.\n]{0,40}|\bkeywords?:\s*[^.\n]{1,60}/gi,
    label: (m) => `SEO: ${m}`,
  },
  {
    kind: "design",
    re: /\b(?:(?:our|my|the|existing) (?:logo|brand(?:ing)?|brand colou?rs|colou?rs|style ?guide)|figma(?: files?)?|mock-?ups?|wireframes?|dark mode)\b/gi,
    label: (m) => `Design: ${m}`,
  },
  {
    kind: "deliverable",
    re: /\b(?:online (?:store|shop)|e-?commerce (?:site|website|store)|landing page|mobile app|web app|iphone app|android app|ios app|website|web site|webshop|blog|portfolio site|app|dashboard|logo|newsletter template|chrome extension|chatbot|api)\b/gi,
    label: (m) => `Deliverable: ${m}`,
  },
  {
    kind: "page",
    re: /\b(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten)\s+(?:pages?|screens?|sections?)\b|\b(?:home|about(?: us)?|contact(?: us)?|services|pricing|faq|team|menu|gallery)\s+(?:page|screen)s?\b/gi,
    label: (m) => `Pages: ${m}`,
  },
  {
    kind: "feature",
    re: /\b(?:contact form|booking (?:form|system|calendar)|online booking|appointments? booking|bookings?|online ordering|online orders?|ordering form|payments?|checkout|shopping cart|cart|log ?in|sign ?up|user accounts?|newsletter sign-?up|search|photo gallery|image gallery|live chat|reviews|map|blog section|admin panel|push notifications|order tracking|calendar|subscriptions?)\b/gi,
    label: (m) => `Feature: ${m}`,
  },
  {
    kind: "responsibility",
    re: /\b(?:i|we|i'll|we'll|i will|we will)\b[^.\n]{0,30}?\b(?:provide|supply|send|write|give you|hand over|upload|share)\b[^.\n]{0,40}/gi,
    label: (m) => `Client provides: ${m}`,
  },
  {
    kind: "date",
    re: new RegExp(DATE_PATTERN.source, "gi"),
    label: (m) => `Deadline: ${m}`,
  },
  {
    kind: "audience",
    re: /\b(?:aimed at|target(?:ing)?|for (?:our |my )?(?:customers|clients|students|parents|kids|children|teens|seniors|patients|members|tourists|small businesses|professionals|staff|employees))\b[^.,\n]{0,40}/gi,
    label: (m) => `Audience: ${m}`,
  },
  {
    kind: "platform",
    re: /\b(?:wordpress|shopify|wix|squarespace|webflow|react native|react|next\.?js|vue|angular|django|laravel|ios|android|flutter|aws|vercel|netlify)\b/gi,
    label: (m) => `Platform: ${m}`,
  },
  {
    kind: "budget",
    re: /(?:budget(?: is| of)?\s*(?:about|around|up to|max(?:imum)?)?\s*)?[$£€]\s?\d[\d,.]*k?|\b\d[\d,.]*\s?(?:usd|eur|gbp|dollars|pounds|euros)\b/gi,
    label: (m) => `Budget: ${m}`,
  },
  {
    kind: "acceptance",
    re: /\b(?:done when|finished when|complete when|sign[- ]off|signoff|acceptance)\b[^.\n]{0,60}/gi,
    label: (m) => `Done when: ${m}`,
  },
  {
    kind: "offline",
    re: words("offline|without internet|ऑफ़लाइन|ऑफलाइन|অফলাইন"),
    label: (m) => `Offline: ${m}`,
  },
  {
    kind: "publishing",
    re: words("play ?store|app ?store|google play|प्ले स्टोर|প্লে স্টোর"),
    label: (m) => `Publishing: ${m}`,
  },
  /* ---- Hindi and Bengali ---- */
  {
    kind: "responsibility",
    re: /(?:हम|मैं)[^।.\n]{0,30}?(?:देंगे|दूँगा|दूंगा|दूँगी|दूंगी|भेजेंगे)|(?:আমরা|আমি)[^।.\n]{0,30}?(?:দেব|দেবো|পাঠাব|পাঠাবো)/gu,
    label: (m) => `Client provides: ${m}`,
  },
  {
    kind: "deliverable",
    re: words("वेबसाइट|ऐप|एप|लोगो|पोस्टर|ওয়েবসাইট|অ্যাপ|লোগো|পোস্টার"),
    label: (m) => `Deliverable: ${m}`,
  },
  {
    kind: "page",
    re: new RegExp(`${DIGIT}+\\s*(?:पेज|पन्ने|পেজ|পাতা)${E}`, "giu"),
    label: (m) => `Pages: ${m}`,
  },
  {
    kind: "date",
    re: new RegExp(DATE_PATTERN_INDIC.source, "giu"),
    label: (m) => `Deadline: ${m}`,
  },
  {
    kind: "budget",
    re: new RegExp(`(?:₹|৳|rs\\.?)\\s?${DIGIT}[${DIGIT.slice(1, -1)},.]*|${DIGIT}[${DIGIT.slice(1, -1)},.]*\\s?(?:रुपये|रुपए|টাকা|rupees|taka)`, "giu"),
    label: (m) => `Budget: ${m}`,
  },
  {
    kind: "platform",
    re: words("एंड्रॉइड|एंड्रॉयड|आईफोन|অ্যান্ড্রয়েড|আইফোন"),
    label: (m) => `Platform: ${m}`,
  },
];

export function mockExtract(request: string): ExtractedItem[] {
  const items: ExtractedItem[] = [];
  const taken: Array<[number, number]> = [];
  for (const p of PATTERNS) {
    for (const m of request.matchAll(p.re)) {
      const quote = m[0].trim();
      if (!quote) continue;
      const start = m.index ?? 0;
      const end = start + m[0].length;
      if (taken.some(([s, e]) => start < e && end > s)) continue;
      taken.push([start, end]);
      items.push({ kind: p.kind, text: cap(p.label(quote)), quote });
    }
  }
  return items;
}

export const mockExtractor: Extractor = {
  async extract(request) {
    return { items: mockExtract(request) };
  },
};

/**
 * The mock writer returns no drafts: assembleQuestions() then fills every
 * slot with the fixed template question, which is fully deterministic.
 */
export const mockWriter: QuestionWriter = {
  async write() {
    return [];
  },
};
