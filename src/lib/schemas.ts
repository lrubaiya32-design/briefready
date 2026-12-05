import { z } from "zod";
import { TOPIC_IDS } from "./topics";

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

export const AnalysisSchema = z.object({
  mode: z.enum(["ai", "mock"]),
  request: z.string(),
  confirmed: z.array(ReviewItemSchema),
  unclear: z.array(ReviewItemSchema),
  missing: z.array(ReviewItemSchema),
  questions: z.array(QuestionSchema),
  brief: z.array(BriefFieldSchema),
  checklist: z.array(ChecklistEntrySchema),
  rejectedCount: z.number().int().min(0),
});
export type Analysis = z.infer<typeof AnalysisSchema>;
