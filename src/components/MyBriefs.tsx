"use client";

import { useId, useRef, useState } from "react";
import { briefReadiness, briefTitle, searchBriefs, type BriefEntry } from "@/lib/briefs";
import { PROJECT_TYPE_LABELS } from "@/lib/topics";
import { btn } from "./ui";

function formatDate(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

/** The list of briefs saved in this browser: open, rename, duplicate, delete, search. */
export function MyBriefs({
  briefs,
  openId,
  disabled,
  onOpen,
  onRename,
  onDuplicate,
  onDelete,
  onDeleteAll,
}: {
  briefs: BriefEntry[];
  openId: string | null;
  disabled: boolean;
  onOpen: (id: string) => void;
  onRename: (id: string, title: string) => void;
  onDuplicate: (id: string) => void;
  onDelete: (id: string) => void;
  onDeleteAll: () => void;
}) {
  const [query, setQuery] = useState("");
  const [renaming, setRenaming] = useState<{ id: string; draft: string } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [confirmAll, setConfirmAll] = useState(false);
  const searchId = useId();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const shown = searchBriefs(briefs, query);

  function saveRename() {
    if (!renaming) return;
    onRename(renaming.id, renaming.draft);
    setRenaming(null);
  }

  return (
    <section
      id="my-briefs"
      aria-labelledby={`${searchId}-h`}
      className="flex scroll-mt-4 flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm print:hidden"
      data-testid="my-briefs"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 id={`${searchId}-h`} ref={headingRef} tabIndex={-1} className="text-lg font-semibold focus:outline-none">
            My briefs <span className="text-sm font-normal text-slate-700">({briefs.length})</span>
          </h2>
          <p className="text-sm text-slate-700">Saved only in this browser. Nothing is kept on our servers.</p>
        </div>
      </div>

      {briefs.length === 0 ? (
        <p className="rounded-md border border-dashed border-slate-300 p-3 text-sm text-slate-700">
          No saved briefs yet. Each request you analyse is saved here automatically, so you can come back to it.
        </p>
      ) : (
        <>
          <div className="flex flex-col gap-1">
            <label htmlFor={searchId} className="text-sm font-semibold text-slate-900">
              Search my briefs
            </label>
            <input
              id={searchId}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Name, words from the request, or type"
              className="min-h-10 w-full rounded-md border border-slate-400 bg-white px-2 text-sm text-slate-900 placeholder:text-slate-600 focus-visible:outline-2 focus-visible:outline-indigo-700 sm:max-w-md"
            />
          </div>
          {shown.length === 0 ? (
            <p className="text-sm text-slate-700" role="status">
              No briefs match “{query}”.
            </p>
          ) : (
            <ul className="flex flex-col gap-2">
              {shown.map((b) => {
                const ws = b.workspace;
                const title = briefTitle(ws);
                const r = briefReadiness(ws);
                const isOpen = b.id === openId;
                return (
                  <li
                    key={b.id}
                    className={`flex flex-col gap-2 rounded-md border p-3 text-sm ${
                      isOpen ? "border-indigo-400 bg-indigo-50/50" : "border-slate-200"
                    }`}
                    data-testid="brief-entry"
                  >
                    {renaming?.id === b.id ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <label htmlFor={`${searchId}-r-${b.id}`} className="sr-only">
                          New name for {title}
                        </label>
                        <input
                          id={`${searchId}-r-${b.id}`}
                          autoFocus
                          value={renaming.draft}
                          maxLength={200}
                          onChange={(e) => setRenaming({ id: b.id, draft: e.target.value })}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") saveRename();
                            if (e.key === "Escape") setRenaming(null);
                          }}
                          className="min-h-10 min-w-0 flex-1 rounded-md border border-slate-400 px-2 text-sm focus-visible:outline-2 focus-visible:outline-indigo-700"
                        />
                        <button type="button" className={btn.secondary} onClick={saveRename}>
                          Save name
                        </button>
                        <button type="button" className={btn.secondary} onClick={() => setRenaming(null)}>
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <div className="flex flex-col gap-0.5">
                        <span className="font-semibold break-words text-slate-900" lang={ws.analysis.language}>
                          {title}
                          {isOpen ? <span className="ml-2 text-xs font-normal text-indigo-900">(open now)</span> : null}
                        </span>
                        <span className="text-xs text-slate-700">
                          {formatDate(ws.updatedAt || ws.createdAt)} · {PROJECT_TYPE_LABELS[ws.analysis.projectType]} ·{" "}
                          <span className="font-medium text-slate-900">{r.label}</span> ({r.covered} of {r.total} key
                          decisions)
                        </span>
                      </div>
                    )}

                    {confirmDelete === b.id ? (
                      <div role="group" aria-label={`Delete ${title}?`} className="flex flex-wrap items-center gap-2">
                        <span className="font-medium text-rose-900">Delete “{title}”? This cannot be undone.</span>
                        <button
                          type="button"
                          className={`${btn.secondary} border-rose-400 text-rose-900`}
                          onClick={() => {
                            setConfirmDelete(null);
                            onDelete(b.id);
                            requestAnimationFrame(() => headingRef.current?.focus());
                          }}
                        >
                          Yes, delete
                        </button>
                        <button type="button" className={btn.secondary} autoFocus onClick={() => setConfirmDelete(null)}>
                          Keep it
                        </button>
                      </div>
                    ) : renaming?.id !== b.id ? (
                      <div className="flex flex-wrap gap-1">
                        <button
                          type="button"
                          className={btn.secondary}
                          disabled={disabled || isOpen}
                          onClick={() => onOpen(b.id)}
                          aria-label={`Open ${title}`}
                        >
                          Open
                        </button>
                        <button
                          type="button"
                          className={btn.secondary}
                          disabled={disabled}
                          onClick={() => setRenaming({ id: b.id, draft: title })}
                          aria-label={`Rename ${title}`}
                        >
                          Rename
                        </button>
                        <button
                          type="button"
                          className={btn.secondary}
                          disabled={disabled}
                          onClick={() => onDuplicate(b.id)}
                          aria-label={`Duplicate ${title}`}
                        >
                          Duplicate
                        </button>
                        <button
                          type="button"
                          className={`${btn.secondary} text-rose-900`}
                          disabled={disabled}
                          onClick={() => setConfirmDelete(b.id)}
                          aria-label={`Delete ${title}`}
                        >
                          Delete
                        </button>
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}

      <div className="flex flex-col gap-2 border-t border-slate-200 pt-3">
        {confirmAll ? (
          <div role="group" aria-label="Delete all my data?" className="flex flex-wrap items-center gap-2 text-sm">
            <span className="font-medium text-rose-900">
              Delete every brief, version and draft saved by BriefReady in this browser? This cannot be undone.
            </span>
            <button
              type="button"
              className={`${btn.secondary} border-rose-400 text-rose-900`}
              onClick={() => {
                setConfirmAll(false);
                onDeleteAll();
              }}
            >
              Yes, delete everything
            </button>
            <button type="button" className={btn.secondary} autoFocus onClick={() => setConfirmAll(false)}>
              Keep my data
            </button>
          </div>
        ) : (
          <div>
            <button
              type="button"
              className={`${btn.secondary} text-rose-900`}
              disabled={disabled}
              onClick={() => setConfirmAll(true)}
            >
              Delete all my data
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
