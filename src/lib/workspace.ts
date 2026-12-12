import { z } from "zod";
import {
  AnalysisSchema,
  BriefFieldSchema,
  ChecklistEntrySchema,
  QuestionSchema,
  ReviewItemSchema,
  type Analysis,
} from "./schemas";

const ReadinessSnapshotSchema = z.object({
  label: z.string(),
  covered: z.number(),
  total: z.number(),
  unclear: z.number(),
});

/** What one round of client answers changed. Computed by code (see diff.ts). */
export const ChangesSchema = z.object({
  at: z.string(),
  source: z.enum(["answers", "reply"]),
  nowConfirmed: z.array(
    z.object({ text: z.string(), quote: z.string().optional(), from: z.enum(["missing", "unclear", "new"]) }),
  ),
  newQuestions: z.array(z.string()),
  answeredQuestions: z.number(),
  before: ReadinessSnapshotSchema,
  after: ReadinessSnapshotSchema,
});
export type Changes = z.infer<typeof ChangesSchema>;

/** The editable copy of an analysis that the user works on. */
export const WorkspaceSchema = z.object({
  analysis: AnalysisSchema,
  confirmed: z.array(ReviewItemSchema),
  unclear: z.array(ReviewItemSchema),
  missing: z.array(ReviewItemSchema),
  questions: z.array(QuestionSchema),
  brief: z.array(BriefFieldSchema),
  checklist: z.array(ChecklistEntrySchema),
  /** The client answer link made for this brief (id lets us match answers back). */
  clientLink: z
    .object({ id: z.string(), createdAt: z.string(), title: z.string().default("") })
    .nullable()
    .default(null),
  /** "linkId:answeredAt" of answer sets already imported, so a link opened twice adds nothing. */
  importedAnswerIds: z.array(z.string()).default([]),
  /** Stable id of the brief in "My briefs". "" for briefs saved before polish (given one on load). */
  briefId: z.string().default(""),
  /** Name the user gave the brief; "" means "use the automatic title". */
  title: z.string().max(200).default(""),
  createdAt: z.string().default(""),
  updatedAt: z.string().default(""),
  /** Set when this is a bundled sample result, not the user's own request. */
  sample: z.object({ id: z.string(), image: z.string().optional() }).nullable().default(null),
  /** What the last import of client answers changed (shown in "What changed"). */
  changes: z.lazy(() => ChangesSchema).nullable().catch(null).default(null),
});
export type Workspace = z.infer<typeof WorkspaceSchema>;

export const VersionSchema = z.object({
  id: z.string(),
  createdAt: z.string(),
  workspace: WorkspaceSchema,
});
export type Version = z.infer<typeof VersionSchema>;

export const SavedStateSchema = z.object({
  input: z.string(),
  workspace: WorkspaceSchema.nullable(),
});
export type SavedState = z.infer<typeof SavedStateSchema>;

export const STORAGE_KEYS = {
  current: "briefready:v1:current",
  versions: "briefready:v1:versions",
  /** Set while an analysis is running, so a refresh mid-way can offer to run it again. */
  pending: "briefready:v1:pending",
} as const;

export const MAX_VERSIONS = 10;

export function newBriefId(): string {
  return `b-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function workspaceFrom(analysis: Analysis, now: string = new Date().toISOString()): Workspace {
  return {
    analysis,
    confirmed: analysis.confirmed,
    unclear: analysis.unclear,
    missing: analysis.missing,
    questions: analysis.questions,
    brief: analysis.brief,
    checklist: analysis.checklist,
    clientLink: null,
    importedAnswerIds: [],
    briefId: newBriefId(),
    title: "",
    createdAt: now,
    updatedAt: now,
    sample: null,
    changes: null,
  };
}

export const REPLY_SEPARATOR = "\n\nClient reply:\n";

/** Build the text sent for a reply-loop update. */
export function combineReply(request: string, reply: string): string {
  return `${request.trimEnd()}${REPLY_SEPARATOR}${reply.trim()}`;
}

export function parseVersions(v: unknown): Version[] | null {
  const r = z.array(VersionSchema).safeParse(v);
  return r.success ? r.data : null;
}

export function parseSaved(v: unknown): SavedState | null {
  const r = SavedStateSchema.safeParse(v);
  return r.success ? r.data : null;
}

export const PendingSchema = z.object({
  text: z.string(),
  what: z.enum(["analyse", "reply"]),
  startedAt: z.number(),
});
export type Pending = z.infer<typeof PendingSchema>;

export function parsePending(v: unknown): Pending | null {
  const r = PendingSchema.safeParse(v);
  return r.success ? r.data : null;
}

/** Keep the brief's identity and client-link state when the analysis inside a workspace is rebuilt. */
export function replaceAnalysis(ws: Workspace, analysis: Analysis): Workspace {
  return {
    ...workspaceFrom(analysis),
    clientLink: ws.clientLink,
    importedAnswerIds: ws.importedAnswerIds,
    briefId: ws.briefId,
    title: ws.title,
    createdAt: ws.createdAt,
    updatedAt: ws.updatedAt,
    sample: ws.sample,
    changes: ws.changes,
  };
}

/** A new analysis of the open brief's request: fresh results, same brief (id, name, date). */
export function reanalysed(ws: Workspace, analysis: Analysis): Workspace {
  return { ...workspaceFrom(analysis), briefId: ws.briefId, title: ws.title, createdAt: ws.createdAt };
}

/** Old saved data has no brief id: give it one so it can be listed in "My briefs". */
export function withBriefId(ws: Workspace): Workspace {
  if (ws.briefId) return ws;
  const at = ws.updatedAt || ws.createdAt || new Date().toISOString();
  return { ...ws, briefId: newBriefId(), createdAt: ws.createdAt || at, updatedAt: at };
}
