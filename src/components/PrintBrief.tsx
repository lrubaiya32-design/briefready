import { TO_BE_CONFIRMED } from "@/lib/pipeline";
import type { PrintModel } from "@/lib/printModel";

/**
 * The clean, printable brief: used by "Download PDF" (print CSS on the main
 * page) and by the print view at /print. Plain black on white, no buttons.
 */
export function PrintBrief({ model, className = "" }: { model: PrintModel; className?: string }) {
  return (
    <article className={`mx-auto max-w-3xl bg-white p-6 text-slate-950 print:p-0 ${className}`} data-testid="print-brief">
      <header className="border-b-2 border-slate-900 pb-3">
        <p className="text-xs font-semibold tracking-wide text-slate-700 uppercase">Project brief · BriefReady</p>
        <h1 className="mt-1 text-2xl font-bold break-words" lang={model.requestLang}>
          {model.title}
        </h1>
        <p className="mt-1 text-sm text-slate-800">
          {model.date} · {model.typeLabel} · <strong>{model.readiness}</strong> ({model.readinessDetail})
        </p>
        {model.sample ? <p className="mt-1 text-sm italic">Sample result, not a real client request.</p> : null}
      </header>

      <PrintSection title="Brief">
        <dl className="grid gap-x-4 gap-y-1 sm:grid-cols-[minmax(8rem,auto)_1fr]">
          {model.brief.map((f, i) => (
            <div key={`${f.label}-${i}`} className="contents">
              <dt className="font-semibold">{f.label}</dt>
              <dd className={f.confirmed ? "" : "italic"} lang={f.value === TO_BE_CONFIRMED ? "en" : model.requestLang}>
                {f.value}
              </dd>
            </div>
          ))}
        </dl>
      </PrintSection>

      <PrintSection title={`Confirmed (${model.confirmed.length})`}>
        {model.confirmed.length ? (
          <ul className="list-disc space-y-1 pl-5">
            {model.confirmed.map((c, i) => (
              <li key={i}>
                {c.text}
                {c.quote ? (
                  <>
                    {" "}
                    — client wrote: <q lang={model.requestLang}>{c.quote}</q>
                  </>
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <p>Nothing is confirmed yet.</p>
        )}
      </PrintSection>

      <PrintSection title={`To be confirmed (${model.toBeConfirmed.length})`}>
        {model.toBeConfirmed.length ? (
          <ul className="list-disc space-y-1 pl-5">
            {model.toBeConfirmed.map((t, i) => (
              <li key={i}>
                <strong lang={model.requestLang}>{t.label}</strong> — {t.reason}
              </li>
            ))}
          </ul>
        ) : (
          <p>Nothing is open: every key decision is confirmed.</p>
        )}
      </PrintSection>

      <PrintSection title={`Open questions for the client (${model.questions.length})`}>
        {model.questions.length ? (
          <ol className="list-decimal space-y-1 pl-5" lang={model.questionLang}>
            {model.questions.map((q, i) => (
              <li key={i}>{q}</li>
            ))}
          </ol>
        ) : (
          <p>No open questions.</p>
        )}
      </PrintSection>

      <PrintSection title="Checklist">
        <ul className="space-y-1">
          {model.checklist.map((c, i) => (
            <li key={i} className="flex gap-2">
              <span aria-hidden="true" className="font-mono">
                {c.done ? "☑" : "☐"}
              </span>
              <span>
                <span className="sr-only">{c.done ? "Done: " : "Not done: "}</span>
                {c.text}
              </span>
            </li>
          ))}
        </ul>
      </PrintSection>

      <footer className="mt-6 border-t border-slate-400 pt-2 text-xs text-slate-700">
        Made with BriefReady. Confirmed items quote the client&apos;s own words; anything not stated reads “To be
        confirmed”.
      </footer>
    </article>
  );
}

function PrintSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-5 break-inside-avoid-page text-sm">
      <h2 className="mb-2 border-b border-slate-300 pb-1 text-base font-bold">{title}</h2>
      {children}
    </section>
  );
}
