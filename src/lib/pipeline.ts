import { classifyItem } from "./classify";
import { detectLanguage, type Lang } from "./lang";
import { detectProjectType } from "./projectType";
import { baseQuestion, vagueFollowUp } from "./questions";
import { cleanQuote } from "./normalize";
import { checkQuotes } from "./quoteCheck";
import type {
  Analysis,
  BriefField,
  ChecklistEntry,
  ExtractedItem,
  Question,
  ReviewItem,
  StatedItem,
} from "./schemas";
import {
  DEFAULT_TYPE,
  requiredTopics,
  TOPICS,
  topicLabel,
  topicPriority,
  type ProjectType,
  type TopicId,
} from "./topics";
import { looksGarbled } from "./textRepair";
import { findVagueWords } from "./vagueWords";

export const TO_BE_CONFIRMED = "To be confirmed";

/** Text added under the request by the reply loop and by imported client answers. */
const FOLLOW_UP_HEADING = /\n\nClient (?:reply|answers)[^\n]*:\n/;

/** The request as the client first wrote it (without later replies). */
export function originalPart(request: string): string {
  return request.split(FOLLOW_UP_HEADING)[0];
}

/* ---------------- Step 2+: build review items ---------------- */

export function toConfirmed(
  verified: Array<StatedItem & { span?: { start: number } }>,
  type: ProjectType = DEFAULT_TYPE,
): ReviewItem[] {
  return verified
    .map((v, i) => ({ v, i, at: v.span?.start ?? i }))
    .sort((a, b) => a.at - b.at || a.i - b.i)
    .map(({ v }, i) => ({
      id: `c${i + 1}`,
      status: "confirmed" as const,
      topic: v.topic ?? classifyItem(v.kind, v.quote, type),
      // A garbled label is replaced by the verified quote itself.
      text: looksGarbled(v.text) ? v.quote : v.text,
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
 * Step 4: gap check. Every key decision of the project type that is not
 * covered by a verified Confirmed item becomes Missing. Unclear items do NOT
 * count as coverage ("quickly" is not a deadline).
 */
export function findGaps(confirmed: ReviewItem[], type: ProjectType = DEFAULT_TYPE): ReviewItem[] {
  const covered = new Set<TopicId>(
    confirmed.filter((c) => c.status === "confirmed" && c.quote).map((c) => c.topic),
  );
  // "5 blog articles" says what is delivered as well as how many.
  if (type === "content" && covered.has("pieces")) covered.add("deliverable");
  return requiredTopics(type)
    .filter((t) => !covered.has(t))
    .map((t) => ({
      id: `m-${t}`,
      status: "missing" as const,
      topic: t,
      text: `${topicLabel(t, type)}: ${TOPICS[t].missingText}`,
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
export function buildQuestionSlots(items: ReviewItem[], type: ProjectType = DEFAULT_TYPE): QuestionSlot[] {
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
  return sortByPriority([...byTopic.values()], type);
}

/** Fixed priority: deadline, definition of done, then the type's other decisions, then extras. */
export function sortByPriority<T extends { topic: TopicId }>(list: T[], type: ProjectType = DEFAULT_TYPE): T[] {
  return list
    .map((x, i) => ({ x, i }))
    .sort((a, b) => topicPriority(a.x.topic, type) - topicPriority(b.x.topic, type) || a.i - b.i)
    .map(({ x }) => x);
}

/** Plain, deterministic question per topic (demo mode, fallback, and language switch). */
export function templateQuestion(
  slot: QuestionSlot,
  deliverable = "project",
  lang: Lang = "en",
  type: ProjectType = DEFAULT_TYPE,
): string {
  return `${baseQuestion(slot.topic, lang, deliverable, type)}${vagueFollowUp(slot.vagueQuotes, lang)}`;
}

function usable(text: string | undefined): string | undefined {
  return text && !looksGarbled(text) ? text : undefined;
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
  lang: Lang = "en",
  type: ProjectType = DEFAULT_TYPE,
): Question[] {
  const byId = new Map<string, string>();
  for (const d of drafts) {
    if (!byId.has(d.id)) byId.set(d.id, d.question.trim());
  }
  return slots.map((s) => ({
    id: s.id,
    topic: s.topic,
    itemIds: s.itemIds,
    // Garbled AI text (see textRepair.ts) is never shown: the template is used instead.
    text: usable(byId.get(s.id)) || templateQuestion(s, deliverable, lang, type),
  }));
}

/* ---------------- Step 6: brief + checklist ---------------- */

function quotesFor(confirmed: ReviewItem[], topic: TopicId): string[] {
  return [
    ...new Set(
      confirmed.filter((c) => c.status === "confirmed" && c.topic === topic && c.quote).map((c) => c.quote as string),
    ),
  ];
}

/**
 * The brief: every key decision of the type (confirmed quote or "To be
 * confirmed"), then any other confirmed topic (budget, notes, ...).
 */
export function buildBrief(confirmed: ReviewItem[], type: ProjectType = DEFAULT_TYPE): BriefField[] {
  const required = requiredTopics(type);
  const extras = [...new Set(confirmed.map((c) => c.topic))]
    .filter((t) => !required.includes(t))
    .sort((a, b) => topicPriority(a, type) - topicPriority(b, type));
  return [...required, ...extras]
    .map((t) => {
      const quotes = quotesFor(confirmed, t);
      return {
        topic: t,
        label: topicLabel(t, type),
        value: quotes.length ? quotes.join("; ") : TO_BE_CONFIRMED,
        confirmed: quotes.length > 0,
      };
    })
    .filter((f) => required.includes(f.topic) || f.confirmed);
}

export function buildChecklist(confirmed: ReviewItem[], type: ProjectType = DEFAULT_TYPE): ChecklistEntry[] {
  return requiredTopics(type).map((t) => {
    const quotes = quotesFor(confirmed, t);
    const ok = quotes.length > 0;
    return {
      id: `k-${t}`,
      text: `${topicLabel(t, type)}: ${ok ? quotes.join("; ") : TO_BE_CONFIRMED}`,
      done: ok,
    };
  });
}

/** Short name for the deliverable, used inside English template questions. */
export function deliverableName(confirmed: ReviewItem[]): string | undefined {
  const d = confirmed.find((c) => c.topic === "deliverable" && c.quote);
  if (!d?.quote) return undefined;
  const q = d.quote.replace(/^(?:a|an|the|new|my|our)\s+/i, "").trim();
  // Only plain Latin names read well inside an English sentence.
  return q.length > 0 && q.length <= 40 && /^[\p{Script=Latin}\d\s'-]+$/u.test(q) ? q.toLowerCase() : undefined;
}

/* ---------------- The code part of the pipeline ---------------- */

export interface CoreResult {
  stated: StatedItem[];
  rejectedCount: number;
  confirmed: ReviewItem[];
  unclear: ReviewItem[];
  missing: ReviewItem[];
  slots: QuestionSlot[];
}

/**
 * Steps 2-5 (all code): quote check, topics, vague words, gaps, question
 * slots. Pure and deterministic, so the browser can re-run it instantly when
 * the user changes the project type.
 */
export function deriveCore(request: string, items: Array<ExtractedItem | StatedItem>, type: ProjectType): CoreResult {
  const { verified, rejected } = checkQuotes(request, items);
  const topicByQuote = new Map(
    items.filter((i): i is StatedItem => "topic" in i && !!i.topic).map((i) => [`${i.kind}|${cleanQuote(i.quote)}`, i.topic]),
  );
  const withTopic = verified.map((v) => ({ ...v, topic: topicByQuote.get(`${v.kind}|${cleanQuote(v.quote)}`) }));
  const confirmed = toConfirmed(withTopic, type);
  // A topic the client answered directly (answer link) is no longer unclear:
  // "quickly" is settled once the client has given the date.
  const answered = new Set(withTopic.map((v) => v.topic).filter(Boolean));
  const unclear = toUnclear(request).filter((u) => !answered.has(u.topic));
  const missing = findGaps(confirmed, type);
  const stated: StatedItem[] = withTopic.map(({ kind, text, quote, topic }) =>
    topic ? { kind, text, quote, topic } : { kind, text, quote },
  );
  return {
    stated,
    rejectedCount: rejected.length,
    confirmed,
    unclear,
    missing,
    slots: buildQuestionSlots([...unclear, ...missing], type),
  };
}

export interface Settings {
  projectType: ProjectType;
  typeSource: Analysis["typeSource"];
  typeKeywords: string[];
  language: Lang;
  questionLang: Lang;
}

/** Step 6: questions, brief and checklist. */
export function finishAnalysis(
  request: string,
  core: CoreResult,
  drafts: Array<{ id: string; question: string }>,
  settings: Settings,
  mode: "ai" | "mock",
  extraRejected = 0,
): Analysis {
  const type = settings.projectType;
  const deliverable = deliverableName(core.confirmed);
  return {
    mode,
    request,
    ...settings,
    stated: core.stated,
    confirmed: core.confirmed,
    unclear: core.unclear,
    missing: core.missing,
    questions: assembleQuestions(core.slots, drafts, deliverable, settings.questionLang, type),
    brief: buildBrief(core.confirmed, type),
    checklist: buildChecklist(core.confirmed, type),
    rejectedCount: core.rejectedCount + extraRejected,
  };
}

/* ---------------- Whole pipeline ---------------- */

export interface ExtractorResult {
  items: ExtractedItem[];
  /** The AI's guess at the project type (a hint only). */
  projectType?: ProjectType;
}

export interface Extractor {
  extract(request: string): Promise<ExtractedItem[] | ExtractorResult>;
}

export interface WriterOptions {
  lang: Lang;
  type: ProjectType;
}

export interface QuestionWriter {
  write(
    request: string,
    slots: QuestionSlot[],
    items: ReviewItem[],
    options?: WriterOptions,
  ): Promise<Array<{ id: string; question: string }>>;
}

export interface RunOptions {
  extractor: Extractor;
  writer: QuestionWriter;
  mode: "ai" | "mock";
  /** The user's own choice of project type (overrides detection). */
  projectType?: ProjectType;
  /** The user's own choice of question language (overrides detection). */
  questionLang?: Lang;
  /** Called as each real step starts, for the progress shown while waiting. */
  onStep?: (step: PipelineStep) => void;
  /** Stops before the next AI call when the user cancels or leaves. */
  signal?: AbortSignal;
}

/** The steps of one analysis, in order. Two of them call the AI (reading, questions). */
export const PIPELINE_STEPS = ["reading", "quotes", "gaps", "questions"] as const;
export type PipelineStep = (typeof PIPELINE_STEPS)[number];

export class PipelineAborted extends Error {
  constructor() {
    super("Analysis cancelled");
    this.name = "PipelineAborted";
  }
}

/** Runs steps 1-6. AI reads (extract, write questions); code decides everything else. */
export async function runPipeline(rawRequest: string, opts: RunOptions): Promise<Analysis> {
  const request = rawRequest.normalize("NFC");
  const step = (s: PipelineStep) => {
    if (opts.signal?.aborted) throw new PipelineAborted();
    opts.onStep?.(s);
  };
  step("reading");
  const extracted = await opts.extractor.extract(request);
  step("quotes");
  const result: ExtractorResult = Array.isArray(extracted) ? { items: extracted } : extracted;

  const original = originalPart(request);
  const detected = detectProjectType(original, result.projectType);
  const language = detectLanguage(original).lang;
  const settings: Settings = opts.projectType
    ? { projectType: opts.projectType, typeSource: "user", typeKeywords: [], language, questionLang: language }
    : {
        projectType: detected.type,
        typeSource: detected.source,
        typeKeywords: detected.keywords,
        language,
        questionLang: language,
      };
  if (opts.questionLang) settings.questionLang = opts.questionLang;

  const core = deriveCore(request, result.items, settings.projectType);
  step("gaps");
  step("questions");
  const drafts = core.slots.length
    ? await opts.writer.write(request, core.slots, [...core.unclear, ...core.missing], {
        lang: settings.questionLang,
        type: settings.projectType,
      })
    : [];
  return finishAnalysis(request, core, drafts, settings, opts.mode);
}

/* ---------------- Re-check in the browser ---------------- */

/** Stated items of an analysis saved before Round 3 (no `stated` field). */
function legacyStated(a: Analysis): StatedItem[] {
  const kindOf: Partial<Record<TopicId, StatedItem["kind"]>> = {
    deliverable: "deliverable",
    pages: "page",
    features: "feature",
    deadline: "date",
    content: "responsibility",
    audience: "audience",
    design: "design",
    platform: "platform",
    budget: "budget",
    done: "acceptance",
  };
  return a.confirmed
    .filter((c) => c.quote)
    .map((c) => ({ kind: kindOf[c.topic] ?? "constraint", text: c.text, quote: c.quote as string }));
}

/**
 * Rebuild an analysis for another project type and/or question language,
 * without calling the AI. Question wording is kept for topics that still
 * have a question in the same language; new ones use the fixed templates.
 */
export function rederive(
  a: Analysis,
  change: { projectType?: ProjectType; questionLang?: Lang; request?: string; extraStated?: StatedItem[] },
  currentQuestions: Question[] = a.questions,
): Analysis {
  const projectType = change.projectType ?? a.projectType;
  const questionLang = change.questionLang ?? a.questionLang;
  const request = (change.request ?? a.request).normalize("NFC");
  const stated = [...(a.stated.length ? a.stated : legacyStated(a)), ...(change.extraStated ?? [])];
  const core = deriveCore(request, stated, projectType);
  const drafts =
    questionLang === a.questionLang ? currentQuestions.map((q) => ({ id: q.id, question: q.text })) : [];
  const typeChanged = projectType !== a.projectType;
  return finishAnalysis(
    request,
    core,
    drafts,
    {
      projectType,
      typeSource: typeChanged ? "user" : a.typeSource,
      typeKeywords: typeChanged ? [] : a.typeKeywords,
      language: a.language,
      questionLang,
    },
    a.mode,
    // Items rejected by the AI quote check earlier stay counted.
    Math.max(0, a.rejectedCount),
  );
}
