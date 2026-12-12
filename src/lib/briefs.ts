/**
 * "My briefs": every brief the user made, kept in this browser only (localStorage).
 * Pure functions over a list, so they are easy to test; the component saves the list.
 */
import { z } from "zod";
import { computeReadiness, type Readiness } from "./readiness";
import { requiredTopics } from "./topics";
import { newBriefId, REPLY_SEPARATOR, WorkspaceSchema, type Workspace } from "./workspace";

export const BRIEFS_KEY = "briefready:v1:briefs";
/** All keys BriefReady writes start with this; "Delete all my data" removes every one. */
export const STORAGE_PREFIX = "briefready:";
/** Keeps the list well under the usual 5 MB browser limit. */
export const MAX_BRIEFS = 40;

export const BriefEntrySchema = z.object({
  id: z.string().min(1),
  input: z.string(),
  workspace: WorkspaceSchema,
});
export type BriefEntry = z.infer<typeof BriefEntrySchema>;

/**
 * Read the saved list. Entries that cannot be read are skipped (not the whole list),
 * and `skipped` says how many, so the page can tell the user.
 */
export function parseBriefs(v: unknown): { briefs: BriefEntry[]; skipped: number } {
  if (!Array.isArray(v)) return { briefs: [], skipped: v === null || v === undefined ? 0 : 1 };
  const briefs: BriefEntry[] = [];
  const seen = new Set<string>();
  let skipped = 0;
  for (const raw of v) {
    const r = BriefEntrySchema.safeParse(raw);
    if (!r.success || seen.has(r.data.id)) {
      skipped++;
      continue;
    }
    seen.add(r.data.id);
    briefs.push({ ...r.data, workspace: { ...r.data.workspace, briefId: r.data.id } });
  }
  return { briefs, skipped };
}

/** A short greeting line such as "Hi there," or "Dear Sam," tells nothing about the job. */
const GREETING = /^(hi|hello|hey|dear|good (morning|afternoon|evening)|namaste|नमस्ते|নমস্কার)\b[^.?]{0,20}[,!]?$/i;

/** Automatic name: the first meaningful line of the request (not a greeting), else the deliverable. */
export function autoTitle(ws: Workspace): string {
  const original = ws.analysis.request.split(REPLY_SEPARATOR)[0];
  const line =
    original
      .split("\n")
      .map((l) => l.trim())
      .find((l) => l && !GREETING.test(l)) ?? "";
  if (line) return line.length > 60 ? `${line.slice(0, 60).trimEnd()}…` : line;
  const deliverable = ws.brief.find((f) => f.topic === "deliverable" && f.confirmed)?.value;
  return deliverable?.slice(0, 80) || "Untitled brief";
}

export function briefTitle(ws: Workspace): string {
  return ws.title.trim() || autoTitle(ws);
}

export function briefReadiness(ws: Workspace): Readiness {
  return computeReadiness(ws.missing.length, ws.unclear.length, requiredTopics(ws.analysis.projectType).length);
}

function stamp(entry: BriefEntry): string {
  return entry.workspace.updatedAt || entry.workspace.createdAt;
}

/** Newest first. */
export function sortBriefs(list: BriefEntry[]): BriefEntry[] {
  return [...list].sort((a, b) => (stamp(b) > stamp(a) ? 1 : stamp(b) < stamp(a) ? -1 : 0));
}

/** Add the brief, or replace the saved copy with the same id. Newest first, capped. */
export function upsertBrief(list: BriefEntry[], entry: BriefEntry): BriefEntry[] {
  const rest = list.filter((b) => b.id !== entry.id);
  return sortBriefs([entry, ...rest]).slice(0, MAX_BRIEFS);
}

export function entryFrom(ws: Workspace, input: string): BriefEntry {
  return { id: ws.briefId, input, workspace: ws };
}

export function renameBrief(list: BriefEntry[], id: string, title: string, now: string): BriefEntry[] {
  const clean = title.trim().slice(0, 200);
  return list.map((b) =>
    b.id === id ? { ...b, workspace: { ...b.workspace, title: clean, updatedAt: now } } : b,
  );
}

/**
 * A copy under a new id. The answer link is not copied: answers sent back must
 * match exactly one brief.
 */
export function duplicateBrief(
  list: BriefEntry[],
  id: string,
  now: string,
  newId: string = newBriefId(),
): { list: BriefEntry[]; copy: BriefEntry | null } {
  const src = list.find((b) => b.id === id);
  if (!src) return { list, copy: null };
  const copy: BriefEntry = {
    id: newId,
    input: src.input,
    workspace: {
      ...src.workspace,
      briefId: newId,
      title: `Copy of ${briefTitle(src.workspace)}`.slice(0, 200),
      createdAt: now,
      updatedAt: now,
      clientLink: null,
      changes: null,
    },
  };
  return { list: upsertBrief(list, copy), copy };
}

export function deleteBrief(list: BriefEntry[], id: string): BriefEntry[] {
  return list.filter((b) => b.id !== id);
}

/** Case-insensitive search in the name, the request and the project type. */
export function searchBriefs(list: BriefEntry[], query: string): BriefEntry[] {
  const q = query.trim().toLocaleLowerCase();
  if (!q) return list;
  return list.filter((b) => {
    const hay = [briefTitle(b.workspace), b.workspace.analysis.request, b.workspace.analysis.projectType]
      .join("\n")
      .toLocaleLowerCase();
    return hay.includes(q);
  });
}

/** Remove every BriefReady key from this browser. Returns how many were removed. */
export function clearAllData(storage: Pick<Storage, "length" | "key" | "removeItem">): number {
  const keys: string[] = [];
  for (let i = 0; i < storage.length; i++) {
    const k = storage.key(i);
    if (k && k.startsWith(STORAGE_PREFIX)) keys.push(k);
  }
  for (const k of keys) storage.removeItem(k);
  return keys.length;
}
