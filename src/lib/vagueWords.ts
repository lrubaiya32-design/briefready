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
    .split(/[\s-]+/)
    .map(escapeRegex)
    .join("[\\s\\-\\u2010-\\u2014]+");
  // Word boundaries that also respect hyphenated words ("fast-food" still
  // flags "fast", but "breakfast" does not).
  return new RegExp(`(?<![\\p{L}\\p{N}])${body}(?![\\p{L}\\p{N}])`, "giu");
}

/**
 * Find every vague phrase in the request. Each phrase is reported once
 * (first occurrence). Overlapping matches keep the longer phrase.
 */
export function findVagueWords(request: string, list: VagueWord[] = VAGUE_WORDS): VagueMatch[] {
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
