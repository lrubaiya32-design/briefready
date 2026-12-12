import { REQUIRED_TOPICS } from "./topics";

export type ReadinessLevel = "not-ready" | "needs-answers" | "almost-ready" | "ready";

export interface Readiness {
  level: ReadinessLevel;
  label: string;
  covered: number;
  total: number;
  /** 0-100 */
  percent: number;
}

/**
 * "Ready to build" level, computed by code from how many key decisions are
 * confirmed vs missing, and how many vague points are still open.
 *  - ready:         nothing missing and nothing unclear
 *  - almost-ready:  at most 2 key decisions missing
 *  - needs-answers: at least 3 key decisions confirmed
 *  - not-ready:     fewer than 3 confirmed
 */
export function computeReadiness(
  missingCount: number,
  unclearCount: number,
  total: number = REQUIRED_TOPICS.length,
): Readiness {
  const missing = Math.min(Math.max(0, missingCount), total);
  const covered = total - missing;
  const percent = Math.round((covered / total) * 100);
  let level: ReadinessLevel;
  if (missing === 0 && unclearCount === 0) level = "ready";
  else if (missing <= 2) level = "almost-ready";
  else if (covered >= 3) level = "needs-answers";
  else level = "not-ready";
  const labels: Record<ReadinessLevel, string> = {
    ready: "Ready to build",
    "almost-ready": "Almost ready",
    "needs-answers": "Needs client answers",
    "not-ready": "Not ready to build",
  };
  return { level, label: labels[level], covered, total, percent };
}

export interface Blocker {
  /** The review item to jump to. */
  itemId: string;
  kind: "missing" | "unclear";
  /** Short name, e.g. "Deadline" or "“quickly”". */
  label: string;
  /** What to do about it. */
  hint: string;
}

/**
 * Why the brief is not "Ready to build" yet: every missing key decision, then
 * every vague point. Empty when it is ready.
 */
export function readinessBlockers(
  missing: Array<{ id: string; text: string }>,
  unclear: Array<{ id: string; text: string; quote?: string }>,
): Blocker[] {
  return [
    ...missing.map((m) => {
      const i = m.text.indexOf(":");
      return {
        itemId: m.id,
        kind: "missing" as const,
        label: i > 0 ? m.text.slice(0, i).trim() : m.text,
        hint: "Missing: ask the client",
      };
    }),
    ...unclear.map((u) => ({
      itemId: u.id,
      kind: "unclear" as const,
      label: u.quote ? `“${u.quote}”` : u.text,
      hint: "Vague: ask what it means",
    })),
  ];
}
