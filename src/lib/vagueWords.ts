import type { TopicId } from "./topics";

/**
 * Editable list of vague words/phrases. Each one that appears in a request
 * becomes an Unclear item quoting the exact phrase.
 *
 * `topic` says which key decision the vague word is (vaguely) about, so the
 * follow-up question lands in the right place in the priority order.
 * Multi-word phrases come first so they win over single words.
 */
export interface VagueWord {
  phrase: string;
  topic: TopicId;
  why: string;
}

export const VAGUE_WORDS: VagueWord[] = [
  { phrase: "as soon as possible", topic: "deadline", why: "No actual date is given." },
  { phrase: "user-friendly", topic: "features", why: "Means different things to different people." },
  { phrase: "user friendly", topic: "features", why: "Means different things to different people." },
  { phrase: "easy to use", topic: "features", why: "Means different things to different people." },
  { phrase: "high quality", topic: "done", why: "No measurable standard is given." },
  { phrase: "high-quality", topic: "done", why: "No measurable standard is given." },
  { phrase: "state of the art", topic: "design", why: "No concrete style or technology is named." },
  { phrase: "state-of-the-art", topic: "design", why: "No concrete style or technology is named." },
  { phrase: "eye-catching", topic: "design", why: "No concrete style is described." },
  { phrase: "look good", topic: "design", why: "No concrete style is described." },
  { phrase: "looks good", topic: "design", why: "No concrete style is described." },
  { phrase: "some pages", topic: "pages", why: "The number of pages is not stated." },
  { phrase: "a few pages", topic: "pages", why: "The number of pages is not stated." },
  { phrase: "etc", topic: "features", why: "The full list is not stated." },
  { phrase: "asap", topic: "deadline", why: "No actual date is given." },
  { phrase: "quickly", topic: "deadline", why: "No actual date is given." },
  { phrase: "quick", topic: "deadline", why: "No actual date is given." },
  { phrase: "fast", topic: "deadline", why: "Could mean delivery speed or site speed; no number is given." },
  { phrase: "soon", topic: "deadline", why: "No actual date is given." },
  { phrase: "urgent", topic: "deadline", why: "No actual date is given." },
  { phrase: "urgently", topic: "deadline", why: "No actual date is given." },
  { phrase: "modern", topic: "design", why: "No concrete style is described." },
  { phrase: "sleek", topic: "design", why: "No concrete style is described." },
  { phrase: "clean", topic: "design", why: "No concrete style is described." },
  { phrase: "nice", topic: "design", why: "No concrete style is described." },
  { phrase: "beautiful", topic: "design", why: "No concrete style is described." },
  { phrase: "stylish", topic: "design", why: "No concrete style is described." },
  { phrase: "cool", topic: "design", why: "No concrete style is described." },
  { phrase: "professional", topic: "design", why: "No concrete style or standard is described." },
  { phrase: "simple", topic: "features", why: "The scope is not defined." },
  { phrase: "basic", topic: "features", why: "The scope is not defined." },
  { phrase: "minimal", topic: "features", why: "The scope is not defined." },
  { phrase: "intuitive", topic: "features", why: "Means different things to different people." },
  { phrase: "responsive", topic: "platform", why: "Devices and screen sizes are not listed." },
  { phrase: "scalable", topic: "platform", why: "Expected traffic or growth is not stated." },
  { phrase: "secure", topic: "platform", why: "No security requirements are listed." },
  { phrase: "seo-friendly", topic: "features", why: "No SEO goals are given." },
  { phrase: "cheap", topic: "budget", why: "No budget figure is given." },
  { phrase: "affordable", topic: "budget", why: "No budget figure is given." },
  { phrase: "low cost", topic: "budget", why: "No budget figure is given." },
  { phrase: "low-cost", topic: "budget", why: "No budget figure is given." },
  { phrase: "something like", topic: "design", why: "The reference is not specific." },
  { phrase: "stuff", topic: "features", why: "The items are not named." },
  { phrase: "things", topic: "features", why: "The items are not named." },
  { phrase: "catchy", topic: "tone", why: "No concrete tone or style is described." },
  { phrase: "engaging", topic: "tone", why: "No concrete tone or style is described." },
  { phrase: "a few articles", topic: "pieces", why: "The number of pieces is not stated." },
  { phrase: "some articles", topic: "pieces", why: "The number of pieces is not stated." },
  { phrase: "some posts", topic: "pieces", why: "The number of pieces is not stated." },
];

const SOON = "No actual date is given.";
const STYLE = "No concrete style or standard is described.";
const SCOPE = "The scope is not defined.";
const PRICE = "No budget figure is given.";
const PAGES = "The number of pages is not stated.";

/** Hindi (Devanagari) vague words. */
export const VAGUE_WORDS_HI: VagueWord[] = [
  { phrase: "जल्द से जल्द", topic: "deadline", why: SOON },
  { phrase: "जल्दी से जल्दी", topic: "deadline", why: SOON },
  { phrase: "जल्दी", topic: "deadline", why: SOON },
  { phrase: "जल्द", topic: "deadline", why: SOON },
  { phrase: "तुरंत", topic: "deadline", why: SOON },
  { phrase: "फटाफट", topic: "deadline", why: SOON },
  { phrase: "अच्छा", topic: "design", why: STYLE },
  { phrase: "अच्छी", topic: "design", why: STYLE },
  { phrase: "अच्छे", topic: "design", why: STYLE },
  { phrase: "बढ़िया", topic: "design", why: STYLE },
  { phrase: "सुंदर", topic: "design", why: STYLE },
  { phrase: "आधुनिक", topic: "design", why: STYLE },
  { phrase: "मॉडर्न", topic: "design", why: STYLE },
  { phrase: "प्रोफेशनल", topic: "design", why: STYLE },
  { phrase: "आकर्षक", topic: "design", why: STYLE },
  { phrase: "शानदार", topic: "design", why: STYLE },
  { phrase: "कम बजट", topic: "budget", why: PRICE },
  { phrase: "सस्ता", topic: "budget", why: PRICE },
  { phrase: "सस्ती", topic: "budget", why: PRICE },
  { phrase: "यूज़र फ्रेंडली", topic: "features", why: "Means different things to different people." },
  { phrase: "आसान", topic: "features", why: SCOPE },
  { phrase: "सरल", topic: "features", why: SCOPE },
  { phrase: "सिंपल", topic: "features", why: SCOPE },
  { phrase: "कुछ पेज", topic: "pages", why: PAGES },
  { phrase: "कुछ पन्ने", topic: "pages", why: PAGES },
  { phrase: "वगैरह", topic: "features", why: "The full list is not stated." },
];

/** Bengali vague words. */
export const VAGUE_WORDS_BN: VagueWord[] = [
  { phrase: "যত তাড়াতাড়ি সম্ভব", topic: "deadline", why: SOON },
  { phrase: "তাড়াতাড়ি", topic: "deadline", why: SOON },
  { phrase: "দ্রুত", topic: "deadline", why: SOON },
  { phrase: "শীঘ্রই", topic: "deadline", why: SOON },
  { phrase: "এখনই", topic: "deadline", why: SOON },
  { phrase: "ভালো", topic: "design", why: STYLE },
  { phrase: "সুন্দর", topic: "design", why: STYLE },
  { phrase: "আধুনিক", topic: "design", why: STYLE },
  { phrase: "মডার্ন", topic: "design", why: STYLE },
  { phrase: "প্রফেশনাল", topic: "design", why: STYLE },
  { phrase: "আকর্ষণীয়", topic: "design", why: STYLE },
  { phrase: "দারুণ", topic: "design", why: STYLE },
  { phrase: "কম খরচে", topic: "budget", why: PRICE },
  { phrase: "কম বাজেটে", topic: "budget", why: PRICE },
  { phrase: "সস্তা", topic: "budget", why: PRICE },
  { phrase: "সহজ", topic: "features", why: SCOPE },
  { phrase: "সিম্পল", topic: "features", why: SCOPE },
  { phrase: "কয়েকটা পেজ", topic: "pages", why: PAGES },
  { phrase: "কিছু পেজ", topic: "pages", why: PAGES },
  { phrase: "ইত্যাদি", topic: "features", why: "The full list is not stated." },
];

/** Hindi and Bengali vague words written in Latin letters (Hinglish / Banglish). */
export const VAGUE_WORDS_LATIN: VagueWord[] = [
  { phrase: "jaldi se jaldi", topic: "deadline", why: SOON },
  { phrase: "jaldi", topic: "deadline", why: SOON },
  { phrase: "jald", topic: "deadline", why: SOON },
  { phrase: "turant", topic: "deadline", why: SOON },
  { phrase: "fatafat", topic: "deadline", why: SOON },
  { phrase: "taratari", topic: "deadline", why: SOON },
  { phrase: "accha", topic: "design", why: STYLE },
  { phrase: "achha", topic: "design", why: STYLE },
  { phrase: "acchi", topic: "design", why: STYLE },
  { phrase: "achhi", topic: "design", why: STYLE },
  { phrase: "badhiya", topic: "design", why: STYLE },
  { phrase: "sundar", topic: "design", why: STYLE },
  { phrase: "sundor", topic: "design", why: STYLE },
  { phrase: "zabardast", topic: "design", why: STYLE },
  { phrase: "bhalo", topic: "design", why: STYLE },
  { phrase: "sasta", topic: "budget", why: PRICE },
  { phrase: "sasti", topic: "budget", why: PRICE },
  { phrase: "sosta", topic: "budget", why: PRICE },
  { phrase: "aasan", topic: "features", why: SCOPE },
  { phrase: "asaan", topic: "features", why: SCOPE },
  { phrase: "kuch pages", topic: "pages", why: PAGES },
];

/** Every list together: English, Hindi, Bengali and Latin-script Hindi/Bengali. */
export const ALL_VAGUE_WORDS: VagueWord[] = [
  ...VAGUE_WORDS,
  ...VAGUE_WORDS_HI,
  ...VAGUE_WORDS_BN,
  ...VAGUE_WORDS_LATIN,
];

export interface VagueMatch {
  phrase: string;
  /** Exact text as it appears in the request. */
  quote: string;
  topic: TopicId;
  why: string;
  start: number;
  end: number;
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function phraseRegex(phrase: string): RegExp {
  // Spaces/hyphens in the phrase may be any whitespace or hyphen in the text.
  const body = phrase
    .normalize("NFC")
    .split(/[\s-]+/)
    .map(escapeRegex)
    .join("[\\s\\-\\u2010-\\u2014]+");
  // Word boundaries that also respect hyphenated words ("fast-food" still
  // flags "fast", but "breakfast" does not). Combining marks (\p{M}) count as
  // part of a word, so Hindi "जल्द" does not match inside "जल्दी".
  return new RegExp(`(?<![\\p{L}\\p{M}\\p{N}])${body}(?![\\p{L}\\p{M}\\p{N}])`, "giu");
}

/**
 * Find every vague phrase in the request. Each phrase is reported once
 * (first occurrence). Overlapping matches keep the longer phrase.
 */
export function findVagueWords(request: string, list: VagueWord[] = ALL_VAGUE_WORDS): VagueMatch[] {
  const sorted = [...list].sort((a, b) => b.phrase.length - a.phrase.length);
  const taken: Array<[number, number]> = [];
  const seen = new Set<string>();
  const matches: VagueMatch[] = [];

  for (const vw of sorted) {
    const re = phraseRegex(vw.phrase);
    for (const m of request.matchAll(re)) {
      const start = m.index ?? 0;
      const end = start + m[0].length;
      const overlaps = taken.some(([s, e]) => start < e && end > s);
      if (overlaps) continue;
      taken.push([start, end]);
      const key = m[0].toLowerCase().replace(/[\s\-‐-—]+/g, " ");
      if (seen.has(key)) continue;
      seen.add(key);
      matches.push({ phrase: vw.phrase, quote: m[0], topic: vw.topic, why: vw.why, start, end });
    }
  }
  return matches.sort((a, b) => a.start - b.start);
}

/** Does the text contain at least one vague phrase? */
export function hasVagueWord(text: string): boolean {
  return findVagueWords(text).length > 0;
}
