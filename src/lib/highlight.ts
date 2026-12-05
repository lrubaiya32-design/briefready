import { findQuoteSpan } from "./normalize";
import type { ReviewItem } from "./schemas";

export interface Mark {
  start: number;
  end: number;
  status: "confirmed" | "unclear";
}

/** Non-overlapping highlight spans for quoted items (earlier, then longer, wins). */
export function computeMarks(request: string, items: ReviewItem[]): Mark[] {
  const raw: Mark[] = [];
  for (const item of items) {
    if (!item.quote || item.status === "missing") continue;
    const span = findQuoteSpan(request, item.quote);
    if (span) raw.push({ ...span, status: item.status });
  }
  raw.sort((a, b) => a.start - b.start || b.end - a.end);
  const out: Mark[] = [];
  let lastEnd = -1;
  for (const m of raw) {
    if (m.start >= lastEnd) {
      out.push(m);
      lastEnd = m.end;
    }
  }
  return out;
}
