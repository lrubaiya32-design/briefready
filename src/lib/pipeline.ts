import { classifyItem } from "./classify";
import { checkQuotes, type VerifiedItem } from "./quoteCheck";
import type {
  Analysis,
  BriefField,
  ChecklistEntry,
  ExtractedItem,
  Question,
  ReviewItem,
} from "./schemas";
import { REQUIRED_TOPICS, TOPICS, TOPIC_IDS, topicPriority, type TopicId } from "./topics";
import { findVagueWords } from "./vagueWords";

export const TO_BE_CONFIRMED = "To be confirmed";

/* ---------------- Step 2+: build review items ---------------- */

export function toConfirmed(verified: VerifiedItem[]): ReviewItem[] {
  return verified
    .slice()
    .sort((a, b) => a.span.start - b.span.start)
    .map((v, i) => ({
      id: `c${i + 1}`,
      status: "confirmed" as const,
      topic: classifyItem(v.kind, v.quote),
      text: v.text,
      quote: v.quote,
    }));
}

/** Step 3: vague-word flags -> Unclear items. */
export function toUnclear(request: string): ReviewItem[] {
  return findVagueWords(request).map((m, i) => ({
    id: `u${i + 1}`,
    status: "unclear" as const,
    topic: m.topic,
    text: `"${m.quote}" is vague. ${m.why}`,
    quote: m.quote,
  }));
}

/**
 * Step 4: gap check. Every required key decision that is not covered by a
 * verified Confirmed item becomes Missing. Unclear items do NOT count as
 * coverage ("quickly" is not a deadline).
 */
export function findGaps(confirmed: ReviewItem[]): ReviewItem[] {
  const covered = new Set<TopicId>(
    confirmed.filter((c) => c.status === "confirmed" && c.quote).map((c) => c.topic),
  );
  return REQUIRED_TOPICS.filter((t) => !covered.has(t)).map((t) => ({
    id: `m-${t}`,
    status: "missing" as const,
    topic: t,
    text: `${TOPICS[t].label}: ${TOPICS[t].missingText}`,
  }));
}

/* ---------------- Step 5: questions ---------------- */

/** A slot = one question to write, for one topic's Unclear/Missing items. */
export interface QuestionSlot {
  id: string;
  topic: TopicId;
  itemIds: string[];
  vagueQuotes: string[];
  missing: boolean;
}

/**
 * Group Unclear + Missing items by topic so the client is never asked the
 * same thing twice ("quickly" and a missing deadline share one question).
 * Confirmed items never get a slot.
 */
export function buildQuestionSlots(items: ReviewItem[]): QuestionSlot[] {
  const byTopic = new Map<TopicId, QuestionSlot>();
  for (const item of items) {
    if (item.status === "confirmed") continue;
    let slot = byTopic.get(item.topic);
    if (!slot) {
      slot = { id: `q-${item.topic}`, topic: item.topic, itemIds: [], vagueQuotes: [], missing: false };
      byTopic.set(item.topic, slot);
    }
    slot.itemIds.push(item.id);
    if (item.status === "unclear" && item.quote) slot.vagueQuotes.push(item.quote);
    if (item.status === "missing") slot.missing = true;
  }
  return sortByPriority([...byTopic.values()]);
}

/** Fixed priority: deadline, definition of done, then the rest of TOPIC_IDS. */
export function sortByPriority<T extends { topic: TopicId }>(list: T[]): T[] {
  return list
    .map((x, i) => ({ x, i }))
    .sort((a, b) => topicPriority(a.x.topic) - topicPriority(b.x.topic) || a.i - b.i)
    .map(({ x }) => x);
}

/** Plain, deterministic question per topic (used in mock mode and as fallback). */
export function templateQuestion(slot: QuestionSlot, deliverable = "project"): string {
  const said =
    slot.vagueQuotes.length > 0
      ? ` You said ${slot.vagueQuotes.map((q) => `"${q}"`).join(" and ")}. What does that mean in practice?`
      : "";
  const base: Record<TopicId, string> = {
    deadline: `What date does the ${deliverable} need to go live?`,
    done: `How will we both know the ${deliverable} is finished? What must be working for you to sign it off?`,
    deliverable: "What exactly should be built or delivered (for example a website, app, logo or document)?",
    pages: "Which pages or screens do you need?",
    features: "What are the main things people must be able to do with it?",
    content: "Who will provide the text, images and other content, and when?",
    audience: "Who is it for? Who are the main users or customers?",
    design: "Do you have a logo, brand colours, or examples of designs you like?",
    platform: "Are there any platform, hosting or technology requirements?",
    budget: "What budget do you have for this?",
    other: "Is there anything else we should agree on before starting?",
  };
  return `${base[slot.topic]}${said}`;
}

/**
 * Merge AI-written questions with the slots. Code decides which questions
 * exist and in what order: AI text is used only for known slot ids, any
 * slot the AI skipped gets the template question.
 */
export function assembleQuestions(
  slots: QuestionSlot[],
  drafts: Array<{ id: string; question: string }>,
  deliverable?: string,
): Question[] {
  const byId = new Map<string, string>();
  for (const d of drafts) {
    if (!byId.has(d.id)) byId.set(d.id, d.question.trim());
  }
  return slots.map((s) => ({
    id: s.id,
    topic: s.topic,
    itemIds: s.itemIds,
    text: byId.get(s.id) || templateQuestion(s, deliverable),
  }));
}

/* ---------------- Step 6: brief + checklist ---------------- */

export function buildBrief(confirmed: ReviewItem[]): BriefField[] {
  const topics = TOPIC_IDS.filter((t) => TOPICS[t].required || t === "budget" || t === "other");
  return topics
    .map((t) => {
      const quotes = confirmed
        .filter((c) => c.status === "confirmed" && c.topic === t && c.quote)
        .map((c) => c.quote as string);
      const unique = [...new Set(quotes)];
      return {
        topic: t,
        label: TOPICS[t].label,
        value: unique.length ? unique.join("; ") : TO_BE_CONFIRMED,
        confirmed: unique.length > 0,
      };
    })
    .filter((f) => TOPICS[f.topic].required || f.confirmed);
}

export function buildChecklist(confirmed: ReviewItem[]): ChecklistEntry[] {
  return REQUIRED_TOPICS.map((t) => {
    const quotes = confirmed.filter((c) => c.topic === t && c.quote).map((c) => c.quote as string);
    const ok = quotes.length > 0;
    return {
      id: `k-${t}`,
      text: ok
        ? `${TOPICS[t].label}: ${[...new Set(quotes)].join("; ")}`
        : `${TOPICS[t].label}: ${TO_BE_CONFIRMED}`,
      done: ok,
    };
  });
}

/** Short name for the deliverable, used inside template questions. */
export function deliverableName(confirmed: ReviewItem[]): string | undefined {
  const d = confirmed.find((c) => c.topic === "deliverable" && c.quote);
  if (!d?.quote) return undefined;
  const q = d.quote.replace(/^(?:a|an|the|new|my|our)\s+/i, "").trim();
  return q.length > 0 && q.length <= 40 ? q.toLowerCase() : undefined;
}

/* ---------------- Whole pipeline ---------------- */

export interface Extractor {
  extract(request: string): Promise<ExtractedItem[]>;
}

export interface QuestionWriter {
  write(
    request: string,
    slots: QuestionSlot[],
    items: ReviewItem[],
  ): Promise<Array<{ id: string; question: string }>>;
}

export interface RunOptions {
  extractor: Extractor;
  writer: QuestionWriter;
  mode: "ai" | "mock";
}

/** Runs steps 1-6. AI reads (extract, write questions); code decides everything else. */
export async function runPipeline(request: string, opts: RunOptions): Promise<Analysis> {
  const extracted = await opts.extractor.extract(request);
  const { verified, rejected } = checkQuotes(request, extracted);
  const confirmed = toConfirmed(verified);
  const unclear = toUnclear(request);
  const missing = findGaps(confirmed);

  const slots = buildQuestionSlots([...unclear, ...missing]);
  const drafts = slots.length
    ? await opts.writer.write(request, slots, [...unclear, ...missing])
    : [];
  const deliverable = deliverableName(confirmed);
  const questions = assembleQuestions(slots, drafts, deliverable);

  return {
    mode: opts.mode,
    request,
    confirmed,
    unclear,
    missing,
    questions,
    brief: buildBrief(confirmed),
    checklist: buildChecklist(confirmed),
    rejectedCount: rejected.length,
  };
}
