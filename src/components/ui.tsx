"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { copyText } from "@/lib/clipboard";

/* ---------------- Icons (decorative; text labels always accompany them) ---------------- */

export function CheckIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 20 20" fill="currentColor" className={className}>
      <path
        fillRule="evenodd"
        d="M16.7 5.3a1 1 0 0 1 0 1.4l-8 8a1 1 0 0 1-1.4 0l-4-4a1 1 0 1 1 1.4-1.4L8 12.6l7.3-7.3a1 1 0 0 1 1.4 0Z"
        clipRule="evenodd"
      />
    </svg>
  );
}

export function QuestionIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 20 20" fill="currentColor" className={className}>
      <path
        fillRule="evenodd"
        d="M10 18a8 8 0 1 0 0-16 8 8 0 0 0 0 16Zm-.9-11.6c-.4.3-.6.7-.6 1.1a1 1 0 1 1-2 0c0-1.1.5-2.1 1.4-2.7.9-.6 2-.8 3-.5 1.3.4 2.3 1.6 2.1 3-.1 1.2-1 1.9-1.6 2.3-.3.2-.5.4-.4.6v.3a1 1 0 1 1-2 0v-.3c0-1.2.8-1.9 1.3-2.3.6-.4.8-.6.8-.9 0-.4-.3-.8-.8-.9-.4-.1-.9 0-1.2.3ZM10 15.5a1.1 1.1 0 1 0 0-2.2 1.1 1.1 0 0 0 0 2.2Z"
        clipRule="evenodd"
      />
    </svg>
  );
}

export function MissingIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 20 20" fill="currentColor" className={className}>
      <path
        fillRule="evenodd"
        d="M10 18a8 8 0 1 0 0-16 8 8 0 0 0 0 16Zm-4-8a1 1 0 0 1 1-1h6a1 1 0 1 1 0 2H7a1 1 0 0 1-1-1Z"
        clipRule="evenodd"
      />
    </svg>
  );
}

export function WarningIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 20 20" fill="currentColor" className={className}>
      <path
        fillRule="evenodd"
        d="M8.3 2.9a2 2 0 0 1 3.4 0l6.1 10.6A2 2 0 0 1 16.1 16.5H3.9a2 2 0 0 1-1.7-3L8.3 2.9ZM10 6a1 1 0 0 0-1 1v3a1 1 0 1 0 2 0V7a1 1 0 0 0-1-1Zm0 8a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z"
        clipRule="evenodd"
      />
    </svg>
  );
}

/* ---------------- Status badge ---------------- */

export type Status = "confirmed" | "unclear" | "missing";

export const STATUS_STYLES: Record<Status, { label: string; badge: string; Icon: typeof CheckIcon }> = {
  confirmed: {
    label: "Confirmed",
    badge: "bg-emerald-100 text-emerald-900 ring-emerald-700/30",
    Icon: CheckIcon,
  },
  unclear: {
    label: "Unclear",
    badge: "bg-amber-100 text-amber-950 ring-amber-700/30",
    Icon: QuestionIcon,
  },
  missing: {
    label: "Missing",
    badge: "bg-rose-100 text-rose-900 ring-rose-700/30",
    Icon: MissingIcon,
  },
};

export function StatusBadge({ status }: { status: Status }) {
  const s = STATUS_STYLES[status];
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold ring-1 ${s.badge}`}
    >
      <s.Icon className="h-3.5 w-3.5" />
      {s.label}
    </span>
  );
}

/* ---------------- Buttons ---------------- */

const btnBase =
  "inline-flex items-center justify-center gap-1.5 rounded-md text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-700 disabled:cursor-not-allowed disabled:opacity-60";

export const btn = {
  primary: `${btnBase} bg-indigo-700 px-4 py-2 text-white hover:bg-indigo-800`,
  secondary: `${btnBase} border border-slate-300 bg-white px-3 py-1.5 text-slate-800 hover:bg-slate-50`,
  small: `${btnBase} px-2 py-1 text-xs text-slate-700 underline-offset-2 hover:bg-slate-100 hover:underline`,
  danger: `${btnBase} px-2 py-1 text-xs text-rose-800 underline-offset-2 hover:bg-rose-50 hover:underline`,
};

export function CopyButton({
  getText,
  label = "Copy",
  what,
  className = btn.secondary,
  copiedText = "Copied!",
  failedText = "Copy failed. Select the text and copy it yourself.",
}: {
  getText: () => string;
  copiedText?: string;
  failedText?: string;
  label?: string;
  /** What is being copied, for screen readers (e.g. "questions"). */
  what: string;
  className?: string;
}) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  async function onClick() {
    const ok = await copyText(getText());
    setState(ok ? "copied" : "failed");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setState("idle"), 2500);
  }

  return (
    <span className="inline-flex items-center gap-2">
      <button type="button" className={className} onClick={onClick} aria-label={what ? `${label} ${what}` : label}>
        {label}
      </button>
      <span role="status" aria-live="polite" className="text-xs text-slate-700">
        {state === "copied" ? copiedText : state === "failed" ? failedText : ""}
      </span>
    </span>
  );
}

/* ---------------- Section card ---------------- */

export function Card({
  title,
  description,
  actions,
  children,
  id,
  headingLevel = 2,
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  id?: string;
  headingLevel?: 2 | 3;
}) {
  const H = headingLevel === 2 ? "h2" : "h3";
  const autoId = useId();
  const headingId = `${id ?? autoId}-heading`;
  return (
    <section
      aria-labelledby={headingId}
      className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5"
    >
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div>
          <H id={headingId} tabIndex={-1} className="text-lg font-semibold text-slate-900 focus:outline-none">
            {title}
          </H>
          {description ? <p className="mt-0.5 text-sm text-slate-700">{description}</p> : null}
        </div>
        {actions ? <div className="flex flex-wrap items-center gap-2 print:hidden">{actions}</div> : null}
      </div>
      {children}
    </section>
  );
}

/* ---------------- Editable row ---------------- */

export function EditableRow({
  text,
  itemLabel,
  onSave,
  onRemove,
  before,
  after,
  multiline = true,
}: {
  text: string;
  /** Accessible name for the item, e.g. "confirmed item 2". */
  itemLabel: string;
  onSave: (text: string) => void;
  onRemove: () => void;
  before?: ReactNode;
  after?: ReactNode;
  multiline?: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(text);
  const editBtn = useRef<HTMLButtonElement>(null);
  const inputId = useId();

  function start() {
    setDraft(text);
    setEditing(true);
  }
  function finish(save: boolean) {
    if (save) {
      const t = draft.trim();
      if (t) onSave(t);
    }
    setEditing(false);
    requestAnimationFrame(() => editBtn.current?.focus());
  }

  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-start">
      {before}
      <div className="min-w-0 flex-1">
        {editing ? (
          <div className="flex flex-col gap-2">
            <label htmlFor={inputId} className="sr-only">
              Edit {itemLabel}
            </label>
            {multiline ? (
              <textarea
                id={inputId}
                autoFocus
                value={draft}
                rows={2}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Escape") finish(false);
                  if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) finish(true);
                }}
                className="w-full rounded-md border border-slate-400 p-2 text-sm focus-visible:outline-2 focus-visible:outline-indigo-700"
              />
            ) : (
              <input
                id={inputId}
                autoFocus
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Escape") finish(false);
                  if (e.key === "Enter") finish(true);
                }}
                className="w-full rounded-md border border-slate-400 p-2 text-sm focus-visible:outline-2 focus-visible:outline-indigo-700"
              />
            )}
            <div className="flex gap-2">
              <button
                type="button"
                className={btn.secondary}
                onClick={() => finish(true)}
                aria-label={`Save ${itemLabel}`}
              >
                Save
              </button>
              <button
                type="button"
                className={btn.secondary}
                onClick={() => finish(false)}
                aria-label={`Cancel editing ${itemLabel}`}
              >
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <>
            <p className="text-sm break-words whitespace-pre-wrap text-slate-900">{text}</p>
            {after}
          </>
        )}
      </div>
      {!editing ? (
        <div className="flex shrink-0 gap-1 print:hidden">
          <button
            ref={editBtn}
            type="button"
            className={btn.small}
            onClick={start}
            aria-label={`Edit ${itemLabel}`}
          >
            Edit
          </button>
          <button
            type="button"
            className={btn.danger}
            onClick={(e) => {
              // The row is about to disappear: keep keyboard focus in the section.
              const heading = e.currentTarget.closest("section")?.querySelector<HTMLElement>("h2, h3");
              onRemove();
              requestAnimationFrame(() => heading?.focus());
            }}
            aria-label={`Remove ${itemLabel}`}
          >
            Remove
          </button>
        </div>
      ) : null}
    </div>
  );
}

/* ---------------- Info tip ---------------- */

/**
 * A small "?" button that explains a term. The text shows on hover, on keyboard
 * focus and on tap; Escape hides it. Screen readers hear it as the button's description.
 */
export function InfoTip({ label, children }: { label: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const id = useId();
  return (
    <span className="relative inline-flex align-middle" onMouseLeave={() => setDismissed(false)}>
      <button
        type="button"
        aria-label={label}
        aria-describedby={id}
        aria-expanded={open}
        onClick={() => {
          setOpen((o) => !o);
          setDismissed(false);
        }}
        onBlur={() => {
          setOpen(false);
          setDismissed(false);
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            setOpen(false);
            setDismissed(true);
          }
        }}
        className="peer inline-flex h-6 w-6 items-center justify-center rounded-full border border-slate-400 bg-white text-xs font-bold text-slate-800 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-indigo-700 print:hidden"
      >
        ?
      </button>
      <span
        role="tooltip"
        id={id}
        className={`absolute top-full left-1/2 z-20 mt-1 w-64 max-w-[80vw] -translate-x-1/2 rounded-md border border-slate-300 bg-white p-2 text-left text-xs font-normal text-slate-900 shadow-lg ${
          open ? "block" : dismissed ? "hidden" : "hidden peer-hover:block peer-focus-visible:block"
        }`}
      >
        {children}
      </span>
    </span>
  );
}
