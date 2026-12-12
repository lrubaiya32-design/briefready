import { z } from "zod";
import { LANGS } from "./lang";
import { PROJECT_TYPES, TOPIC_IDS } from "./topics";

export const MAX_INPUT_CHARS = 5000;

/** Kinds of stated item the AI may report. */
export const EXTRACT_KINDS = [
  "deliverable",
  "page",
  "feature",
  "date",
  "responsibility",
  "audience",
  "design",
  "platform",
  "budget",
  "acceptance",
  "constraint",
  // Round 3: key decisions of apps, design jobs and content writing.
  "format",
  "revisions",
  "files",
  "quantity",
  "length",
  "tone",
  "seo",
  "login",
  "offline",
  "publishing",
] as const;
export type ExtractKind = (typeof EXTRACT_KINDS)[number];

/* ---------- AI output: extraction ---------- */

export const ExtractedItemSchema = z.object({
  kind: z.enum(EXTRACT_KINDS),
  text: z.string().trim().min(1).max(200),
  quote: z.string().trim().min(1).max(500),
});
export type ExtractedItem = z.infer<typeof ExtractedItemSchema>;

export const ExtractionSchema = z.object({
  items: z.array(ExtractedItemSchema).max(60),
  /** The AI's guess at the project type. A hint only: code decides. */
  projectType: z.enum(PROJECT_TYPES).optional().catch(undefined),
});
export type Extraction = z.infer<typeof ExtractionSchema>;

/* ---------- AI output: questions ---------- */

export const QuestionDraftSchema = z.object({
  id: z.string().min(1).max(40),
  question: z.string().trim().min(5).max(300),
});

export const QuestionDraftsSchema = z.object({
  questions: z.array(QuestionDraftSchema).max(40),
});
export type QuestionDrafts = z.infer<typeof QuestionDraftsSchema>;

/* ---------- API input ---------- */

export const AnalyseRequestSchema = z.object({
  text: z
    .string()
    .trim()
    .min(1, "Please paste a project request first.")
    .max(MAX_INPUT_CHARS, `The request is too long (max ${MAX_INPUT_CHARS} characters).`),
  /** Set when the user picked the project type themselves. */
  projectType: z.enum(PROJECT_TYPES).optional(),
  /** Set when the user picked the language for the client questions. */
  questionLang: z.enum(LANGS).optional(),
});

/* ---------- Pipeline output (also sent to the browser) ---------- */

const TopicSchema = z.enum(TOPIC_IDS);

export const ReviewItemSchema = z.object({
  id: z.string(),
  status: z.enum(["confirmed", "unclear", "missing"]),
  topic: TopicSchema,
  text: z.string(),
  /** Exact quote from the request. Always present for confirmed/unclear. */
  quote: z.string().optional(),
});
export type ReviewItem = z.infer<typeof ReviewItemSchema>;

export const QuestionSchema = z.object({
  id: z.string(),
  topic: TopicSchema,
  itemIds: z.array(z.string()),
  text: z.string(),
});
export type Question = z.infer<typeof QuestionSchema>;

export const BriefFieldSchema = z.object({
  topic: TopicSchema,
  label: z.string(),
  value: z.string(),
  confirmed: z.boolean(),
});
export type BriefField = z.infer<typeof BriefFieldSchema>;

export const ChecklistEntrySchema = z.object({
  id: z.string(),
  text: z.string(),
  done: z.boolean(),
});
export type ChecklistEntry = z.infer<typeof ChecklistEntrySchema>;

/** A verified stated item: its quote is an exact substring of the request. */
export const StatedItemSchema = z.object({
  kind: z.enum(EXTRACT_KINDS),
  text: z.string(),
  quote: z.string(),
  /** Set when code already knows the topic (e.g. a client's answer to a topic's question). */
  topic: TopicSchema.optional(),
});
export type StatedItem = z.infer<typeof StatedItemSchema>;

export const TYPE_SOURCES = ["keywords", "ai", "default", "user"] as const;

export const AnalysisSchema = z.object({
  mode: z.enum(["ai", "mock"]),
  request: z.string(),
  /** Project type decided by code (or chosen by the user). */
  projectType: z.enum(PROJECT_TYPES).default("website"),
  typeSource: z.enum(TYPE_SOURCES).default("default"),
  /** The words that decided the type, e.g. ["website"]. */
  typeKeywords: z.array(z.string()).default([]),
  /** Language the request is written in (detected by code). */
  language: z.enum(LANGS).default("en"),
  /** Language the client questions are written in. */
  questionLang: z.enum(LANGS).default("en"),
  /** Verified stated items, kept so the review can be re-checked in the browser. */
  stated: z.array(StatedItemSchema).default([]),
  confirmed: z.array(ReviewItemSchema),
  unclear: z.array(ReviewItemSchema),
  missing: z.array(ReviewItemSchema),
  questions: z.array(QuestionSchema),
  brief: z.array(BriefFieldSchema),
  checklist: z.array(ChecklistEntrySchema),
  rejectedCount: z.number().int().min(0),
});
export type Analysis = z.infer<typeof AnalysisSchema>;
