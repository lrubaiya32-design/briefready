/**
 * Bring a client's answers (from the answer link) into a brief. Code only:
 * each answer becomes a Confirmed item for its question's topic, quoting the
 * client's own words, and the review is rebuilt without calling the AI.
 */
import { answerSetKey, type AnswersPayload } from "./clientLink";
import { cleanQuote } from "./normalize";
import { rederive } from "./pipeline";
import type { Analysis, ExtractKind, Question, StatedItem } from "./schemas";
import { topicLabel, type TopicId } from "./topics";

/** Heading put under the request; pipeline.originalPart() splits on it. */
export const ANSWERS_HEADING = "\n\nClient answers (from the answer link):\n";

const KIND_FOR_TOPIC: Record<TopicId, ExtractKind> = {
  deadline: "date",
  done: "acceptance",
  deliverable: "deliverable",
  pages: "page",
  features: "feature",
  content: "responsibility",
  audience: "audience",
  design: "design",
  platform: "platform",
  app_platforms: "platform",
  login: "login",
  offline: "offline",
  store: "publishing",
  formats: "format",
  revisions: "revisions",
  source_files: "files",
  brand_assets: "design",
  pieces: "quantity",
  word_count: "length",
  tone: "tone",
  seo: "seo",
  budget: "budget",
  other: "constraint",
};

export interface ImportResult {
  /** True when this exact set of answers was imported before: nothing changed. */
  alreadyImported: boolean;
  analysis: Analysis;
  /** Answers that are now Confirmed. */
  added: number;
  /** Answers already in the brief (same topic, same words). */
  duplicates: number;
  /** "I don't know yet" answers: their questions stay open. */
  dontKnow: number;
  /** Answers too vague or too short to confirm (e.g. "soon"): still open. */
  notConfirmed: number;
  key: string;
}

const short = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

export function importAnswers(
  analysis: Analysis,
  payload: AnswersPayload,
  importedKeys: readonly string[],
  currentQuestions: Question[] = analysis.questions,
): ImportResult {
  const key = answerSetKey(payload);
  const base = { analysis, added: 0, duplicates: 0, dontKnow: 0, notConfirmed: 0, key };
  if (importedKeys.includes(key)) return { ...base, alreadyImported: true };

  const type = analysis.projectType;
  const already = new Set(analysis.stated.map((s) => `${s.topic ?? ""}|${cleanQuote(s.quote)}`));

  let dontKnow = 0;
  let duplicates = 0;
  const fresh: StatedItem[] = [];
  const seen = new Set<string>();
  for (const a of payload.answers) {
    if (a.answer === null) {
      dontKnow++;
      continue;
    }
    const k = `${a.topic}|${cleanQuote(a.answer)}`;
    if (already.has(k) || seen.has(k)) {
      duplicates++;
      continue;
    }
    seen.add(k);
    fresh.push({
      kind: KIND_FOR_TOPIC[a.topic],
      text: `Client answered: ${short(a.answer, 90)}`,
      quote: a.answer,
      topic: a.topic,
    });
  }

  if (fresh.length === 0) {
    return { ...base, alreadyImported: false, dontKnow, duplicates };
  }

  const lines = fresh.map((s) => `- ${topicLabel(s.topic as TopicId, type)}: ${s.quote}`).join("\n");
  const request = `${analysis.request.trimEnd()}${ANSWERS_HEADING}${lines}`;
  const next = rederive(analysis, { request, extraStated: fresh }, currentQuestions);

  const kept = new Set(next.stated.filter((s) => s.topic).map((s) => `${s.topic}|${cleanQuote(s.quote)}`));
  const added = fresh.filter((s) => kept.has(`${s.topic}|${cleanQuote(s.quote)}`)).length;
  return {
    alreadyImported: false,
    analysis: next,
    added,
    duplicates,
    dontKnow,
    notConfirmed: fresh.length - added,
    key,
  };
}
