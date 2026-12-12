/**
 * Language detection for requests. Code decides, from the characters and a
 * small word list; no AI is involved.
 *
 *  - Devanagari letters  -> Hindi
 *  - Bengali letters     -> Bengali
 *  - Latin letters with several common Hindi words ("Hinglish") -> Hindi
 *  - anything else       -> English
 */

export const LANGS = ["en", "hi", "bn"] as const;
export type Lang = (typeof LANGS)[number];

export const LANG_LABELS: Record<Lang, string> = {
  en: "English",
  hi: "हिन्दी",
  bn: "বাংলা",
};

/** English name of each language, used in AI prompts and the UI. */
export const LANG_NAMES: Record<Lang, string> = {
  en: "English",
  hi: "Hindi",
  bn: "Bengali",
};

export type Script = "latin" | "devanagari" | "bengali" | "mixed";

export interface LangInfo {
  lang: Lang;
  script: Script;
  /** Hindi written in Latin letters. */
  hinglish: boolean;
}

const DEVANAGARI = /[ऀ-ॿ]/gu;
const BENGALI = /[ঀ-৿]/gu;
const LATIN = /[A-Za-z]/g;

/**
 * Common Hindi words written in Latin letters. Two or more distinct hits
 * mark a request as Hinglish. Words that are also English ("main", "to",
 * "do") are left out on purpose.
 */
const HINGLISH_WORDS = [
  "hai", "hain", "chahiye", "chaiye", "karna", "karni", "karo", "kar", "kardo", "kar do", "karke",
  "mujhe", "muje", "humein", "hume", "hamein", "hamara", "hamari", "mera", "meri", "mere", "apna",
  "aap", "aapko", "tum", "banana", "banani", "banao", "bana", "banwana", "jaldi", "accha", "achha",
  "acha", "acchi", "achhi", "badhiya", "sundar", "sasta", "aur", "bhi", "nahi", "nahin", "kya",
  "kaise", "kab", "tak", "liye", "ke", "ki", "ko", "se", "wala", "wali", "denge", "dunga", "dungi",
  "chahta", "chahti", "chahte", "paas", "abhi", "thoda", "zyada", "jyada", "bahut", "kuch",
];
const HINGLISH_RE = new RegExp(
  `(?<![A-Za-z])(?:${HINGLISH_WORDS.map((w) => w.replace(/ /g, "\\s+")).join("|")})(?![A-Za-z])`,
  "gi",
);

/** Very common two/three letter words that alone are weak signals. */
const WEAK = new Set(["ke", "ki", "ko", "se", "tak", "aur", "bhi", "kar", "bana"]);

export function detectLanguage(text: string): LangInfo {
  const dev = text.match(DEVANAGARI)?.length ?? 0;
  const ben = text.match(BENGALI)?.length ?? 0;
  const lat = text.match(LATIN)?.length ?? 0;

  if (dev > 0 || ben > 0) {
    const lang: Lang = dev >= ben ? "hi" : "bn";
    const native = Math.max(dev, ben);
    const script: Script = lat > native ? "mixed" : lang === "hi" ? "devanagari" : "bengali";
    return { lang, script, hinglish: false };
  }

  const hits = new Set((text.match(HINGLISH_RE) ?? []).map((w) => w.toLowerCase().replace(/\s+/g, " ")));
  const strong = [...hits].filter((w) => !WEAK.has(w)).length;
  if (strong >= 2 || (strong >= 1 && hits.size >= 3)) {
    return { lang: "hi", script: "latin", hinglish: true };
  }
  return { lang: "en", script: "latin", hinglish: false };
}

export function isLang(v: unknown): v is Lang {
  return typeof v === "string" && (LANGS as readonly string[]).includes(v);
}
