import { z } from "zod";
import {
  AnalysisSchema,
  BriefFieldSchema,
  ChecklistEntrySchema,
  QuestionSchema,
  ReviewItemSchema,
  type Analysis,
} from "./schemas";

/** The editable copy of an analysis that the user works on. */
export const WorkspaceSchema = z.object({
  analysis: AnalysisSchema,
  confirmed: z.array(ReviewItemSchema),
  unclear: z.array(ReviewItemSchema),
  missing: z.array(ReviewItemSchema),
  questions: z.array(QuestionSchema),
  brief: z.array(BriefFieldSchema),
  checklist: z.array(ChecklistEntrySchema),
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
} as const;

export const MAX_VERSIONS = 10;

export function workspaceFrom(analysis: Analysis): Workspace {
  return {
    analysis,
    confirmed: analysis.confirmed,
    unclear: analysis.unclear,
    missing: analysis.missing,
    questions: analysis.questions,
    brief: analysis.brief,
    checklist: analysis.checklist,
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
