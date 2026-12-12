import { cleanQuote, findQuoteSpan, type Span } from "./normalize";
import type { ExtractedItem } from "./schemas";
import { ALL_VAGUE_WORDS } from "./vagueWords";

export type RejectReason = "not-in-request" | "too-short" | "vague-only" | "duplicate";

export interface VerifiedItem extends ExtractedItem {
  /** The quote exactly as written in the request (original casing/spacing). */
  quote: string;
  span: Span;
}

export interface RejectedItem {
  item: ExtractedItem;
  reason: RejectReason;
}

export interface QuoteCheckResult {
  verified: VerifiedItem[];
  rejected: RejectedItem[];
}

const STOPWORDS = new Set(
  (
    "a an the and or but of to for in on at by with from as is are be been it its this that these those " +
    "i we you he she they me us our your my their please need needs want wants would like could can " +
    "make build create do get have has some any very really just also so too all more " +
    // Hinglish filler
    "hai hain chahiye karna karo kar mujhe humein hume ek aur bhi ke ki ko se liye mera meri hamara pls plz " +
    // Hindi filler
    "है हैं चाहिए करना करो कर मुझे हमें एक और भी के की को से लिए मेरा मेरी हमारा हमारी बनाना बनाओ बना दो " +
    // Bengali filler
    "একটা একটি চাই আমার আমাদের করে করুন দিন দাও এবং আর ও জন্য বানাতে বানিয়ে লাগবে হবে"
  )
    .split(" ")
    .map((w) => w.normalize("NFD")),
);

const VAGUE_SET = new Set(ALL_VAGUE_WORDS.map((v) => cleanQuote(v.phrase)));

/**
 * True when a quote says nothing concrete: once vague words and filler
 * words are removed, nothing is left. e.g. "quickly", "as soon as possible",
 * "make it modern". Such quotes can never be Confirmed.
 */
export function isVagueOnly(quote: string): boolean {
  let q = cleanQuote(quote);
  // Remove multi-word vague phrases first.
  for (const phrase of [...VAGUE_SET].sort((a, b) => b.length - a.length)) {
    if (phrase.includes(" ") || phrase.includes("-")) {
      q = q.split(phrase).join(" ");
    }
  }
  const words = q
    .split(/[^\p{L}\p{M}\p{N}$£€₹৳%]+/u)
    .filter(Boolean)
    .filter((w) => !STOPWORDS.has(w) && !VAGUE_SET.has(w));
  return words.length === 0;
}

/**
 * The quote check. An extracted item is kept only if its quote, after
 * normalising whitespace, quote marks and case, is a real substring of the
 * request. The returned quote is re-cut from the ORIGINAL request so the UI
 * always shows the client's exact words, never the model's version.
 */
export function checkQuotes(request: string, items: ExtractedItem[]): QuoteCheckResult {
  const verified: VerifiedItem[] = [];
  const rejected: RejectedItem[] = [];
  const seen = new Set<string>();

  for (const item of items) {
    const cleaned = cleanQuote(item.quote);
    if (cleaned.replace(/[^\p{L}\p{M}\p{N}]/gu, "").length < 2) {
      rejected.push({ item, reason: "too-short" });
      continue;
    }
    const span = findQuoteSpan(request, item.quote);
    if (!span) {
      rejected.push({ item, reason: "not-in-request" });
      continue;
    }
    const exact = request.slice(span.start, span.end);
    if (isVagueOnly(exact)) {
      rejected.push({ item, reason: "vague-only" });
      continue;
    }
    const key = `${item.kind}|${cleaned}`;
    if (seen.has(key)) {
      rejected.push({ item, reason: "duplicate" });
      continue;
    }
    seen.add(key);
    verified.push({ ...item, quote: exact, span });
  }
  return { verified, rejected };
}
