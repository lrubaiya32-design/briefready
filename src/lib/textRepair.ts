/**
 * Guards against "mojibake" in AI output: UTF-8 bytes that arrive as Latin-1
 * characters (e.g. "à¦ª" instead of "প"). Seen once from the question writer
 * for a Bengali request. Code repairs what decodes cleanly; whatever is still
 * garbled is not shown (the caller falls back to a template or the quote).
 */

/** A UTF-8 lead byte followed by a continuation byte, both read as Latin-1. */
const GARBLED = /[Â-ô][\u0080-¿]/;
const HIGH_RUN = /[\u0080-ÿ]{2,}/g;

const decoder = typeof TextDecoder !== "undefined" ? new TextDecoder("utf-8", { fatal: true }) : null;

export function looksGarbled(s: string): boolean {
  return GARBLED.test(s);
}

/** Decode runs of Latin-1 characters that are really UTF-8 bytes. Leaves anything else as it is. */
export function repairMojibake(s: string): string {
  if (!decoder || !GARBLED.test(s)) return s;
  return s.replace(HIGH_RUN, (run) => {
    try {
      const bytes = Uint8Array.from(run, (ch) => ch.charCodeAt(0));
      const out = decoder.decode(bytes);
      return out.includes("�") ? run : out;
    } catch {
      return run;
    }
  });
}

/** Repair every string inside parsed JSON. */
export function repairDeep<T>(value: T): T {
  if (typeof value === "string") return repairMojibake(value) as T;
  if (Array.isArray(value)) return value.map((v) => repairDeep(v)) as T;
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, repairDeep(v)])) as T;
  }
  return value;
}
