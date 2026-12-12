"use client";

import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { ANSWER_PAGE_TEXT } from "@/lib/answerPageText";
import {
  answersAsText,
  answersLink,
  decodeQuestions,
  encodeAnswers,
  fragmentParam,
  LINK_ERROR_MESSAGES,
  linkSize,
  MAX_ANSWER_CHARS,
  type DecodeResult,
  type QuestionsPayload,
} from "@/lib/clientLink";
import { loadJson, saveJson } from "@/lib/storage";
import { btn, CopyButton, WarningIcon } from "./ui";

interface Draft {
  text: string;
  dontKnow: boolean;
}
type Drafts = Record<string, Draft>;

const draftKey = (id: string) => `briefready:v1:answers:${id}`;

function parseDrafts(v: unknown): Drafts | null {
  if (!v || typeof v !== "object") return null;
  const out: Drafts = {};
  for (const [k, d] of Object.entries(v as Record<string, unknown>)) {
    if (d && typeof d === "object" && typeof (d as Draft).text === "string") {
      out[k] = { text: (d as Draft).text.slice(0, MAX_ANSWER_CHARS), dontKnow: !!(d as Draft).dontKnow };
    }
  }
  return out;
}

function readLink(): DecodeResult<QuestionsPayload> | null {
  const q = fragmentParam(window.location.hash, "q");
  return q === null ? null : decodeQuestions(q);
}

const noopSubscribe = () => () => {};

export default function AnswerPage() {
  const hydrated = useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );
  // Server render: an empty shell. In the browser: read the link from the URL fragment.
  return hydrated ? <AnswerForm /> : <p className="px-4 py-8 text-slate-700">…</p>;
}

function AnswerForm() {
  const [link, setLink] = useState(() => readLink());
  useEffect(() => {
    const onHash = () => setLink(readLink());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  if (!link || !link.ok) {
    const t = ANSWER_PAGE_TEXT.en;
    return (
      <div className="mx-auto flex max-w-2xl flex-col gap-3 px-4 py-8">
        <h1 className="text-2xl font-bold text-slate-900">{t.brokenHeading}</h1>
        <p role="alert" className="flex items-start gap-2 rounded-md border border-rose-300 bg-rose-50 px-3 py-2 text-rose-900">
          <WarningIcon className="mt-1 h-4 w-4 shrink-0" />
          <span>{link ? LINK_ERROR_MESSAGES[link.error] : t.noLink}</span>
        </p>
      </div>
    );
  }
  return <Form key={link.data.id} payload={link.data} />;
}

function Form({ payload }: { payload: QuestionsPayload }) {
  const t = ANSWER_PAGE_TEXT[payload.lang];
  const [drafts, setDrafts] = useState<Drafts>(() => loadJson(draftKey(payload.id), parseDrafts) ?? {});
  const [result, setResult] = useState<{ link: string; text: string } | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const resultRef = useRef<HTMLHeadingElement>(null);
  const baseId = useId();

  useEffect(() => {
    saveJson(draftKey(payload.id), drafts);
  }, [drafts, payload.id]);

  const get = (id: string): Draft => drafts[id] ?? { text: "", dontKnow: false };
  const set = (id: string, d: Partial<Draft>) => {
    setResult(null);
    setProblem(null);
    setDrafts((all) => ({ ...all, [id]: { ...get(id), ...all[id], ...d } }));
  };
  const done = payload.questions.filter((q) => get(q.id).dontKnow || get(q.id).text.trim()).length;

  function finish() {
    if (done === 0) {
      setProblem(t.noneAnswered);
      return;
    }
    const answers = {
      id: payload.id,
      answeredAt: new Date().toISOString(),
      title: payload.title,
      lang: payload.lang,
      answers: payload.questions.map((q) => {
        const d = get(q.id);
        return { id: q.id, topic: q.topic, question: q.text, answer: d.dontKnow ? null : d.text };
      }),
    };
    setResult({
      link: answersLink(window.location.origin, encodeAnswers(answers)),
      text: answersAsText({ title: payload.title, answers: answers.answers.map((a) => ({ ...a, answer: a.answer?.trim() || null })) }),
    });
    requestAnimationFrame(() => resultRef.current?.focus());
  }

  const size = result ? linkSize(result.link) : "ok";

  return (
    <div lang={payload.lang} className="mx-auto flex w-full max-w-2xl flex-col gap-4 px-4 py-6 sm:py-10">
      <header className="flex flex-col gap-2">
        <h1 className="text-2xl font-bold text-slate-900 sm:text-3xl">{t.heading}</h1>
        {payload.title ? (
          <p className="text-base text-slate-800">
            <span className="font-semibold">{t.projectLabel}:</span> {payload.title}
          </p>
        ) : null}
        <p className="text-base text-slate-700">{t.intro}</p>
      </header>

      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          finish();
        }}
      >
        <ol className="flex flex-col gap-4">
          {payload.questions.map((q, i) => {
            const d = get(q.id);
            const fieldId = `${baseId}-${i}`;
            return (
              <li key={q.id} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                <p id={`${fieldId}-q`} className="text-base font-semibold text-slate-900">
                  {i + 1}. {q.text}
                </p>
                <label htmlFor={fieldId} className="sr-only">
                  {t.answerLabel(i + 1)}
                </label>
                <textarea
                  id={fieldId}
                  aria-describedby={`${fieldId}-q`}
                  value={d.text}
                  disabled={d.dontKnow}
                  maxLength={MAX_ANSWER_CHARS}
                  placeholder={t.placeholder}
                  rows={3}
                  onChange={(e) => set(q.id, { text: e.target.value })}
                  className="mt-2 w-full rounded-lg border border-slate-400 bg-white p-3 text-base text-slate-900 placeholder:text-slate-500 focus-visible:outline-2 focus-visible:outline-indigo-700 disabled:bg-slate-100 disabled:text-slate-500"
                />
                <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
                  <label className="inline-flex min-h-11 items-center gap-2 text-base text-slate-800">
                    <input
                      type="checkbox"
                      checked={d.dontKnow}
                      onChange={(e) => set(q.id, { dontKnow: e.target.checked })}
                      className="h-5 w-5 accent-indigo-700"
                    />
                    {t.dontKnow}
                  </label>
                  {d.text.length > MAX_ANSWER_CHARS * 0.8 ? (
                    <span className="text-xs text-slate-700">
                      {d.text.length} / {MAX_ANSWER_CHARS}
                    </span>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ol>

        <p className="text-sm text-slate-700" aria-live="polite">
          {t.answeredCount(done, payload.questions.length)} · {t.saved}
        </p>
        {problem ? (
          <p role="alert" className="rounded-md border border-rose-300 bg-rose-50 px-3 py-2 text-rose-900">
            {problem}
          </p>
        ) : null}
        <div>
          <button type="submit" className={`${btn.primary} min-h-11 w-full sm:w-auto`}>
            {t.create}
          </button>
        </div>
      </form>

      {result ? (
        <section
          aria-labelledby={`${baseId}-ready`}
          className="flex flex-col gap-3 rounded-xl border border-emerald-300 bg-emerald-50 p-4"
          data-testid="send-back"
        >
          <h2 id={`${baseId}-ready`} ref={resultRef} tabIndex={-1} className="text-xl font-bold text-slate-900 focus:outline-none">
            {t.ready}
          </h2>
          {size === "too_long" ? (
            <p role="alert" className="text-base text-rose-900">{t.tooLong}</p>
          ) : (
            <>
              <p className="text-base text-slate-800">{t.readyHint}</p>
              <label htmlFor={`${baseId}-link`} className="sr-only">
                {t.ready}
              </label>
              <input
                id={`${baseId}-link`}
                readOnly
                value={result.link}
                onFocus={(e) => e.currentTarget.select()}
                className="w-full rounded-lg border border-slate-400 bg-white p-2 text-sm text-slate-900"
                data-testid="send-back-link"
              />
              {size === "long" ? <p className="text-sm text-amber-950">{t.longWarning}</p> : null}
            </>
          )}
          <div className="flex flex-wrap gap-2">
            {size !== "too_long" ? (
              <CopyButton
                label={t.copyLink}
                what=""
                className={`${btn.primary} min-h-11`}
                getText={() => result.link}
                copiedText="✓"
              />
            ) : null}
            <CopyButton label={t.copyText} what="" className={`${btn.secondary} min-h-11`} getText={() => result.text} copiedText="✓" />
          </div>
        </section>
      ) : null}

      <footer className="border-t border-slate-200 pt-3 text-sm text-slate-700">{t.privacy}</footer>
    </div>
  );
}
