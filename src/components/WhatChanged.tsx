import { isNoChange } from "@/lib/diff";
import type { Changes } from "@/lib/workspace";
import { btn, StatusBadge } from "./ui";

const FROM_TEXT: Record<Changes["nowConfirmed"][number]["from"], string> = {
  missing: "was Missing",
  unclear: "was Unclear",
  new: "new",
};

/** After the client's answers: what moved to Confirmed, new questions, and readiness before → after. */
export function WhatChanged({ changes, onClose }: { changes: Changes; onClose: () => void }) {
  const c = changes;
  const better = c.after.covered > c.before.covered || c.after.unclear < c.before.unclear;
  return (
    <section
      aria-labelledby="what-changed-h"
      className="flex flex-col gap-3 rounded-xl border-2 border-emerald-300 bg-white p-4 shadow-sm print:hidden"
      data-testid="what-changed"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h3 id="what-changed-h" className="text-lg font-semibold text-slate-900">
          What changed {c.source === "answers" ? "after the client's answers" : "after the client's reply"}
        </h3>
        <button type="button" className={btn.secondary} onClick={onClose}>
          Hide
        </button>
      </div>

      <p className="text-sm text-slate-900" data-testid="readiness-change">
        <strong>Readiness:</strong> {c.before.label} → <strong>{c.after.label}</strong> ({c.before.covered} →{" "}
        {c.after.covered} of {c.after.total} key decisions confirmed · unclear {c.before.unclear} → {c.after.unclear})
        {better ? <span className="sr-only"> (better)</span> : null}
      </p>

      {isNoChange(c) ? (
        <p className="text-sm text-slate-800">Nothing new could be confirmed from these answers.</p>
      ) : null}

      {c.nowConfirmed.length > 0 ? (
        <div>
          <h4 className="text-sm font-semibold text-slate-900">Now confirmed ({c.nowConfirmed.length})</h4>
          <ul className="mt-1 flex flex-col gap-1">
            {c.nowConfirmed.map((n, i) => (
              <li key={i} className="flex flex-wrap items-center gap-2 text-sm text-slate-900">
                <StatusBadge status="confirmed" />
                <span className="break-words">
                  {n.text}
                  {n.quote && !n.text.includes(n.quote) ? (
                    <span className="text-slate-700">
                      {" "}
                      (client wrote: <q>{n.quote}</q>)
                    </span>
                  ) : null}
                </span>
                <span className="rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-800">{FROM_TEXT[n.from]}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {c.answeredQuestions > 0 ? (
        <p className="text-sm text-slate-800">
          {c.answeredQuestions === 1 ? "1 question is" : `${c.answeredQuestions} questions are`} no longer needed.
        </p>
      ) : null}

      {c.newQuestions.length > 0 ? (
        <div>
          <h4 className="text-sm font-semibold text-slate-900">New or reworded questions ({c.newQuestions.length})</h4>
          <ul className="mt-1 list-disc pl-5 text-sm text-slate-900">
            {c.newQuestions.map((q, i) => (
              <li key={i}>{q}</li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
