/**
 * Text normalisation used by the quote check and by highlighting.
 *
 * Rules (applied to both the request and each quote):
 *  - Unicode canonical form: every character is decomposed (NFD), so a
 *    composed letter and its decomposed spelling match (e.g. Bengali "ড়"
 *    written as one code point or as "ড" + nukta). Requests are stored as NFC.
 *  - zero-width joiner / non-joiner / BOM / soft hyphen removed (common in
 *    Hindi and Bengali text copied from phones)
 *  - lower-case
 *  - curly single quotes / apostrophes -> '
 *  - curly double quotes -> "
 *  - en/em dashes -> -
 *  - any run of whitespace (incl. non-breaking spaces and newlines) -> one space
 *  - leading/trailing whitespace removed
 */

const CHAR_MAP: Record<string, string> = {
  "‘": "'",
  "’": "'",
  "‚": "'",
  "‛": "'",
  "′": "'",
  "`": "'",
  "´": "'",
  "“": '"',
  "”": '"',
  "„": '"',
  "‟": '"',
  "″": '"',
  "«": '"',
  "»": '"',
  "–": "-",
  "—": "-",
  "‒": "-",
  "−": "-",
  "…": "...",
  "।": ".",
  "॥": ".",
};

/** Invisible characters that must never stop a match. */
const INVISIBLE = new Set(["\u200b", "\u200c", "\u200d", "\u2060", "\ufeff", "\u00ad"]);

function isSpace(ch: string): boolean {
  return /\s/u.test(ch) || ch === " ";
}

export interface NormalizedText {
  /** The normalised string. */
  text: string;
  /** map[i] = index in the original string of normalised char i. */
  map: number[];
}

/** Normalise text and keep a map back to original character positions. */
export function normalizeWithMap(input: string): NormalizedText {
  const out: string[] = [];
  const map: number[] = [];
  let pendingSpace = -1; // original index of a pending whitespace run

  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (isSpace(ch)) {
      if (pendingSpace === -1) pendingSpace = i;
      continue;
    }
    if (pendingSpace !== -1) {
      if (out.length > 0) {
        out.push(" ");
        map.push(pendingSpace);
      }
      pendingSpace = -1;
    }
    if (INVISIBLE.has(ch)) continue;
    const replaced = CHAR_MAP[ch] ?? ch.normalize("NFD").toLowerCase();
    for (const r of replaced) {
      out.push(r);
      map.push(i);
    }
  }
  return { text: out.join(""), map };
}

export function normalize(input: string): string {
  return normalizeWithMap(input).text;
}

/**
 * Strip wrapping quote marks and trailing sentence punctuation that a model
 * may add around a quote ("website." -> website). Only edges are touched, so
 * the remaining text must still appear in the request verbatim.
 */
export function cleanQuote(quote: string): string {
  let q = normalize(quote);
  const edge = /^["'\s]+|["'\s.,;:!?]+$/g; // danda (।) is mapped to "." above
  let prev = "";
  while (prev !== q) {
    prev = q;
    q = q.replace(edge, "");
  }
  return q;
}

export interface Span {
  start: number;
  /** exclusive */
  end: number;
}

/**
 * Find a quote inside the original text using normalised matching and
 * return its span in ORIGINAL character positions, or null if absent.
 */
export function findQuoteSpan(original: string, quote: string): Span | null {
  const q = cleanQuote(quote);
  if (q.length === 0) return null;
  const norm = normalizeWithMap(original);
  const idx = norm.text.indexOf(q);
  if (idx === -1) return null;
  const start = norm.map[idx];
  const lastNormIdx = idx + q.length - 1;
  const end = norm.map[lastNormIdx] + 1;
  return { start, end };
}
