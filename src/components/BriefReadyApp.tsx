"use client";

import Image from "next/image";
import { useCallback, useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { importAnswers } from "@/lib/answerImport";
import {
  autoTitle,
  BRIEFS_KEY,
  briefTitle,
  STORAGE_PREFIX,
  clearAllData,
  deleteBrief,
  duplicateBrief,
  entryFrom,
  parseBriefs,
  renameBrief,
  upsertBrief,
  type BriefEntry,
} from "@/lib/briefs";
import { ApiError, CANCELLED, requestAnalysis, type AnalyseOptions } from "@/lib/apiClient";
import {
  answersAsText,
  decodeAnswers,
  encodeQuestions,
  findLinkInText,
  fragmentParam,
  LINK_ERROR_MESSAGES,
  linkSize,
  newLinkId,
  questionsAsText,
  questionsLink,
  DONT_KNOW_TEXT,
  type AnswersPayload,
} from "@/lib/clientLink";
import { diffWorkspaces } from "@/lib/diff";
import { DEMO_IDS, DEMO_IMAGE, DEMO_LABELS, loadDemo, type DemoId } from "@/lib/demo";
import { formatBrief, formatChecklist, formatItems, formatQuestions, toMarkdown } from "@/lib/format";
import { LANG_LABELS, LANGS, type Lang } from "@/lib/lang";
import { rederive, type PipelineStep } from "@/lib/pipeline";
import { emailMessage, whatsappMessage, type MessageInput } from "@/lib/messages";
import { printModel } from "@/lib/printModel";
import { computeReadiness, readinessBlockers, type Blocker } from "@/lib/readiness";
import { SAMPLES } from "@/lib/samples";
import { MAX_INPUT_CHARS, type ReviewItem } from "@/lib/schemas";
import { loadJson, loadJsonChecked, removeKey, saveFailing, saveJson, saveTracked, subscribeSaveStatus } from "@/lib/storage";
import { PROJECT_TYPE_LABELS, PROJECT_TYPES, requiredTopics, type ProjectType } from "@/lib/topics";
import {
  combineReply,
  MAX_VERSIONS,
  parsePending,
  parseSaved,
  parseVersions,
  reanalysed,
  replaceAnalysis,
  STORAGE_KEYS,
  withBriefId,
  workspaceFrom,
  type Pending,
  type Version,
  type Workspace,
} from "@/lib/workspace";
import { FileUpload, type FileUploadHandle } from "./FileUpload";
import { HighlightedRequest } from "./HighlightedRequest";
import { Logo } from "./Logo";
import { MyBriefs } from "./MyBriefs";
import { WhatChanged } from "./WhatChanged";
import { PrintBrief } from "./PrintBrief";
import { Progress } from "./Progress";
import { btn, Card, CopyButton, EditableRow, InfoTip, StatusBadge, WarningIcon, type Status } from "./ui";

type What = "analyse" | "reply";
type Phase =
  | { kind: "idle" }
  | { kind: "loading"; what: What; startedAt: number; step: PipelineStep | null }
  | { kind: "error"; message: string; detail?: string; retry?: { text: string; what: What } };

/** Where answers for a brief that is not open were found. */
type AnswerTarget = { kind: "version"; id: string } | { kind: "brief"; input: string };

type Incoming = { kind: "answers"; payload: AnswersPayload } | { kind: "error"; message: string } | null;

function newId(prefix: string) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

/** Answers from a "#a=..." link in the address bar, if any. */
function incomingFromHash(): Incoming {
  if (typeof window === "undefined") return null;
  const a = fragmentParam(window.location.hash, "a");
  if (a === null) return null;
  const r = decodeAnswers(a);
  return r.ok
    ? { kind: "answers", payload: r.data }
    : { kind: "error", message: LINK_ERROR_MESSAGES[r.error] };
}

/** Remove the answers from the address bar so a refresh or Back does not offer them again. */
function clearHash() {
  if (window.location.hash) {
    window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
  }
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
  // Remount (so state is read from storage) only when there is something to read.
  // On a first visit nothing is saved, so the hydrated tree is simply marked ready:
  // building the whole page a second time made the first load noticeably slower on phones.
  // Decided once, when hydration finishes; it never changes after that.
  const remount = useMemo(() => hydrated && hasSomethingToRestore(), [hydrated]);
  const key = remount ? "client" : "server";
  return <App key={key} demoMode={demoMode} restore={hydrated} />;
}

/** Saved BriefReady data in this browser, or answers in the address bar. */
function hasSomethingToRestore(): boolean {
  try {
    if (window.location.hash) return true;
    for (let i = 0; i < window.localStorage.length; i++) {
      if (window.localStorage.key(i)?.startsWith(STORAGE_PREFIX)) return true;
    }
  } catch {
    /* storage blocked: nothing to restore */
  }
  return false;
}

function App({ demoMode, restore }: { demoMode: boolean; restore: boolean }) {
  const [saved] = useState(() =>
    restore ? loadJsonChecked(STORAGE_KEYS.current, parseSaved) : { value: null, corrupt: false },
  );
  const [savedVersions] = useState(() =>
    restore ? loadJsonChecked(STORAGE_KEYS.versions, parseVersions) : { value: null, corrupt: false },
  );
  const [savedBriefs] = useState(() =>
    restore ? loadJsonChecked(BRIEFS_KEY, parseBriefs) : { value: null, corrupt: false },
  );
  const [input, setInput] = useState(() => saved.value?.input ?? "");
  const [ws, setWsRaw] = useState<Workspace | null>(() =>
    saved.value?.workspace ? withBriefId(saved.value.workspace) : null,
  );
  /** Every change to the open brief is stamped, so "My briefs" can show when it last changed. */
  const setWs: React.Dispatch<React.SetStateAction<Workspace | null>> = useCallback((u) => {
    setWsRaw((prev) => {
      const next = typeof u === "function" ? u(prev) : u;
      return next && next !== prev ? { ...next, updatedAt: new Date().toISOString() } : next;
    });
  }, []);
  /** Saved briefs other than changes to the open one (those are merged in below). */
  const [briefs, setBriefs] = useState<BriefEntry[]>(() => savedBriefs.value?.briefs ?? []);
  const [versions, setVersions] = useState<Version[]>(() => savedVersions.value ?? []);
  const [storageReset, setStorageReset] = useState(() => saved.corrupt || savedVersions.corrupt);
  const [briefsSkipped, setBriefsSkipped] = useState(
    () => (savedBriefs.corrupt ? 1 : 0) + (savedBriefs.value?.skipped ?? 0),
  );
  const storageFull = useSyncExternalStore(subscribeSaveStatus, saveFailing, () => false);
  const [interrupted, setInterrupted] = useState<Pending | null>(() =>
    restore ? loadJson(STORAGE_KEYS.pending, parsePending) : null,
  );
  const [phase, setPhase] = useState<Phase>({ kind: "idle" });
  const [reply, setReply] = useState("");
  const [replyError, setReplyError] = useState<string | null>(null);
  const [incoming, setIncoming] = useState<Incoming>(() => (restore ? incomingFromHash() : null));
  const [importNote, setImportNote] = useState<string | null>(null);
  const [dataCleared, setDataCleared] = useState(false);
  const inFlight = useRef(false);
  /** Aborts the running analysis (the Cancel button). */
  const cancelRef = useRef<AbortController | null>(null);
  const [cancelled, setCancelled] = useState(false);
  /** True once the page is being left: an aborted request then is not an error. */
  const leaving = useRef(false);
  const resultsHeading = useRef<HTMLHeadingElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const incomingRef = useRef<HTMLHeadingElement>(null);
  const fileUpload = useRef<FileUploadHandle>(null);
  /**
   * Where keyboard focus goes once the next render is on screen. An effect runs
   * after the commit, so the target exists (a requestAnimationFrame could run
   * before React rendered an update made after an await).
   */
  const focusNext = useRef<"results" | "input" | "incoming" | null>(null);
  function focusAfterRender(target: "results" | "input" | "incoming") {
    focusNext.current = target;
  }
  useEffect(() => {
    const target = focusNext.current;
    if (!target) return;
    focusNext.current = null;
    const el = { results: resultsHeading, input: inputRef, incoming: incomingRef }[target].current;
    el?.focus();
  });
  const inputId = useId();
  const counterId = useId();
  const privacyId = useId();
  const replyId = useId();

  /** The saved list with the open brief's latest state merged in (samples are not saved). */
  const allBriefs = useMemo(
    () => (ws && !ws.sample ? upsertBrief(briefs, entryFrom(ws, input)) : briefs),
    [briefs, ws, input],
  );

  /* ---- persist (only the restored, client-side instance writes) ---- */
  useEffect(() => {
    if (!restore) return;
    // Nothing to keep: leave no key behind (so "Delete all my data" really leaves nothing).
    if (!ws && !input) removeKey(STORAGE_KEYS.current);
    else saveTracked(STORAGE_KEYS.current, { input, workspace: ws });
  }, [input, ws, restore]);
  useEffect(() => {
    if (!restore) return;
    if (versions.length === 0) removeKey(STORAGE_KEYS.versions);
    else saveTracked(STORAGE_KEYS.versions, versions);
  }, [versions, restore]);
  useEffect(() => {
    if (!restore) return;
    if (allBriefs.length === 0) removeKey(BRIEFS_KEY);
    else saveTracked(BRIEFS_KEY, allBriefs);
  }, [allBriefs, restore]);

  useEffect(() => {
    const onLeave = () => {
      leaving.current = true;
    };
    window.addEventListener("pagehide", onLeave);
    window.addEventListener("beforeunload", onLeave);
    return () => {
      window.removeEventListener("pagehide", onLeave);
      window.removeEventListener("beforeunload", onLeave);
    };
  }, []);

  /* ---- answer links: "#a=..." on load and when the hash changes ---- */
  useEffect(() => {
    if (!restore) return;
    clearHash();
    if (window.location.hash === "" && incomingRef.current) incomingRef.current.focus();
    const onHash = () => {
      const next = incomingFromHash();
      if (!next) return;
      setIncoming(next);
      clearHash();
      focusNext.current = "incoming";
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, [restore]);

  const tooLong = input.length > MAX_INPUT_CHARS;
  const loading = phase.kind === "loading";

  function archiveCurrent() {
    if (!ws) return;
    const snapshot = ws;
    setVersions((v) =>
      [{ id: newId("v"), createdAt: new Date().toISOString(), workspace: snapshot }, ...v].slice(0, MAX_VERSIONS),
    );
  }

  async function analyse(text: string, what: What) {
    // One request at a time, even on a double click.
    if (inFlight.current) return;
    setInterrupted(null);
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
    inFlight.current = true;
    const startedAt = Date.now();
    setPhase({ kind: "loading", what, startedAt, step: null });
    setCancelled(false);
    const cancel = new AbortController();
    cancelRef.current = cancel;
    saveJson(STORAGE_KEYS.pending, { text, what, startedAt });
    const base = what === "reply" ? ws : null;
    // Analysing again while one of your briefs is open updates that brief (the old result is kept as a version).
    const same = what === "analyse" && ws && !ws.sample ? ws : null;
    const opts: AnalyseOptions = base
      ? {
          projectType: base.analysis.typeSource === "user" ? base.analysis.projectType : undefined,
          questionLang: base.analysis.questionLang,
        }
      : {};
    try {
      const analysis = await requestAnalysis(text, opts, {
        signal: cancel.signal,
        onStep: (step) => setPhase((p) => (p.kind === "loading" ? { ...p, step } : p)),
      });
      archiveCurrent();
      if (base) {
        const updated = { ...replaceAnalysis(base, analysis), sample: null };
        setWs({ ...updated, changes: diffWorkspaces(base, updated, "reply") });
      }
      else if (same) setWs(reanalysed(same, analysis));
      else {
        setBriefs(allBriefs);
        setWs(workspaceFrom(analysis));
      }
      setPhase({ kind: "idle" });
      setImportNote(null);
      if (what === "reply") setReply("");
      focusAfterRender("results");
    } catch (err) {
      // Refresh or close mid-way: keep the pending marker so the next load can offer a re-run.
      if (leaving.current) return;
      if (err instanceof ApiError && err.code === CANCELLED) {
        setPhase({ kind: "idle" });
        setCancelled(true);
        return;
      }
      setPhase({
        kind: "error",
        message: err instanceof Error ? err.message : "Something went wrong.",
        detail: err instanceof ApiError ? err.detail : undefined,
        retry: { text, what },
      });
    } finally {
      cancelRef.current = null;
      inFlight.current = false;
      if (!leaving.current) removeKey(STORAGE_KEYS.pending);
    }
  }

  /** Keep the open brief in "My briefs" before another one is opened (or none). */
  function keepOpenBrief() {
    setBriefs(allBriefs);
  }

  function startNew() {
    keepOpenBrief();
    setWs(null);
    setInput("");
    setReply("");
    setImportNote(null);
    setPhase({ kind: "idle" });
    focusAfterRender("input");
  }

  /* ---- My briefs ---- */
  function openBrief(id: string) {
    const entry = allBriefs.find((b) => b.id === id);
    if (!entry || id === ws?.briefId) return;
    keepOpenBrief();
    setWsRaw(entry.workspace);
    setInput(entry.input);
    setReply("");
    setImportNote(null);
    setPhase({ kind: "idle" });
    focusAfterRender("results");
  }
  function renameOne(id: string, title: string) {
    if (id === ws?.briefId) setWs((w) => (w ? { ...w, title: title.trim().slice(0, 200) } : w));
    else setBriefs(renameBrief(allBriefs, id, title, new Date().toISOString()));
  }
  function duplicateOne(id: string) {
    setBriefs(duplicateBrief(allBriefs, id, new Date().toISOString()).list);
  }
  function deleteOne(id: string) {
    setBriefs(deleteBrief(allBriefs, id));
    setVersions((list) => list.filter((v) => v.workspace.briefId !== id));
    if (id === ws?.briefId) {
      setWsRaw(null);
      setInput("");
      setReply("");
      setImportNote(null);
    }
  }
  /* ---- Try a demo: bundled sample results, no AI call ---- */
  async function startDemo(id: DemoId) {
    if (loading) return;
    try {
      const sample = await loadDemo(id);
      keepOpenBrief();
      setWsRaw(sample);
      setInput(sample.analysis.request);
      setReply("");
      setImportNote(null);
      setIncoming(null);
      setPhase({ kind: "idle" });
      focusAfterRender("results");
    } catch {
      setPhase({ kind: "error", message: "The sample could not be loaded. Please refresh the page and try again." });
    }
  }

  function deleteAllData() {
    try {
      clearAllData(window.localStorage);
    } catch {
      /* storage blocked: nothing to delete */
    }
    setBriefs([]);
    setVersions([]);
    setWsRaw(null);
    setInput("");
    setReply("");
    setImportNote(null);
    setInterrupted(null);
    setIncoming(null);
    setStorageReset(false);
    setBriefsSkipped(0);
    setPhase({ kind: "idle" });
    setDataCleared(true);
    focusAfterRender("input");
  }

  /* ---- code-only re-checks (no AI call) ---- */
  function changeType(type: ProjectType) {
    if (!ws || type === ws.analysis.projectType) return;
    archiveCurrent();
    setWs(replaceAnalysis(ws, rederive(ws.analysis, { projectType: type }, ws.questions)));
  }
  function changeQuestionLang(lang: Lang) {
    if (!ws || lang === ws.analysis.questionLang) return;
    setWs(replaceAnalysis(ws, rederive(ws.analysis, { questionLang: lang }, ws.questions)));
  }

  /* ---- client answers ---- */
  function applyAnswers(target: Workspace, payload: AnswersPayload, from?: AnswerTarget) {
    const fromVersion = from?.kind === "version" ? from.id : undefined;
    const switching = !!from;
    if (switching) {
      keepOpenBrief();
      if (from.kind === "brief") setInput(from.input);
    }
    const r = importAnswers(target.analysis, payload, target.importedAnswerIds, target.questions);
    if (r.alreadyImported) {
      if (switching) {
        if (fromVersion) archiveCurrent();
        setWsRaw(target);
        if (fromVersion) setVersions((list) => list.filter((x) => x.id !== fromVersion));
      }
      setImportNote("These answers were already added to this brief. Nothing changed.");
    } else {
      if (ws && !(from?.kind === "brief")) archiveCurrent();
      if (fromVersion) setVersions((list) => list.filter((x) => x.id !== fromVersion));
      const updated =
        r.added > 0
          ? { ...replaceAnalysis(target, r.analysis), importedAnswerIds: [...target.importedAnswerIds, r.key] }
          : { ...target, importedAnswerIds: [...target.importedAnswerIds, r.key] };
      setWs(r.added > 0 ? { ...updated, changes: diffWorkspaces(target, updated, "answers") } : updated);
      const parts = [
        r.added === 1 ? "Added 1 answer to Confirmed." : `Added ${r.added} answers to Confirmed.`,
        r.duplicates ? `${r.duplicates} already in the brief.` : "",
        r.dontKnow ? `${r.dontKnow} left blank or marked “${DONT_KNOW_TEXT}”: still open.` : "",
        r.notConfirmed
          ? `${r.notConfirmed} too vague to confirm (for example “soon”): still open, ask again.`
          : "",
      ];
      setImportNote(parts.filter(Boolean).join(" "));
    }
    setIncoming(null);
    focusAfterRender("results");
  }

  function submitReply() {
    setReplyError(null);
    const link = findLinkInText(reply);
    if (link.kind === "questions") {
      setReplyError(
        "That is the questions link you sent to your client. Paste the link they sent back to you instead.",
      );
      return;
    }
    if (link.kind === "answers") {
      const r = decodeAnswers(link.encoded);
      setIncoming(r.ok ? { kind: "answers", payload: r.data } : { kind: "error", message: LINK_ERROR_MESSAGES[r.error] });
      setReply("");
      focusAfterRender("incoming");
      return;
    }
    if (ws) void analyse(combineReply(ws.analysis.request, reply), "reply");
  }

  /* ---- edit helpers ---- */
  function updateItems(key: "confirmed" | "unclear" | "missing", fn: (list: ReviewItem[]) => ReviewItem[]) {
    setWs((w) => (w ? { ...w, [key]: fn(w[key]) } : w));
  }

  const shownVersions = versions.filter((v) => !v.workspace.briefId || v.workspace.briefId === ws?.briefId);
  const replyHasLink = findLinkInText(reply).kind !== "none";
  const replyCombined = ws ? combineReply(ws.analysis.request, reply) : "";
  const replyTooLong = !replyHasLink && replyCombined.length > MAX_INPUT_CHARS;
  const type = ws?.analysis.projectType ?? "website";
  const readiness = ws ? computeReadiness(ws.missing.length, ws.unclear.length, requiredTopics(type).length) : null;
  const blockers = ws ? readinessBlockers(ws.missing, ws.unclear) : [];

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
    <>
      <div
        className="mx-auto flex w-full max-w-6xl flex-col gap-5 px-4 py-6 sm:px-6 sm:py-8 print:hidden"
        data-ready={restore ? "true" : "false"}
      >
        <header className="flex flex-wrap items-start justify-between gap-3 print:hidden">
          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-3">
              <Logo className="h-10 w-10 shrink-0" />
              <h1 className="text-3xl font-bold tracking-tight text-slate-900">BriefReady</h1>
            </div>
            <p className="text-base text-slate-700">
              Paste a vague project request. Get a clear brief: what is confirmed, what is unclear, what is
              missing, and the questions to ask your client.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {restore && allBriefs.length > 0 ? (
              <a href="#my-briefs" className={btn.secondary}>
                My briefs ({allBriefs.length})
              </a>
            ) : null}
            {ws ? (
              <button type="button" className={btn.secondary} onClick={startNew} disabled={loading}>
                Start a new brief
              </button>
            ) : (
              <button
                type="button"
                className={btn.primary}
                onClick={() => startDemo("en")}
                disabled={loading || !restore}
                aria-describedby="demo-hint"
              >
                Try a demo
              </button>
            )}
          </div>
        </header>
        {!ws ? (
          <p id="demo-hint" className="-mt-3 text-sm text-slate-700 sm:text-right print:hidden">
            No typing needed: see a finished result at once.
          </p>
        ) : null}

        {demoMode ? (
          <div
            role="status"
            className="flex items-center gap-2 rounded-md border border-sky-300 bg-sky-50 px-3 py-2 text-sm text-sky-950 print:hidden"
          >
            <span aria-hidden="true">ℹ</span>
            <span>
              <strong>Demo mode: no AI key set.</strong> Requests are read by simple built-in rules, so results are
              less complete, and screenshots and PDFs cannot be read.
            </span>
          </div>
        ) : null}

        {storageReset ? (
          <Notice tone="warn" onClose={() => setStorageReset(false)}>
            Saved work in this browser could not be read, so BriefReady started fresh.
          </Notice>
        ) : null}

        {storageFull ? (
          <div role="alert" className="rounded-md border border-rose-300 bg-rose-50 px-3 py-2 text-sm text-rose-900 print:hidden">
            <strong>Browser storage is full:</strong> your latest changes are not saved. Delete old briefs in “My
            briefs” to make room.
          </div>
        ) : null}
        {briefsSkipped > 0 ? (
          <Notice tone="warn" onClose={() => setBriefsSkipped(0)}>
            Some saved briefs could not be read and were skipped.
          </Notice>
        ) : null}
        {dataCleared ? (
          <Notice tone="ok" onClose={() => setDataCleared(false)}>
            All BriefReady data was deleted from this browser.
          </Notice>
        ) : null}

        {!ws ? <HowItWorks /> : null}

        {/* ---------------- Input ---------------- */}
        <section aria-labelledby={`${inputId}-h`} className="flex flex-col gap-3 print:hidden">
          <h2 id={`${inputId}-h`} className="sr-only">
            Paste a request
          </h2>
          <p id={privacyId} className="rounded-md border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-800">
            <strong>Privacy:</strong> Your text is sent to the Google Gemini API to be read. Nothing is stored on our
            servers. Uploaded files are sent to Gemini only to read their text, then discarded. Answer links carry the
            questions and answers inside the link itself.
          </p>

          <div className="flex flex-col gap-1">
            <label htmlFor={inputId} className="text-sm font-semibold text-slate-900">
              Client request
            </label>
            <textarea
              ref={inputRef}
              id={inputId}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onPaste={(e) => {
                const file = Array.from(e.clipboardData?.files ?? []).find((f) => f.type.startsWith("image/"));
                if (file) {
                  e.preventDefault();
                  fileUpload.current?.read(file);
                }
              }}
              rows={7}
              // Read-only for the moment before the page is ready, so nothing typed is lost.
              readOnly={!restore}
              placeholder='e.g. "Build a modern website quickly". English, Hindi, Bengali or Hinglish.'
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

          <FileUpload
            ref={fileUpload}
            disabled={loading || !restore}
            onUse={(text) => {
              setInput(text);
              void analyse(text, "analyse");
            }}
          />

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              className={btn.primary}
              onClick={() => analyse(input, "analyse")}
              disabled={!restore || loading || tooLong || !input.trim()}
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
                disabled={loading || !restore}
              >
                {s.label}
              </button>
            ))}
          </div>
        </section>

        <div aria-live="polite" className="print:hidden">
          {phase.kind === "loading" ? (
            <Progress
              what={phase.what}
              startedAt={phase.startedAt}
              step={phase.step}
              onCancel={() => cancelRef.current?.abort()}
            />
          ) : null}
          {cancelled && phase.kind !== "loading" ? (
            <Notice tone="ok" onClose={() => setCancelled(false)}>
              Cancelled. Nothing was changed.
            </Notice>
          ) : null}
        </div>

        {interrupted && phase.kind !== "loading" ? (
          <Notice tone="warn" onClose={() => setInterrupted(null)}>
            <span>
              Your last {interrupted.what === "reply" ? "update" : "analysis"} did not finish (the page was refreshed
              or closed).{" "}
            </span>
            <button
              type="button"
              className={`${btn.secondary} ml-1`}
              onClick={() => analyse(interrupted.text, interrupted.what)}
            >
              Run it again
            </button>
          </Notice>
        ) : null}

        {phase.kind === "error" ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-md border border-rose-300 bg-rose-50 px-3 py-2 text-sm text-rose-900"
          >
            <WarningIcon className="mt-0.5 h-4 w-4 shrink-0" />
            <div className="flex min-w-0 flex-1 flex-col gap-2">
              <span>
                <strong>Error:</strong> {phase.message}
              </span>
              {phase.detail ? (
                <details>
                  <summary className="cursor-pointer">Details</summary>
                  <span className="break-words">{phase.detail}</span>
                </details>
              ) : null}
              {phase.retry ? (
                <div>
                  <button
                    type="button"
                    className={btn.secondary}
                    onClick={() => phase.retry && analyse(phase.retry.text, phase.retry.what)}
                  >
                    Try again
                  </button>
                </div>
              ) : null}
            </div>
          </div>
        ) : null}

        {/* ---------------- Answers from a client link ---------------- */}
        {incoming ? (
          <section
            aria-labelledby={`${replyId}-in`}
            className="flex flex-col gap-3 rounded-xl border-2 border-indigo-300 bg-white p-4 shadow-sm print:hidden"
            data-testid="incoming-answers"
          >
            <h2 id={`${replyId}-in`} ref={incomingRef} tabIndex={-1} className="text-lg font-semibold focus:outline-none">
              {incoming.kind === "answers" ? "Your client sent answers" : "This answer link could not be opened"}
            </h2>
            {incoming.kind === "error" ? (
              <>
                <p role="alert" className="text-sm text-rose-900">
                  {incoming.message}
                </p>
                <div>
                  <button type="button" className={btn.secondary} onClick={() => setIncoming(null)}>
                    Close
                  </button>
                </div>
              </>
            ) : (
              <IncomingAnswers
                payload={incoming.payload}
                ws={ws}
                versions={versions}
                briefs={allBriefs}
                onImport={applyAnswers}
                onClose={() => setIncoming(null)}
              />
            )}
          </section>
        ) : null}

        {/* ---------------- Results ---------------- */}
        {!ws && phase.kind !== "loading" ? (
          <section
            aria-labelledby="empty-review-h"
            className="rounded-xl border-2 border-dashed border-slate-300 bg-white/60 p-5 text-sm text-slate-800"
            data-testid="empty-review"
          >
            <h2 id="empty-review-h" className="text-base font-semibold text-slate-900">
              Your review will appear here
            </h2>
            <p className="mt-1">
              You will see what is <strong>Confirmed</strong> (with the client&apos;s exact words), what is{" "}
              <strong>Unclear</strong> and what is <strong>Missing</strong>, plus the questions to send. Paste a request
              above, upload a screenshot, or press <strong>Try a demo</strong> to see a finished example.
            </p>
          </section>
        ) : null}
        {ws ? (
          <div className="flex flex-col gap-5" data-testid="results">
            <div className="flex flex-col gap-3">
              <h2 ref={resultsHeading} tabIndex={-1} className="text-2xl font-bold text-slate-900 focus:outline-none">
                Review
              </h2>
              {ws.sample ? (
                <div
                  className="flex flex-col gap-2 rounded-md border-2 border-indigo-300 bg-indigo-50 px-3 py-2 text-sm text-indigo-950 print:hidden"
                  data-testid="sample-banner"
                >
                  <p>
                    <strong>Sample result — paste your own request to analyse it live.</strong> This is a real result,
                    made earlier by the same AI and checks, and shown instantly.
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <span>Other samples:</span>
                    {DEMO_IDS.filter((d) => d !== ws.sample?.id).map((d) => (
                      <button key={d} type="button" className={btn.secondary} onClick={() => startDemo(d)} disabled={loading}>
                        {DEMO_LABELS[d]}
                      </button>
                    ))}
                    <button type="button" className={btn.primary} onClick={startNew} disabled={loading}>
                      Paste your own request
                    </button>
                  </div>
                </div>
              ) : null}
              {importNote ? (
                <Notice tone="ok" onClose={() => setImportNote(null)}>
                  <span data-testid="import-note">{importNote}</span>
                </Notice>
              ) : null}
              {ws.changes ? (
                <WhatChanged changes={ws.changes} onClose={() => setWs((w) => (w ? { ...w, changes: null } : w))} />
              ) : null}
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

              <Settings ws={ws} onType={changeType} onLang={changeQuestionLang} disabled={loading} />

              {readiness ? (
                <div className="rounded-md border border-slate-200 bg-white p-3" data-testid="readiness">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                    <span className="inline-flex items-center gap-2 font-semibold text-slate-900">
                      Readiness: {readiness.label}
                      <InfoTip label="How is readiness worked out?">
                        BriefReady counts the key decisions for this type of job (for a website: deadline, pages,
                        features, content and more). <strong>Ready to build</strong> means none is missing and nothing
                        is vague. <strong>Almost ready</strong> means at most 2 are missing. Worked out by code, not
                        the AI.
                      </InfoTip>
                    </span>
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
                  <Blockers blockers={blockers} />
                </div>
              ) : null}
            </div>

            <div className="grid gap-5 lg:grid-cols-2">
              <Card title="Original request" headingLevel={3} description="Quoted phrases are highlighted.">
                {ws.sample?.image ? (
                  <figure className="mb-3 flex flex-col gap-1">
                    <Image
                      src={DEMO_IMAGE.src}
                      width={DEMO_IMAGE.width}
                      height={DEMO_IMAGE.height}
                      alt={DEMO_IMAGE.alt}
                      className="h-auto w-full max-w-xs rounded-md border border-slate-200"
                    />
                    <figcaption className="text-xs text-slate-700">
                      The uploaded screenshot. The text below was read from it.
                    </figcaption>
                  </figure>
                ) : null}
                <div lang={ws.analysis.language}>
                  <HighlightedRequest
                    request={ws.analysis.request}
                    items={[...ws.analysis.confirmed, ...ws.analysis.unclear]}
                  />
                </div>
              </Card>

              <div className="flex flex-col gap-4">
                <ItemGroup
                  status="confirmed"
                  title="Confirmed"
                  description="Stated in the request. Each one shows the exact quote."
                  tip="The client really said this. Each item shows their exact words, and code checked that those words are in the request. Nothing is guessed."
                  empty="Nothing could be confirmed from the request."
                  items={ws.confirmed}
                  onChange={(fn) => updateItems("confirmed", fn)}
                />
                <ItemGroup
                  status="unclear"
                  title="Unclear"
                  description="Mentioned, but too vague to build from."
                  tip="The client mentioned it, but too vaguely to build from, for example “soon”, “modern” or “cheap”. Ask what they mean."
                  empty="No vague words found."
                  items={ws.unclear}
                  onChange={(fn) => updateItems("unclear", fn)}
                />
                <ItemGroup
                  status="missing"
                  title="Missing"
                  description={`Key decisions for a ${PROJECT_TYPE_LABELS[type].toLowerCase()} job that the request never mentions.`}
                  tip="A decision you need before you start this type of job, which the request never mentions. In the brief it reads “To be confirmed”. Ask the client."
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
                <ol className="flex flex-col gap-2" data-testid="questions" lang={ws.analysis.questionLang}>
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

            <div className="print:hidden">
              <ClientLinkPanel ws={ws} setWs={setWs} />
            </div>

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
            <Card
              title="Export"
              description="A clean copy of the brief: confirmed items with quotes, what is still to be confirmed, the questions and the checklist."
            >
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  className={btn.primary}
                  onClick={() => window.print()}
                  aria-describedby={`${replyId}-pdf`}
                >
                  Download PDF
                </button>
                <a href="/print" className={btn.secondary}>
                  Open print view
                </a>
                <button type="button" className={btn.secondary} onClick={exportMarkdown}>
                  Download Markdown
                </button>
              </div>
              <p id={`${replyId}-pdf`} className="mt-2 text-xs text-slate-700">
                “Download PDF” opens your browser&apos;s print window: choose “Save as PDF”. Works for Hindi and Bengali too.
              </p>
            </Card>

            {/* Reply loop */}
            <div className="print:hidden">
              <Card
                title="Client replied?"
                description="Paste the answer link your client sent back, or paste their reply as text. The previous version is kept below."
              >
                <div className="flex flex-col gap-2">
                  <label htmlFor={replyId} className="text-sm font-semibold text-slate-900">
                    Import client answers
                  </label>
                  <textarea
                    id={replyId}
                    value={reply}
                    onChange={(e) => {
                      setReply(e.target.value);
                      setReplyError(null);
                    }}
                    rows={4}
                    placeholder="Paste their answer link, or their reply in any language"
                    aria-invalid={replyTooLong || !!replyError}
                    aria-describedby={`${replyId}-count`}
                    className="w-full rounded-lg border border-slate-400 bg-white p-3 text-sm text-slate-900 placeholder:text-slate-500 focus-visible:outline-2 focus-visible:outline-indigo-700"
                  />
                  <p
                    id={`${replyId}-count`}
                    className={`text-xs ${replyTooLong ? "font-semibold text-rose-800" : "text-slate-700"}`}
                  >
                    {replyHasLink
                      ? "Answer link found: the answers will be added without calling the AI."
                      : `Request + reply: ${replyCombined.length} / ${MAX_INPUT_CHARS} characters${replyTooLong ? " (too long)" : ""}`}
                  </p>
                  {replyError ? (
                    <p role="alert" className="text-sm text-rose-900">
                      {replyError}
                    </p>
                  ) : null}
                  <div>
                    <button
                      type="button"
                      className={btn.primary}
                      disabled={loading || !reply.trim() || replyTooLong}
                      onClick={submitReply}
                    >
                      {phase.kind === "loading" && phase.what === "reply" ? "Updating…" : "Update brief"}
                    </button>
                  </div>
                </div>
              </Card>
            </div>
          </div>
        ) : null}

        {shownVersions.length > 0 ? (
          <div className="print:hidden">
            <Card title="Previous versions" description="Saved in this browser only.">
              <ul className="flex flex-col gap-2">
                {shownVersions.map((v) => {
                  const r = computeReadiness(
                    v.workspace.missing.length,
                    v.workspace.unclear.length,
                    requiredTopics(v.workspace.analysis.projectType).length,
                  );
                  return (
                    <li
                      key={v.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-slate-200 p-2 text-sm"
                    >
                      <span className="min-w-0 flex-1 break-words text-slate-800">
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
                            setWs(ws ? { ...v.workspace, briefId: ws.briefId } : withBriefId(v.workspace));
                            setVersions((list) => list.filter((x) => x.id !== v.id));
                            focusAfterRender("results");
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

        {restore ? (
          <MyBriefs
            briefs={allBriefs}
            openId={ws && !ws.sample ? ws.briefId : null}
            disabled={loading}
            onOpen={openBrief}
            onRename={renameOne}
            onDuplicate={duplicateOne}
            onDelete={deleteOne}
            onDeleteAll={deleteAllData}
          />
        ) : null}

        <AboutPrivacy />

        <footer className="mt-2 flex flex-col gap-2 border-t border-slate-300 pt-4 text-sm text-slate-700 print:hidden">
          <p>
            BriefReady never treats a guess as a fact: anything the client did not say is marked Unclear or Missing.
          </p>
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span>
              Made by <strong className="text-slate-900">Team Starver</strong>
            </span>
            <span aria-hidden="true">·</span>
            <a
              href="https://github.com/lrubaiya32-design/briefready"
              className="inline-block py-0.5 text-indigo-800 underline underline-offset-2 hover:text-indigo-950"
              rel="noopener noreferrer"
              target="_blank"
            >
              Source code on GitHub<span className="sr-only"> (opens in a new tab)</span>
            </a>
            <span aria-hidden="true">·</span>
            <span>Built with Gemini</span>
            <span aria-hidden="true">·</span>
            <a href="#about" className="inline-block py-0.5 text-indigo-800 underline underline-offset-2 hover:text-indigo-950">
              About and privacy
            </a>
          </p>
          <p>Privacy: nothing is stored on our servers. Your briefs stay in this browser until you delete them.</p>
        </footer>
      </div>
      {/* What "Download PDF" prints: only the clean brief. */}
      {ws ? <PrintBrief model={printModel(ws)} className="hidden print:block" /> : null}
    </>
  );
}

/* ---------------- Small pieces ---------------- */

function HowItWorks() {
  const steps = [
    ["Paste or upload", "The client's message: an email, a chat, a screenshot or a PDF. English, Hindi or Bengali."],
    ["Review", "See what is Confirmed (with the client's exact words), what is Unclear and what is Missing."],
    ["Ask your client", "Copy the questions for WhatsApp or email, or send a link they can answer on their phone."],
    ["Ready brief", "Their answers update the brief. Download it as a PDF when nothing is left to confirm."],
  ];
  return (
    <section aria-labelledby="how-h" className="rounded-xl border border-slate-200 bg-white p-4 print:hidden">
      <h2 id="how-h" className="text-base font-semibold text-slate-900">
        How it works
      </h2>
      <ol className="mt-2 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {steps.map(([title, text], i) => (
          <li key={title} className="flex gap-3">
            <span
              aria-hidden="true"
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-indigo-700 text-sm font-bold text-white"
            >
              {i + 1}
            </span>
            <p className="text-sm text-slate-800">
              <span className="sr-only">Step {i + 1}: </span>
              <strong>{title}:</strong> {text}
            </p>
          </li>
        ))}
      </ol>
    </section>
  );
}

function Notice({
  tone,
  children,
  onClose,
}: {
  tone: "warn" | "ok";
  children: React.ReactNode;
  onClose: () => void;
}) {
  const cls =
    tone === "warn"
      ? "border-amber-300 bg-amber-50 text-amber-950"
      : "border-emerald-300 bg-emerald-50 text-emerald-950";
  return (
    <div role="status" className={`flex flex-wrap items-center gap-2 rounded-md border px-3 py-2 text-sm ${cls} print:hidden`}>
      <span className="font-semibold">{tone === "warn" ? "Note:" : "Done:"}</span>
      <div className="min-w-0 flex-1">{children}</div>
      <button type="button" className={btn.small} onClick={onClose}>
        Dismiss
      </button>
    </div>
  );
}

const SOURCE_TEXT: Record<Workspace["analysis"]["typeSource"], string> = {
  keywords: "Detected from the words",
  ai: "The AI's guess (no clear words in the request)",
  default: "No clear signs in the request",
  user: "Chosen by you",
};

function Settings({
  ws,
  onType,
  onLang,
  disabled,
}: {
  ws: Workspace;
  onType: (t: ProjectType) => void;
  onLang: (l: Lang) => void;
  disabled: boolean;
}) {
  const typeId = useId();
  const a = ws.analysis;
  return (
    <div className="flex flex-col gap-3 rounded-md border border-slate-200 bg-white p-3 sm:flex-row sm:items-start sm:gap-6 print:hidden">
      <div className="flex flex-col gap-1">
        <label htmlFor={typeId} className="text-sm font-semibold text-slate-900">
          Project type
        </label>
        <select
          id={typeId}
          value={a.projectType}
          disabled={disabled}
          onChange={(e) => onType(e.target.value as ProjectType)}
          aria-describedby={`${typeId}-src`}
          className="min-h-10 rounded-md border border-slate-400 bg-white px-2 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-indigo-700"
        >
          {PROJECT_TYPES.map((t) => (
            <option key={t} value={t}>
              {PROJECT_TYPE_LABELS[t]}
            </option>
          ))}
        </select>
        <p id={`${typeId}-src`} className="text-xs text-slate-700" data-testid="type-source">
          {SOURCE_TEXT[a.typeSource]}
          {a.typeSource === "keywords" && a.typeKeywords.length
            ? `: ${a.typeKeywords.slice(0, 4).map((k) => `“${k}”`).join(", ")}`
            : ""}
          . Changing it re-checks the key decisions at once.
        </p>
      </div>
      <fieldset className="flex flex-col gap-1">
        <legend className="text-sm font-semibold text-slate-900">Questions written in</legend>
        <div className="flex flex-wrap gap-2">
          {LANGS.map((l) => (
            <label
              key={l}
              className={`inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-md border px-3 text-sm ${
                a.questionLang === l ? "border-indigo-700 bg-indigo-50 font-semibold text-indigo-950" : "border-slate-300 bg-white text-slate-800"
              }`}
            >
              <input
                type="radio"
                name={`${typeId}-lang`}
                value={l}
                checked={a.questionLang === l}
                disabled={disabled}
                onChange={() => onLang(l)}
                className="accent-indigo-700"
              />
              <span lang={l}>{LANG_LABELS[l]}</span>
            </label>
          ))}
        </div>
        <p className="text-xs text-slate-700">
          Request language: {LANG_LABELS[a.language]}. Your edits to questions are replaced when you switch.
        </p>
      </fieldset>
    </div>
  );
}

function ClientLinkPanel({
  ws,
  setWs,
}: {
  ws: Workspace;
  setWs: React.Dispatch<React.SetStateAction<Workspace | null>>;
}) {
  const titleId = useId();
  const linkId = useId();
  const cl = ws.clientLink;
  const title = cl?.title ?? briefTitle(ws);
  const lang = ws.analysis.questionLang;
  const link =
    cl && ws.questions.length
      ? questionsLink(
          window.location.origin,
          encodeQuestions({
            id: cl.id,
            title: cl.title,
            lang,
            questions: ws.questions.map((q) => ({ id: q.id, topic: q.topic, text: q.text })),
          }),
        )
      : "";
  const size = link ? linkSize(link) : "ok";
  const messageInput: MessageInput = {
    lang,
    // A name the user typed; otherwise the message says "your project".
    title: cl && cl.title.trim() !== autoTitle(ws) ? cl.title.trim() : ws.title.trim(),
    questions: ws.questions.map((q) => q.text),
    link: link && size !== "too_long" ? link : undefined,
  };

  return (
    <Card
      id="client-link"
      title="Send questions to your client"
      description="Make a link your client can open on any phone. They answer in a simple page and send you a link back. Nothing is stored on a server: the questions travel inside the link."
    >
      {ws.questions.length === 0 ? (
        <p className="text-sm text-slate-700">There are no questions to send.</p>
      ) : (
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-1">
            <label htmlFor={titleId} className="text-sm font-semibold text-slate-900">
              Project name shown to the client
            </label>
            <input
              id={titleId}
              value={title}
              maxLength={120}
              onChange={(e) =>
                setWs((w) =>
                  w
                    ? {
                        ...w,
                        clientLink: {
                          id: w.clientLink?.id ?? newLinkId(),
                          createdAt: w.clientLink?.createdAt ?? new Date().toISOString(),
                          title: e.target.value,
                        },
                      }
                    : w,
                )
              }
              className="min-h-10 w-full rounded-md border border-slate-400 bg-white px-2 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-indigo-700 sm:max-w-md"
            />
          </div>
          {!cl ? (
            <div>
              <button
                type="button"
                className={btn.primary}
                onClick={() =>
                  setWs((w) =>
                    w ? { ...w, clientLink: { id: newLinkId(), createdAt: new Date().toISOString(), title } } : w,
                  )
                }
              >
                Make answer link
              </button>
            </div>
          ) : (
            <div className="flex flex-col gap-2" data-testid="client-link">
              {size === "too_long" ? (
                <p role="alert" className="text-sm text-rose-900">
                  The questions are too long to fit in a link. Copy them as text and send that instead.
                </p>
              ) : (
                <>
                  <label htmlFor={linkId} className="text-sm font-semibold text-slate-900">
                    Answer link for your client
                  </label>
                  <input
                    id={linkId}
                    readOnly
                    value={link}
                    onFocus={(e) => e.currentTarget.select()}
                    className="w-full rounded-md border border-slate-400 bg-slate-50 p-2 text-xs text-slate-900"
                  />
                  {size === "long" ? (
                    <p className="text-sm text-amber-950">
                      <strong>Long link:</strong> some apps cut long links. If your client cannot open it, send the
                      questions as text instead.
                    </p>
                  ) : null}
                </>
              )}
              <div className="flex flex-wrap gap-2">
                {size !== "too_long" ? (
                  <CopyButton label="Copy link" what="for the client" className={btn.primary} getText={() => link} />
                ) : null}
                <CopyButton
                  label="Copy questions as text"
                  what=""
                  getText={() => questionsAsText(title, ws.questions)}
                />
              </div>
              <p className="text-xs text-slate-700">
                The link always holds the questions as they are now: if you edit them, copy it again.
              </p>
            </div>
          )}
          <div className="flex flex-col gap-2 border-t border-slate-200 pt-3" data-testid="send-message">
            <p className="text-sm font-semibold text-slate-900">Send as a message</p>
            <p className="text-xs text-slate-700">
              A polite message with a greeting, the numbered questions{cl && size !== "too_long" ? ", the answer link" : ""}{" "}
              and a sign-off, in {LANG_LABELS[lang]}. Paste it into WhatsApp or your email.
            </p>
            <div className="flex flex-wrap gap-2">
              <CopyButton
                label="Copy for WhatsApp"
                what=""
                getText={() => whatsappMessage(messageInput)}
                copiedText="Copied! Paste it into WhatsApp."
              />
              <CopyButton
                label="Copy for email"
                what=""
                getText={() => emailMessage(messageInput)}
                copiedText="Copied! The first line is the subject."
              />
            </div>
          </div>
        </div>
      )}
    </Card>
  );
}

function IncomingAnswers({
  payload,
  ws,
  versions,
  briefs,
  onImport,
  onClose,
}: {
  payload: AnswersPayload;
  ws: Workspace | null;
  versions: Version[];
  briefs: BriefEntry[];
  onImport: (target: Workspace, payload: AnswersPayload, from?: AnswerTarget) => void;
  onClose: () => void;
}) {
  const matchesCurrent = ws?.clientLink?.id === payload.id;
  // A saved brief first (its latest state), else an older version of one.
  const savedBrief = matchesCurrent ? undefined : briefs.find((b) => b.workspace.clientLink?.id === payload.id);
  const savedVersion =
    matchesCurrent || savedBrief ? undefined : versions.find((v) => v.workspace.clientLink?.id === payload.id);
  const older: { workspace: Workspace; from: AnswerTarget } | undefined = savedBrief
    ? { workspace: savedBrief.workspace, from: { kind: "brief", input: savedBrief.input } }
    : savedVersion
      ? { workspace: withBriefId(savedVersion.workspace), from: { kind: "version", id: savedVersion.id } }
      : undefined;
  const answered = payload.answers.filter((a) => a.answer !== null).length;
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-slate-800">
        {payload.title ? (
          <>
            For <strong>{payload.title}</strong>.{" "}
          </>
        ) : null}
        {answered} of {payload.answers.length} questions answered.
      </p>
      <ul className="flex flex-col gap-1 text-sm" lang={payload.lang}>
        {payload.answers.map((a) => (
          <li key={a.id} className="rounded-md border border-slate-200 p-2">
            <span className="block text-slate-700">{a.question}</span>
            <span className={a.answer ? "font-medium text-slate-900" : "text-slate-700 italic"}>
              {a.answer ?? DONT_KNOW_TEXT}
            </span>
          </li>
        ))}
      </ul>
      {!ws && !older ? (
        <p className="text-sm text-amber-950">
          There is no brief open in this browser. Open this link in the browser where you made the brief, or copy
          the answers as text.
        </p>
      ) : !matchesCurrent && older ? (
        <p className="text-sm text-slate-800">These answers belong to an earlier brief saved in this browser.</p>
      ) : !matchesCurrent ? (
        <p className="text-sm text-amber-950">
          These answers were made for a different brief than the one open now. Check before adding them.
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        {matchesCurrent && ws ? (
          <button type="button" className={btn.primary} onClick={() => onImport(ws, payload)}>
            Add answers to the brief
          </button>
        ) : older ? (
          <button type="button" className={btn.primary} onClick={() => onImport(older.workspace, payload, older.from)}>
            Open that brief and add the answers
          </button>
        ) : ws ? (
          <button type="button" className={btn.secondary} onClick={() => onImport(ws, payload)}>
            Add to the open brief anyway
          </button>
        ) : null}
        <CopyButton label="Copy answers as text" what="" getText={() => answersAsText(payload)} />
        <button type="button" className={btn.secondary} onClick={onClose}>
          Close
        </button>
      </div>
    </div>
  );
}

function ItemGroup({
  status,
  title,
  description,
  tip,
  empty,
  items,
  onChange,
}: {
  status: Status;
  title: string;
  description: string;
  tip: string;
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
      description={
        <>
          {description} <InfoTip label={`What does ${title} mean?`}>{tip}</InfoTip>
        </>
      }
      actions={items.length ? <CopyButton what={title.toLowerCase()} getText={() => formatItems(items)} /> : null}
    >
      {items.length === 0 ? (
        <p className="text-sm text-slate-700">{empty}</p>
      ) : (
        <ul className="flex flex-col gap-2" data-testid={`group-${status}`}>
          {items.map((item, i) => (
            <li
              key={item.id}
              id={reviewItemId(item.id)}
              tabIndex={-1}
              className="scroll-mt-4 rounded-md border border-slate-200 p-2 focus:outline-2 focus:outline-offset-2 focus:outline-indigo-700"
              data-testid="review-item"
            >
              <EditableRow
                text={item.text}
                itemLabel={`${title.toLowerCase()} item ${i + 1}`}
                after={
                  item.quote ? (
                    <p className="mt-1 text-xs break-words text-slate-700">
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

const reviewItemId = (id: string) => `review-${id}`;

/** What stands between this brief and "Ready to build", each with a jump to the item. */
function Blockers({ blockers }: { blockers: Blocker[] }) {
  if (blockers.length === 0) {
    return (
      <p className="mt-2 text-sm text-emerald-900" data-testid="blockers">
        Nothing is blocking: every key decision is confirmed and nothing is vague.
      </p>
    );
  }
  const missing = blockers.filter((b) => b.kind === "missing").length;
  const unclear = blockers.length - missing;
  return (
    <details className="mt-2 text-sm" data-testid="blockers">
      <summary className="cursor-pointer font-medium text-slate-900">
        What stops it being ready ({missing ? `${missing} missing` : ""}
        {missing && unclear ? ", " : ""}
        {unclear ? `${unclear} unclear` : ""})
      </summary>
      <ul className="mt-2 flex flex-col gap-1">
        {blockers.map((b) => (
          <li key={b.itemId} className="flex flex-wrap items-center gap-2">
            <StatusBadge status={b.kind} />
            <span className="min-w-0 flex-1 break-words text-slate-900">
              <strong>{b.label}</strong> <span className="text-slate-700">· {b.hint}</span>
            </span>
            <button
              type="button"
              className={btn.secondary}
              aria-label={`Show ${b.kind} item: ${b.label}`}
              onClick={() => {
                const el = document.getElementById(reviewItemId(b.itemId));
                if (!el) return;
                const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
                el.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "center" });
                el.focus({ preventScroll: true });
              }}
            >
              Show
            </button>
          </li>
        ))}
      </ul>
    </details>
  );
}

/** What BriefReady does and what happens to your data, in plain words. */
function AboutPrivacy() {
  return (
    <section
      id="about"
      aria-labelledby="about-h"
      className="scroll-mt-4 rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-800 shadow-sm sm:p-5 print:hidden"
    >
      <h2 id="about-h" className="text-lg font-semibold text-slate-900">
        About BriefReady and your privacy
      </h2>
      <div className="mt-3 grid gap-5 md:grid-cols-2">
        <div className="flex flex-col gap-2">
          <h3 className="font-semibold text-slate-900">What it does</h3>
          <p>
            Freelancers and small agencies often get requests like “build a modern website quickly”. BriefReady turns
            them into a clear brief before any work starts, so nobody builds the wrong thing.
          </p>
          <p>
            <strong>AI reads, code decides.</strong> Google&apos;s Gemini reads the request and quotes the client&apos;s
            words. Code then checks every quote word for word, finds vague words and missing decisions, orders the
            questions and builds the brief. Anything the client did not say reads “To be confirmed”.
          </p>
        </div>
        <div className="flex flex-col gap-2">
          <h3 className="font-semibold text-slate-900">Your privacy</h3>
          <ul className="list-disc space-y-1 pl-5">
            <li>No account and no sign-up.</li>
            <li>
              The text you analyse, and any file you upload, is sent to the Google Gemini API only to be read. Nothing
              is stored on our servers.
            </li>
            <li>Your briefs are saved only in this browser. “Delete all my data” in My briefs removes them.</li>
            <li>
              Answer links carry the questions and answers inside the link itself, so no server keeps them. Share them
              only with your client.
            </li>
          </ul>
        </div>
      </div>
    </section>
  );
}
