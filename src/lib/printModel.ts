/** What the printed / PDF brief contains, built by code from the workspace. */
import { briefReadiness, briefTitle } from "./briefs";
import { TO_BE_CONFIRMED } from "./pipeline";
import { PROJECT_TYPE_LABELS } from "./topics";
import type { Workspace } from "./workspace";

export interface PrintModel {
  title: string;
  date: string;
  typeLabel: string;
  readiness: string;
  readinessDetail: string;
  requestLang: string;
  questionLang: string;
  sample: boolean;
  brief: Array<{ label: string; value: string; confirmed: boolean }>;
  confirmed: Array<{ text: string; quote?: string }>;
  toBeConfirmed: Array<{ label: string; reason: string }>;
  questions: string[];
  checklist: Array<{ text: string; done: boolean }>;
}

export function formatPrintDate(iso: string, locale?: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString(locale ?? "en-GB", { day: "numeric", month: "long", year: "numeric" });
}

export function printModel(ws: Workspace, now: string = new Date().toISOString()): PrintModel {
  const r = briefReadiness(ws);
  return {
    title: briefTitle(ws),
    date: formatPrintDate(now),
    typeLabel: PROJECT_TYPE_LABELS[ws.analysis.projectType],
    readiness: r.label,
    readinessDetail: `${r.covered} of ${r.total} key decisions confirmed · ${ws.unclear.length} unclear`,
    requestLang: ws.analysis.language,
    questionLang: ws.analysis.questionLang,
    sample: !!ws.sample,
    brief: ws.brief.map((f) => ({ label: f.label, value: f.value, confirmed: f.confirmed })),
    confirmed: ws.confirmed.map((c) => ({ text: c.text, quote: c.quote })),
    // Everything still open: missing decisions, vague points, and brief fields nobody confirmed.
    toBeConfirmed: [
      ...ws.missing.map((m) => {
        const i = m.text.indexOf(":");
        return i > 0
          ? { label: m.text.slice(0, i).trim(), reason: m.text.slice(i + 1).trim() || TO_BE_CONFIRMED }
          : { label: m.text, reason: TO_BE_CONFIRMED };
      }),
      ...ws.unclear.map((u) => ({ label: u.quote ? `“${u.quote}”` : u.text, reason: u.text })),
      ...ws.brief
        .filter((f) => !f.confirmed && !ws.missing.some((m) => m.topic === f.topic))
        .map((f) => ({ label: f.label, reason: TO_BE_CONFIRMED })),
    ],
    questions: ws.questions.map((q) => q.text),
    checklist: ws.checklist.map((c) => ({ text: c.text, done: c.done })),
  };
}
