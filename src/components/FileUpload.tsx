"use client";

import { useId, useImperativeHandle, useRef, useState, type Ref } from "react";
import { ApiError, requestFileText } from "@/lib/apiClient";
import {
  ACCEPT_ATTR,
  checkFile,
  decodeTextFile,
  FILE_MESSAGES,
  parseEml,
  tidyFileText,
} from "@/lib/files";
import { MAX_INPUT_CHARS } from "@/lib/schemas";
import { btn, WarningIcon } from "./ui";

type State =
  | { kind: "idle" }
  | { kind: "reading"; name: string }
  | { kind: "review"; name: string; text: string }
  | { kind: "error"; message: string; detail?: string };

/** Read a .txt or .eml file in the browser. */
async function readLocally(file: File, kind: "text" | "email"): Promise<string> {
  const text = decodeTextFile(new Uint8Array(await file.arrayBuffer()));
  if (text === null) throw new ApiError(FILE_MESSAGES.binaryText, "binary");
  const out = tidyFileText(kind === "email" ? parseEml(text) : text);
  if (!out) throw new ApiError(FILE_MESSAGES.noText, "no_text");
  return out;
}

/** Pick, drop or paste a file; check the text we read; then use it as the request. */
export interface FileUploadHandle {
  /** Read a file (e.g. an image pasted into the request box). */
  read: (file: File) => void;
}

export function FileUpload({
  ref,
  disabled,
  onUse,
}: {
  ref?: Ref<FileUploadHandle>;
  disabled: boolean;
  /** Called with the checked text when the user confirms it. */
  onUse: (text: string) => void;
}) {
  const [state, setState] = useState<State>({ kind: "idle" });
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const reviewRef = useRef<HTMLTextAreaElement>(null);
  const busy = useRef(false);
  const id = useId();

  async function handle(file: File) {
    if (busy.current || disabled) return;
    const check = checkFile(file);
    if (!check.ok) {
      setState({ kind: "error", message: check.message });
      return;
    }
    busy.current = true;
    setState({ kind: "reading", name: file.name || "pasted image" });
    try {
      const text =
        check.kind === "text" || check.kind === "email"
          ? await readLocally(file, check.kind)
          : await requestFileText(file);
      setState({ kind: "review", name: file.name || "pasted image", text });
      requestAnimationFrame(() => reviewRef.current?.focus());
    } catch (err) {
      setState({
        kind: "error",
        message: err instanceof Error ? err.message : FILE_MESSAGES.failed,
        detail: err instanceof ApiError ? err.detail : undefined,
      });
    } finally {
      busy.current = false;
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  useImperativeHandle(ref, () => ({ read: (file) => void handle(file) }));

  const reviewTooLong = state.kind === "review" && state.text.length > MAX_INPUT_CHARS;

  return (
    <div className="flex flex-col gap-2">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          const f = e.dataTransfer.files?.[0];
          if (f) void handle(f);
        }}
        data-testid="drop-zone"
        className={`flex flex-col items-start gap-2 rounded-lg border-2 border-dashed p-3 text-sm sm:flex-row sm:items-center ${
          dragging ? "border-indigo-700 bg-indigo-50" : "border-slate-400 bg-white"
        }`}
      >
        <input
          ref={inputRef}
          id={id}
          type="file"
          accept={ACCEPT_ATTR}
          className="sr-only"
          disabled={disabled || state.kind === "reading"}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void handle(f);
          }}
        />
        <label
          htmlFor={id}
          className={`${btn.secondary} cursor-pointer ${disabled || state.kind === "reading" ? "pointer-events-none opacity-60" : ""}`}
        >
          Upload a file
        </label>
        <span className="text-slate-700">
          or drop it here, or paste a screenshot into the box above. Screenshots (PNG, JPG, WebP), PDF, .txt or
          .eml email, up to 4 MB.
        </span>
      </div>

      <div aria-live="polite">
        {state.kind === "reading" ? (
          <p role="status" className="flex items-center gap-2 text-sm text-slate-800">
            <span
              aria-hidden="true"
              className="h-4 w-4 animate-spin rounded-full border-2 border-indigo-700 border-t-transparent"
            />
            Reading “{state.name}”… this can take up to a minute.
          </p>
        ) : null}
      </div>

      {state.kind === "error" ? (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-md border border-rose-300 bg-rose-50 px-3 py-2 text-sm text-rose-900"
        >
          <WarningIcon className="mt-0.5 h-4 w-4 shrink-0" />
          <div className="flex flex-col gap-1">
            <span>
              <strong>Could not read the file:</strong> {state.message}
            </span>
            {state.detail ? (
              <details>
                <summary className="cursor-pointer">Details</summary>
                <span className="break-words">{state.detail}</span>
              </details>
            ) : null}
          </div>
        </div>
      ) : null}

      {state.kind === "review" ? (
        <div className="flex flex-col gap-2 rounded-lg border border-indigo-300 bg-indigo-50 p-3" data-testid="file-review">
          <label htmlFor={`${id}-review`} className="text-sm font-semibold text-slate-900">
            Text we read from your file — check it
          </label>
          <p id={`${id}-hint`} className="text-xs text-slate-700">
            From “{state.name}”. Fix any mistakes before you use it: the brief is built only from this text.
          </p>
          <textarea
            ref={reviewRef}
            id={`${id}-review`}
            value={state.text}
            onChange={(e) => setState({ ...state, text: e.target.value })}
            rows={8}
            aria-describedby={`${id}-hint`}
            className="w-full rounded-lg border border-slate-400 bg-white p-3 text-base text-slate-900 focus-visible:outline-2 focus-visible:outline-indigo-700"
          />
          {reviewTooLong ? (
            <p className="text-xs font-semibold text-rose-800">
              This is {state.text.length} characters; the limit is {MAX_INPUT_CHARS}. Remove the parts that are not
              about the project (signatures, older messages) before you continue.
            </p>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className={btn.primary}
              disabled={disabled || !state.text.trim() || reviewTooLong}
              onClick={() => {
                onUse(state.text);
                setState({ kind: "idle" });
              }}
            >
              Use this text and analyse
            </button>
            <button type="button" className={btn.secondary} onClick={() => setState({ kind: "idle" })}>
              Cancel
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
