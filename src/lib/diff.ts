/**
 * "What changed": compare the brief before and after the client's answers.
 * Pure code, so the same answers always give the same summary.
 */
import { briefReadiness } from "./briefs";
import type { ReviewItem } from "./schemas";
import type { Changes, Workspace } from "./workspace";

const itemKey = (i: ReviewItem) => `${i.topic}|${(i.quote ?? i.text).trim().toLowerCase()}`;
const questionKey = (t: string) => t.trim().toLowerCase().replace(/\s+/g, " ");

function snapshot(ws: Workspace) {
  const r = briefReadiness(ws);
  return { label: r.label, covered: r.covered, total: r.total, unclear: ws.unclear.length };
}

export function diffWorkspaces(
  before: Workspace,
  after: Workspace,
  source: Changes["source"],
  at: string = new Date().toISOString(),
): Changes {
  const had = new Set(before.confirmed.map(itemKey));
  const wasMissing = new Set(before.missing.map((m) => m.topic));
  const wasUnclear = new Set(before.unclear.map((u) => u.topic));
  const nowConfirmed = after.confirmed
    .filter((c) => !had.has(itemKey(c)))
    .map((c) => ({
      text: c.text,
      quote: c.quote,
      from: wasMissing.has(c.topic) ? ("missing" as const) : wasUnclear.has(c.topic) ? ("unclear" as const) : ("new" as const),
    }));
  const oldQuestions = new Set(before.questions.map((q) => questionKey(q.text)));
  const newQuestions = after.questions.map((q) => q.text).filter((t) => !oldQuestions.has(questionKey(t)));
  const stillAsked = new Set(after.questions.map((q) => q.topic));
  const answeredQuestions = before.questions.filter((q) => q.topic !== "other" && !stillAsked.has(q.topic)).length;
  return {
    at,
    source,
    nowConfirmed,
    newQuestions,
    answeredQuestions,
    before: snapshot(before),
    after: snapshot(after),
  };
}

/** True when the answers changed nothing visible. */
export function isNoChange(c: Changes): boolean {
  return (
    c.nowConfirmed.length === 0 &&
    c.newQuestions.length === 0 &&
    c.answeredQuestions === 0 &&
    c.before.covered === c.after.covered &&
    c.before.unclear === c.after.unclear
  );
}
