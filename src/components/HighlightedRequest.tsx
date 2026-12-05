import type { ReactNode } from "react";
import { computeMarks } from "@/lib/highlight";
import type { ReviewItem } from "@/lib/schemas";
import { CheckIcon, QuestionIcon } from "./ui";

export function HighlightedRequest({ request, items }: { request: string; items: ReviewItem[] }) {
  const marks = computeMarks(request, items);
  const parts: ReactNode[] = [];
  let pos = 0;
  marks.forEach((m, i) => {
    if (m.start > pos) parts.push(request.slice(pos, m.start));
    const confirmed = m.status === "confirmed";
    parts.push(
      <mark
        key={i}
        data-status={m.status}
        className={
          confirmed
            ? "rounded-sm bg-emerald-100 px-0.5 text-emerald-950 underline decoration-emerald-700 decoration-2 underline-offset-2"
            : "rounded-sm bg-amber-100 px-0.5 text-amber-950 underline decoration-amber-700 decoration-dashed decoration-2 underline-offset-2"
        }
      >
        {confirmed ? <CheckIcon className="mr-0.5 inline h-3 w-3 align-baseline" /> : <QuestionIcon className="mr-0.5 inline h-3 w-3 align-baseline" />}
        <span className="sr-only">{confirmed ? "Confirmed: " : "Unclear: "}</span>
        {request.slice(m.start, m.end)}
      </mark>,
    );
    pos = m.end;
  });
  if (pos < request.length) parts.push(request.slice(pos));

  return (
    <div>
      <p className="mb-2 flex flex-wrap gap-3 text-xs text-slate-700" aria-hidden="true">
        <span className="inline-flex items-center gap-1">
          <span className="inline-flex items-center rounded-sm bg-emerald-100 px-1 text-emerald-950 underline decoration-emerald-700 decoration-2">
            <CheckIcon className="h-3 w-3" /> solid
          </span>
          = Confirmed quote
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="inline-flex items-center rounded-sm bg-amber-100 px-1 text-amber-950 underline decoration-amber-700 decoration-dashed decoration-2">
            <QuestionIcon className="h-3 w-3" /> dashed
          </span>
          = Unclear phrase
        </span>
      </p>
      <blockquote
        data-testid="original-request"
        className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm leading-7 break-words whitespace-pre-wrap text-slate-900"
      >
        {parts}
      </blockquote>
    </div>
  );
}
