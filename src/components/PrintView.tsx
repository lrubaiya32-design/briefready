"use client";

import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import { printModel } from "@/lib/printModel";
import { loadJson } from "@/lib/storage";
import { parseSaved, STORAGE_KEYS } from "@/lib/workspace";
import { PrintBrief } from "./PrintBrief";
import { btn } from "./ui";

const noopSubscribe = () => () => {};

/** The print view (/print): the open brief, laid out for paper or "Save as PDF". */
export default function PrintView() {
  const hydrated = useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );
  return <View key={hydrated ? "client" : "server"} restore={hydrated} />;
}

function View({ restore }: { restore: boolean }) {
  // Read once, on the client only (the server has no access to this browser's storage).
  const [ws] = useState(() => (restore ? (loadJson(STORAGE_KEYS.current, parseSaved)?.workspace ?? null) : null));
  return (
    <div className="flex flex-col gap-4 py-6 print:py-0" data-ready={restore ? "true" : "false"}>
      <div className="mx-auto flex w-full max-w-3xl flex-wrap items-center justify-between gap-2 px-4 print:hidden">
        <Link href="/" className={btn.secondary}>
          ← Back to BriefReady
        </Link>
        {ws ? (
          <div className="flex flex-col items-end gap-1">
            <button type="button" className={btn.primary} onClick={() => window.print()} aria-describedby="pdf-hint">
              Download PDF
            </button>
            <span id="pdf-hint" className="text-xs text-slate-700">
              Opens the print window: choose “Save as PDF”.
            </span>
          </div>
        ) : null}
      </div>
      {!restore ? null : ws ? (
        <div className="mx-4 rounded-xl border border-slate-200 shadow-sm sm:mx-auto sm:w-full sm:max-w-3xl print:mx-0 print:border-0 print:shadow-none">
          <PrintBrief model={printModel(ws)} />
        </div>
      ) : (
        <div className="mx-auto max-w-3xl px-4">
          <h1 className="text-2xl font-bold">No brief to print</h1>
          <p className="mt-2 text-slate-800">
            Open or analyse a brief on the main page first. Briefs are kept only in this browser.
          </p>
        </div>
      )}
    </div>
  );
}
