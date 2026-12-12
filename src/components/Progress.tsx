"use client";

import { useEffect, useState } from "react";
import { PIPELINE_STEPS, type PipelineStep } from "@/lib/pipeline";
import { btn, CheckIcon } from "./ui";

export const STEP_LABELS: Record<PipelineStep, string> = {
  reading: "Reading the request",
  quotes: "Checking every quote",
  gaps: "Finding gaps",
  questions: "Writing questions",
};

/** After this long, say that the AI is slow and that cancelling is fine. */
const SLOW_AFTER_SEC = 60;

/**
 * What is happening while the analysis runs: the real steps reported by the
 * server, the time so far, and a Cancel button.
 */
export function Progress({
  what,
  startedAt,
  step,
  onCancel,
}: {
  what: "analyse" | "reply";
  startedAt: number;
  /** The step the server is on; null until the first one is reported. */
  step: PipelineStep | null;
  onCancel: () => void;
}) {
  const [now, setNow] = useState(startedAt);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const secs = Math.max(0, Math.floor((now - startedAt) / 1000));
  const current = PIPELINE_STEPS.indexOf(step ?? "reading");

  return (
    <div
      className="flex flex-col gap-3 rounded-xl border border-indigo-200 bg-white p-4 shadow-sm"
      data-testid="progress"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-2 font-semibold text-slate-900" role="status">
          <span
            aria-hidden="true"
            className="h-4 w-4 animate-spin rounded-full border-2 border-indigo-700 border-t-transparent"
          />
          {what === "reply" ? "Updating the brief" : "Analysing"}: {STEP_LABELS[PIPELINE_STEPS[current]]}…
        </p>
        <button type="button" className={btn.secondary} onClick={onCancel}>
          Cancel
        </button>
      </div>
      <ol className="grid gap-2 sm:grid-cols-4" aria-label="Progress">
        {PIPELINE_STEPS.map((s, i) => {
          const state = i < current ? "done" : i === current ? "now" : "todo";
          return (
            <li
              key={s}
              className={`flex items-center gap-2 rounded-md border px-2 py-1.5 text-sm ${
                state === "done"
                  ? "border-emerald-300 bg-emerald-50 text-emerald-950"
                  : state === "now"
                    ? "border-indigo-400 bg-indigo-50 font-semibold text-indigo-950"
                    : "border-slate-200 text-slate-700"
              }`}
              aria-current={state === "now" ? "step" : undefined}
            >
              {state === "done" ? (
                <CheckIcon className="h-4 w-4 shrink-0" />
              ) : (
                <span aria-hidden="true" className="w-4 shrink-0 text-center text-xs font-bold">
                  {i + 1}
                </span>
              )}
              <span>
                {STEP_LABELS[s]}
                <span className="sr-only">
                  {state === "done" ? " (done)" : state === "now" ? " (in progress)" : " (waiting)"}
                </span>
              </span>
            </li>
          );
        })}
      </ol>
      <p className="text-sm text-slate-700">
        This can take up to a minute. <span aria-hidden="true">({secs}s)</span>
        {secs >= SLOW_AFTER_SEC ? (
          <strong className="block text-amber-950">
            Still working: the AI is busy right now. You can keep waiting, or cancel and try again later.
          </strong>
        ) : null}
      </p>
    </div>
  );
}
