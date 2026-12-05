"use client";

import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { formatBrief, formatChecklist, formatItems, formatQuestions, toMarkdown } from "@/lib/format";
import { computeReadiness } from "@/lib/readiness";
import { SAMPLES } from "@/lib/samples";
import { AnalysisSchema, MAX_INPUT_CHARS, type Analysis, type ReviewItem } from "@/lib/schemas";
import { loadJson, saveJson } from "@/lib/storage";
import {
  combineReply,
  MAX_VERSIONS,
  parseSaved,
  parseVersions,
  STORAGE_KEYS,
  workspaceFrom,
  type Version,
  type Workspace,
} from "@/lib/workspace";
import { HighlightedRequest } from "./HighlightedRequest";
import {
  btn,
  Card,
  CopyButton,
  EditableRow,
  StatusBadge,
  WarningIcon,
  type Status,
} from "./ui";

type Phase = { kind: "idle" } | { kind: "loading"; what: "analyse" | "reply" } | { kind: "error"; message: string };

async function requestAnalysis(text: string): Promise<Analysis> {
  let res: Response;
  try {
    res = await fetch("/api/analyse", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text }),
    });
  } catch {
    throw new Error("Could not reach the server. Check your connection and try again.");
  }
  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    /* handled below */
  }
  if (!res.ok) {
    const err =
      data && typeof data === "object" && "error" in data
        ? (data as { error?: { message?: string; detail?: string } }).error
        : undefined;
    const msg = err?.message || "Something went wrong. Please try again.";
    throw new Error(err?.detail ? `${msg} (Details: ${err.detail})` : msg);
  }
  const parsed = AnalysisSchema.safeParse(data);
  if (!parsed.success) throw new Error("The server sent an answer we could not read. Please try again.");
  return parsed.data;
}

function newId(prefix: string) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

const noopSubscribe = () => () => {};

/**
 * Server render and hydration use an empty app (restore=false). Once hydrated
 * on the client, the app is remounted with restore=true so its state is read
 * from localStorage in lazy initialisers: no hydration mismatch, and no
 * setState inside an effect.
 */
export default function BriefReadyApp({ demoMode }: { demoMode: boolean }) {
  const hydrated = useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );
  return <App key={hydrated ? "client" : "server"} demoMode={demoMode} restore={hydrated} />;
}

function App({ demoMode, restore }: { demoMode: boolean; restore: boolean }) {
  const [saved] = useState(() => (restore ? loadJson(STORAGE_KEYS.current, parseSaved) : null));
  const [input, setInput] = useState(() => saved?.input ?? "");
  const [ws, setWs] = useState<Workspace | null>(() => saved?.workspace ?? null);
  const [versions, setVersions] = useState<Version[]>(() =>
    restore ? (loadJson(STORAGE_KEYS.versions, parseVersions) ?? []) : [],
  );
  const [phase, setPhase] = useState<Phase>({ kind: "idle" });
  const [reply, setReply] = useState("");
  const resultsHeading = useRef<HTMLHeadingElement>(null);
  const inputId = useId();
  const counterId = useId();
  const privacyId = useId();
  const replyId = useId();

  /* ---- persist (only the restored, client-side instance writes) ---- */
  useEffect(() => {
    if (!restore) return;
    saveJson(STORAGE_KEYS.current, { input, workspace: ws });
  }, [input, ws, restore]);
  useEffect(() => {
    if (!restore) return;
    saveJson(STORAGE_KEYS.versions, versions);
  }, [versions, restore]);

  const tooLong = input.length > MAX_INPUT_CHARS;
  const loading = phase.kind === "loading";

  function archiveCurrent() {
    if (!ws) return;
    const snapshot = ws;
    setVersions((v) =>
      [{ id: newId("v"), createdAt: new Date().toISOString(), workspace: snapshot }, ...v].slice(0, MAX_VERSIONS),
    );
  }

  async function analyse(text: string, what: "analyse" | "reply") {
    if (!text.trim()) {
      setPhase({ kind: "error", message: "Please paste a project request first." });
      return;
    }
    if (text.length > MAX_INPUT_CHARS) {
      setPhase({
        kind: "error",
        message: `The text is too long (${text.length} of ${MAX_INPUT_CHARS} characters). Please shorten it.`,
      });
      return;
    }
    setPhase({ kind: "loading", what });
    try {
      const analysis = await requestAnalysis(text);
      archiveCurrent();
      setWs(workspaceFrom(analysis));
      setPhase({ kind: "idle" });
      if (what === "reply") setReply("");
      requestAnimationFrame(() => resultsHeading.current?.focus());
    } catch (err) {
      setPhase({ kind: "error", message: err instanceof Error ? err.message : "Something went wrong." });
    }
  }

  /* ---- edit helpers ---- */
  function updateItems(key: "confirmed" | "unclear" | "missing", fn: (list: ReviewItem[]) => ReviewItem[]) {
    setWs((w) => (w ? { ...w, [key]: fn(w[key]) } : w));
  }

  const replyCombined = ws ? combineReply(ws.analysis.request, reply) : "";
  const replyTooLong = replyCombined.length > MAX_INPUT_CHARS;
  const readiness = ws ? computeReadiness(ws.missing.length, ws.unclear.length) : null;

  function exportMarkdown() {
    if (!ws) return;
    const md = toMarkdown({
      request: ws.analysis.request,
      brief: ws.brief,
      checklist: ws.checklist,
      questions: ws.questions,
      confirmed: ws.confirmed,
      unclear: ws.unclear,
      missing: ws.missing,
      readinessLabel: readiness?.label,
    });
    try {
      const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `brief-${new Date().toISOString().slice(0, 10)}.md`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      setPhase({ kind: "error", message: "Could not create the download. Use the Copy buttons instead." });
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-5 px-4 py-6 sm:px-6 sm:py-8">
      <header className="flex flex-col gap-1 print:hidden">
        <h1 className="text-3xl font-bold tracking-tight text-slate-900">BriefReady</h1>
        <p className="text-base text-slate-700">
          Paste a vague project request. Get a clear brief: what is confirmed, what is unclear, what is
          missing, and the questions to ask your client.
        </p>
      </header>

      {demoMode ? (
        <div
          role="status"
          className="flex items-center gap-2 rounded-md border border-sky-300 bg-sky-50 px-3 py-2 text-sm text-sky-950 print:hidden"
        >
          <span aria-hidden="true">ℹ</span>
          <span>
            <strong>Demo mode: no AI key set.</strong> Requests are read by built-in rules instead of Gemini.
          </span>
        </div>
      ) : null}

      {/* ---------------- Input ---------------- */}
      <section aria-labelledby={`${inputId}-h`} className="flex flex-col gap-3 print:hidden">
        <h2 id={`${inputId}-h`} className="sr-only">
          Paste a request
        </h2>
        <p
          id={privacyId}
          className="rounded-md border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-800"
        >
          <strong>Privacy:</strong> Your text is sent to the Google Gemini API to be read. Nothing is stored on our
          servers.
        </p>

        <div className="flex flex-col gap-1">
          <label htmlFor={inputId} className="text-sm font-semibold text-slate-900">
            Client request
          </label>
          <textarea
            id={inputId}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            rows={7}
            placeholder='e.g. "Build a modern website quickly"'
            aria-describedby={`${privacyId} ${counterId}`}
            aria-invalid={tooLong}
            className="w-full rounded-lg border border-slate-400 bg-white p-3 text-base text-slate-900 placeholder:text-slate-500 focus-visible:outline-2 focus-visible:outline-indigo-700"
          />
          <p
            id={counterId}
            className={`text-right text-xs ${tooLong ? "font-semibold text-rose-800" : "text-slate-700"}`}
          >
            {input.length} / {MAX_INPUT_CHARS} characters{tooLong ? " (too long)" : ""}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            className={btn.primary}
            onClick={() => analyse(input, "analyse")}
            disabled={loading || tooLong || !input.trim()}
          >
            {phase.kind === "loading" && phase.what === "analyse" ? "Analysing…" : "Analyse"}
          </button>
          <span className="text-sm text-slate-700">or try a sample:</span>
          {SAMPLES.map((s) => (
            <button
              key={s.label}
              type="button"
              className={btn.secondary}
              onClick={() => setInput(s.text)}
              disabled={loading}
            >
              {s.label}
            </button>
          ))}
        </div>
      </section>

      <div aria-live="polite" className="print:hidden">
        {phase.kind === "loading" ? (
          <p className="flex items-center gap-2 text-sm text-slate-800" role="status">
            <span
              aria-hidden="true"
              className="h-4 w-4 animate-spin rounded-full border-2 border-indigo-700 border-t-transparent"
            />
            Reading the request… this usually takes 10–30 seconds, sometimes up to a minute.
          </p>
        ) : null}
      </div>
      {phase.kind === "error" ? (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-md border border-rose-300 bg-rose-50 px-3 py-2 text-sm text-rose-900"
        >
          <WarningIcon className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            <strong>Error:</strong> {phase.message}
          </span>
        </div>
      ) : null}

      {/* ---------------- Results ---------------- */}
      {ws ? (
        <div className="flex flex-col gap-5" data-testid="results">
          <div className="flex flex-col gap-3">
            <h2
              ref={resultsHeading}
              tabIndex={-1}
              className="text-2xl font-bold text-slate-900 focus:outline-none"
            >
              Review
            </h2>
            <p
              role="note"
              className="flex items-start gap-2 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-950"
            >
              <WarningIcon className="mt-0.5 h-4 w-4 shrink-0" />
              <span>AI can misread a request. Check the quotes before using this brief.</span>
            </p>
            {ws.analysis.rejectedCount > 0 ? (
              <p className="text-sm text-slate-700">
                {ws.analysis.rejectedCount} item{ws.analysis.rejectedCount === 1 ? " was" : "s were"} left out
                because the quote could not be found in the request (or said nothing concrete).
              </p>
            ) : null}
            {readiness ? (
              <div className="rounded-md border border-slate-200 bg-white p-3" data-testid="readiness">
                <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                  <span className="font-semibold text-slate-900">Readiness: {readiness.label}</span>
                  <span className="text-slate-700">
                    {readiness.covered} of {readiness.total} key decisions confirmed · {ws.unclear.length} unclear
                  </span>
                </div>
                <div
                  role="meter"
                  aria-label="Key decisions confirmed"
                  aria-valuemin={0}
                  aria-valuemax={readiness.total}
                  aria-valuenow={readiness.covered}
                  aria-valuetext={`${readiness.covered} of ${readiness.total} key decisions confirmed`}
                  className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-200"
                >
                  <div className="h-full bg-indigo-700" style={{ width: `${readiness.percent}%` }} />
                </div>
              </div>
            ) : null}
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
            <Card title="Original request" headingLevel={3} description="Quoted phrases are highlighted.">
              <HighlightedRequest
                request={ws.analysis.request}
                items={[...ws.analysis.confirmed, ...ws.analysis.unclear]}
              />
            </Card>

            <div className="flex flex-col gap-4">
              <ItemGroup
                status="confirmed"
                title="Confirmed"
                description="Stated in the request. Each one shows the exact quote."
                empty="Nothing could be confirmed from the request."
                items={ws.confirmed}
                onChange={(fn) => updateItems("confirmed", fn)}
              />
              <ItemGroup
                status="unclear"
                title="Unclear"
                description="Mentioned, but too vague to build from."
                empty="No vague words found."
                items={ws.unclear}
                onChange={(fn) => updateItems("unclear", fn)}
              />
              <ItemGroup
                status="missing"
                title="Missing"
                description="Key decisions the request never mentions."
                empty="Every key decision is covered."
                items={ws.missing}
                onChange={(fn) => updateItems("missing", fn)}
              />
            </div>
          </div>

          {/* Questions */}
          <Card
            id="questions"
            title="Questions for the client"
            description="Most important first. Edit them before sending."
            actions={
              <CopyButton
                label="Copy questions"
                what=""
                className={btn.primary}
                getText={() => formatQuestions(ws.questions)}
              />
            }
          >
            {ws.questions.length === 0 ? (
              <p className="text-sm text-slate-700">No questions: nothing is unclear or missing.</p>
            ) : (
              <ol className="flex flex-col gap-2" data-testid="questions">
                {ws.questions.map((q, i) => (
                  <li key={q.id} className="flex gap-2 rounded-md border border-slate-200 p-2">
                    <span className="w-6 shrink-0 text-sm font-semibold text-slate-700" aria-hidden="true">
                      {i + 1}.
                    </span>
                    <div className="min-w-0 flex-1">
                      <EditableRow
                        text={q.text}
                        itemLabel={`question ${i + 1}`}
                        onSave={(t) =>
                          setWs((w) =>
                            w ? { ...w, questions: w.questions.map((x) => (x.id === q.id ? { ...x, text: t } : x)) } : w,
                          )
                        }
                        onRemove={() =>
                          setWs((w) => (w ? { ...w, questions: w.questions.filter((x) => x.id !== q.id) } : w))
                        }
                      />
                    </div>
                  </li>
                ))}
              </ol>
            )}
            <button
              type="button"
              className={`${btn.small} mt-2 print:hidden`}
              onClick={() =>
                setWs((w) =>
                  w
                    ? {
                        ...w,
                        questions: [
                          ...w.questions,
                          { id: newId("q"), topic: "other", itemIds: [], text: "New question (click Edit)" },
                        ],
                      }
                    : w,
                )
              }
            >
              + Add question
            </button>
          </Card>

          <div className="grid gap-5 lg:grid-cols-2">
            {/* Brief */}
            <Card
              id="brief"
              title="Brief"
              description="Built only from confirmed items. Everything else reads “To be confirmed”."
              actions={<CopyButton what="brief" getText={() => formatBrief(ws.brief)} />}
            >
              <dl className="flex flex-col gap-2" data-testid="brief">
                {ws.brief.map((f, i) => (
                  <div key={`${f.topic}-${i}`} className="rounded-md border border-slate-200 p-2">
                    <dt className="flex items-center gap-2 text-xs font-semibold tracking-wide text-slate-700 uppercase">
                      {f.label}
                      {f.confirmed ? <StatusBadge status="confirmed" /> : null}
                    </dt>
                    <dd className="mt-1">
                      <EditableRow
                        text={f.value}
                        itemLabel={`brief field ${f.label}`}
                        onSave={(t) =>
                          setWs((w) =>
                            w ? { ...w, brief: w.brief.map((x, j) => (j === i ? { ...x, value: t } : x)) } : w,
                          )
                        }
                        onRemove={() => setWs((w) => (w ? { ...w, brief: w.brief.filter((_, j) => j !== i) } : w))}
                      />
                    </dd>
                  </div>
                ))}
              </dl>
            </Card>

            {/* Checklist */}
            <Card
              id="checklist"
              title="Checklist"
              description="Ticked = confirmed in the request. Tick others off as the client answers."
              actions={<CopyButton what="checklist" getText={() => formatChecklist(ws.checklist)} />}
            >
              <ul className="flex flex-col gap-2" data-testid="checklist">
                {ws.checklist.map((c, i) => (
                  <li key={c.id} className="rounded-md border border-slate-200 p-2">
                    <EditableRow
                      text={c.text}
                      multiline={false}
                      itemLabel={`checklist item ${i + 1}`}
                      before={
                        <input
                          type="checkbox"
                          checked={c.done}
                          aria-label={`Done: ${c.text}`}
                          onChange={(e) =>
                            setWs((w) =>
                              w
                                ? {
                                    ...w,
                                    checklist: w.checklist.map((x) =>
                                      x.id === c.id ? { ...x, done: e.target.checked } : x,
                                    ),
                                  }
                                : w,
                            )
                          }
                          className="mt-0.5 h-4 w-4 shrink-0 accent-indigo-700"
                        />
                      }
                      onSave={(t) =>
                        setWs((w) =>
                          w ? { ...w, checklist: w.checklist.map((x) => (x.id === c.id ? { ...x, text: t } : x)) } : w,
                        )
                      }
                      onRemove={() =>
                        setWs((w) => (w ? { ...w, checklist: w.checklist.filter((x) => x.id !== c.id) } : w))
                      }
                    />
                  </li>
                ))}
              </ul>
              <button
                type="button"
                className={`${btn.small} mt-2 print:hidden`}
                onClick={() =>
                  setWs((w) =>
                    w
                      ? {
                          ...w,
                          checklist: [...w.checklist, { id: newId("k"), text: "New checklist item", done: false }],
                        }
                      : w,
                  )
                }
              >
                + Add checklist item
              </button>
            </Card>
          </div>

          {/* Export */}
          <Card title="Export" description="Download the brief, checklist and questions." >
            <div className="flex flex-wrap gap-2">
              <button type="button" className={btn.secondary} onClick={exportMarkdown}>
                Download Markdown
              </button>
              <button type="button" className={btn.secondary} onClick={() => window.print()}>
                Print / save as PDF
              </button>
            </div>
          </Card>

          {/* Reply loop */}
          <div className="print:hidden">
            <Card
              title="Client replied?"
              description="Paste their answers. The brief is rebuilt from the original request plus the reply. The previous version is kept below."
            >
              <div className="flex flex-col gap-2">
                <label htmlFor={replyId} className="text-sm font-semibold text-slate-900">
                  Client&apos;s reply
                </label>
                <textarea
                  id={replyId}
                  value={reply}
                  onChange={(e) => setReply(e.target.value)}
                  rows={4}
                  aria-invalid={replyTooLong}
                  aria-describedby={`${replyId}-count`}
                  className="w-full rounded-lg border border-slate-400 bg-white p-3 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-indigo-700"
                />
                <p
                  id={`${replyId}-count`}
                  className={`text-xs ${replyTooLong ? "font-semibold text-rose-800" : "text-slate-700"}`}
                >
                  Request + reply: {replyCombined.length} / {MAX_INPUT_CHARS} characters
                  {replyTooLong ? " (too long)" : ""}
                </p>
                <div>
                  <button
                    type="button"
                    className={btn.primary}
                    disabled={loading || !reply.trim() || replyTooLong}
                    onClick={() => analyse(replyCombined, "reply")}
                  >
                    {phase.kind === "loading" && phase.what === "reply" ? "Updating…" : "Update brief"}
                  </button>
                </div>
              </div>
            </Card>
          </div>
        </div>
      ) : null}

      {versions.length > 0 ? (
        <div className="print:hidden">
          <Card title="Previous versions" description="Saved in this browser only.">
            <ul className="flex flex-col gap-2">
              {versions.map((v) => {
                const r = computeReadiness(v.workspace.missing.length, v.workspace.unclear.length);
                return (
                  <li
                    key={v.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-slate-200 p-2 text-sm"
                  >
                    <span className="min-w-0 flex-1 text-slate-800">
                      <span className="font-medium">{new Date(v.createdAt).toLocaleString()}</span> · {r.label} ·{" "}
                      <span className="text-slate-700">
                        “{v.workspace.analysis.request.slice(0, 60)}
                        {v.workspace.analysis.request.length > 60 ? "…" : ""}”
                      </span>
                    </span>
                    <span className="flex gap-1">
                      <button
                        type="button"
                        className={btn.small}
                        onClick={() => {
                          archiveCurrent();
                          setWs(v.workspace);
                          setVersions((list) => list.filter((x) => x.id !== v.id));
                          requestAnimationFrame(() => resultsHeading.current?.focus());
                        }}
                      >
                        Restore
                      </button>
                      <button
                        type="button"
                        className={btn.danger}
                        onClick={() => setVersions((list) => list.filter((x) => x.id !== v.id))}
                      >
                        Delete
                      </button>
                    </span>
                  </li>
                );
              })}
            </ul>
          </Card>
        </div>
      ) : null}

      <footer className="mt-4 border-t border-slate-200 pt-4 text-xs text-slate-700 print:hidden">
        BriefReady never treats a guess as a fact: anything the client did not say is marked Unclear or Missing.
        Saved data stays in this browser (localStorage).
      </footer>
    </div>
  );
}

function ItemGroup({
  status,
  title,
  description,
  empty,
  items,
  onChange,
}: {
  status: Status;
  title: string;
  description: string;
  empty: string;
  items: ReviewItem[];
  onChange: (fn: (list: ReviewItem[]) => ReviewItem[]) => void;
}) {
  return (
    <Card
      id={`group-${status}`}
      headingLevel={3}
      title={
        <span className="inline-flex items-center gap-2">
          <StatusBadge status={status} />
          <span>
            {title} <span className="text-sm font-normal text-slate-700">({items.length})</span>
          </span>
        </span>
      }
      description={description}
      actions={items.length ? <CopyButton what={title.toLowerCase()} getText={() => formatItems(items)} /> : null}
    >
      {items.length === 0 ? (
        <p className="text-sm text-slate-700">{empty}</p>
      ) : (
        <ul className="flex flex-col gap-2" data-testid={`group-${status}`}>
          {items.map((item, i) => (
            <li key={item.id} className="rounded-md border border-slate-200 p-2" data-testid="review-item">
              <EditableRow
                text={item.text}
                itemLabel={`${title.toLowerCase()} item ${i + 1}`}
                after={
                  item.quote ? (
                    <p className="mt-1 text-xs text-slate-700">
                      Quote: <q className="font-medium text-slate-900">{item.quote}</q>
                    </p>
                  ) : null
                }
                onSave={(t) => onChange((list) => list.map((x) => (x.id === item.id ? { ...x, text: t } : x)))}
                onRemove={() => onChange((list) => list.filter((x) => x.id !== item.id))}
              />
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
