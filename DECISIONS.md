# Decisions

Choices made while building BriefReady without being able to ask. Each one says what was decided and why.

## Inputs and scope

1. **No PDF was in the folder.** The prompt says the full plan is in a PDF, but only `BriefReady-build-prompt.md` was there (no PDF anywhere under `c:\dev`). The app was built from the prompt alone, which the prompt says wins in any case.
2. **Project location.** The app is in `c:\dev\briefready`, the folder holding the build prompt. The prompt file stays in the repo for reference.

## Stack and setup

3. **Next.js 16.5 / React 19.3 / Tailwind 4.3**, the versions `create-next-app@latest` produced. Tailwind runs through the `@tailwindcss/turbopack` loader that the scaffold set up (there is no PostCSS config).
4. **Scaffold install stalled**, so the scaffold's config files (`tsconfig.json`, `eslint.config.mjs`, `.gitignore`) were copied over and dependencies installed with a hand-written `package.json`.
5. **Removed `cacheComponents` and `partialPrefetching`** from the scaffold's `next.config.ts`. The app needs one dynamic page and one API route, and those experimental modes add rules that do nothing for it. The page calls `await connection()` so the env (key set or not) is read at request time.
6. **System fonts instead of `next/font/google`**, so builds do not need to download fonts (faster, works offline, no third-party request).
7. **Security headers** (`nosniff`, `X-Frame-Options: DENY`, referrer and permissions policies) and `poweredByHeader: false` in `next.config.ts`.
8. **`BRIEFREADY_FORCE_MOCK=1`** env flag forces mock mode even if a key exists in `.env.local`. The Playwright run uses it so the e2e test never calls Gemini, even on a machine that has a key.
9. **Zod, `@google/genai`, Vitest and Playwright** are installed at their latest versions (pinned by `package-lock.json`).

## Pipeline ("AI reads, code decides")

10. **Topics and priority.** The 9 key decisions from the spec, in this fixed question order: deadline, definition of done, type of deliverable, pages/screens, main features, who provides content, target audience, design/branding, platform/tech. **Budget** and **other** are extra topics: shown when confirmed, asked about only when a vague word points at them (e.g. "cheap"), and never counted as Missing, since the spec's checklist does not include them.
11. **The AI's `kind` is only a hint.** Code decides which key decision a confirmed item covers (`src/lib/classify.ts`): keyword rules on the *verified quote* win (e.g. a quote containing "$500" is budget, "WordPress" is platform). The AI kind is used when no rule matches, and always for deliverables and features (so "a logo" as the thing being built stays a deliverable).
12. **Quote check details** (`src/lib/quoteCheck.ts`):
    - Normalising: lower-case, curly quotes and dashes made plain, whitespace runs collapsed.
    - Wrapping quote marks and trailing `.,;:!?` on the AI's quote are ignored. Nothing else is fuzzy: the remaining text must be an exact substring.
    - The quote shown to the user is cut from the **original** request, never the model's copy.
    - Rejected as well: quotes under 2 letters/digits, duplicates, and **vague-only quotes** (e.g. "quickly", "make it modern") that say nothing once vague and filler words are removed. So "quickly" can never become a Confirmed deadline.
13. **Unclear items come only from the vague-word list**, never from the AI. Each phrase is reported once (first occurrence); "user-friendly" and "user friendly" count as the same phrase; the longer phrase wins on overlap ("as soon as possible" beats "soon"). Each vague word is tied to a topic (quickly → deadline, modern → design, simple → features, cheap → budget) so its question lands in the right priority slot. Matching is whole-word only ("breakfast" does not flag "fast").
14. **Unclear does not count as covered.** "quickly" is Unclear *and* the deadline is still Missing.
15. **One question per topic, not per item.** When an Unclear and a Missing item share a topic (e.g. "quickly" + missing deadline) they share one question that quotes the vague word, so the client is never asked the same thing twice. The question lists the item ids it covers.
16. **Code owns the question list.** Code decides which questions exist (one per Unclear/Missing topic) and their order. Gemini only writes the wording for the known slot ids. Unknown ids are dropped, and any slot the AI skipped gets a fixed template question.
17. **Brief values are the verified quotes themselves** (e.g. "Type of deliverable: website"), not AI paraphrases, so the brief contains only the client's words. The AI's short label is shown next to each Confirmed item, with the quote underneath.
18. **Mock mode** (`src/lib/mock.ts`) is a deterministic keyword extractor plus the template questions. It covers common deliverables, pages, features, dates, platforms, budgets and "we will provide…" sentences. It is meant for demos and tests, not as a replacement for the AI.
19. **Prompt injection.** Both prompts tell Gemini the request is untrusted data, and the request sits between markers. Whatever the model says, it cannot create a Confirmed item without a real quote, a Missing item, or a question for a confirmed topic.

## API and security

20. **Rate limit: 10 analyses per minute per IP**, in memory (sliding window). On Vercel each warm serverless instance keeps its own counter, so this is a soft limit. That is fine for this project, and a shared store (e.g. Upstash) would be the upgrade.
    The client IP is the first `x-forwarded-for` entry, which Vercel sets itself. On a host that passes client headers through unchanged, it could be spoofed. Behind Vercel that is not a concern.
21. **Error codes:** 400 bad input, 413 too long, 429 rate limited (ours or Gemini's, with `Retry-After`), 502 AI output invalid after one retry or AI key not valid, 503 AI call failed. Every AI error response also carries `detail`: Gemini's own error text with the API key redacted, shown in the UI after the friendly message. The server log (`console.error`, visible in Vercel Logs) records kind, HTTP status, model and message for every failed attempt, also redacted.
22. **Retry once applies to invalid output** (bad JSON or schema mismatch). API errors have their own handling (see 36-41).
23. **Gemini settings:** `responseMimeType: application/json` with a `responseSchema`, `temperature: 0`.
24. **The final analysis is validated with Zod too**, on the server before sending and in the browser after receiving.

## UI

25. **One page.** Order: header, demo banner, privacy note, request box and samples, then review (original request left, Confirmed/Unclear/Missing right), questions, brief and checklist, export, reply loop, previous versions.
26. **Status never relies on colour alone.** Each badge has an icon and a word. Highlights use solid (confirmed) vs dashed (unclear) underlines plus an icon, and there is hidden text for screen readers.
27. **Editing:** each item's text can be edited (Ctrl/Cmd+Enter saves, Esc cancels) or removed. The quote under a Confirmed/Unclear item is not editable, so the evidence stays the client's words. Questions and checklist items can also be added.
28. **Checklist** = the 9 key decisions. Confirmed ones start ticked with their quote, the rest read "To be confirmed". The user can tick, edit, remove and add.
29. **Saving:** the current input and edited workspace are saved to localStorage on every change and restored on reload. Previous versions (max 10) are kept when a new analysis or a reply update replaces the current one. Every storage call is in try/catch and validated with Zod on load.

## Stretch goals (all done)

30. **Reply loop:** the client's reply is added under the original request ("Client reply:") and the whole text is analysed again, so new answers become Confirmed with quotes from the reply. The combined text must still fit in 5,000 characters. The previous version is kept.
31. **Readiness** (`src/lib/readiness.ts`): *Ready to build* = nothing missing and nothing unclear; *Almost ready* = at most 2 key decisions missing; *Needs client answers* = at least 3 confirmed; otherwise *Not ready to build*. It uses the current (edited) Missing/Unclear lists, so removing an item the user decided is irrelevant counts.
32. **Export:** Markdown download (brief, checklist, questions, all three review groups, original request). PDF through the browser's "Print / save as PDF", with a print stylesheet that hides the controls. No PDF library was added.

## Testing

33. **Unit tests** cover normalising, the quote check (including hallucinated quotes for every sample request), vague words, the gap check, question priority and merging, the brief/checklist builders, topic rules, Zod schemas, the retry logic, the rate limiter, readiness, export and the reply loop. There are 10 sample requests in `tests/fixtures/requests.ts`.
34. **AI mode is tested with a mocked Gemini SDK** (`tests/unit/gemini.test.ts`): JSON output config, model from env, hallucinated and vague-only quotes rejected, one retry, 502/503 errors without leaks, and the retry / model fallback / timeout / error-message paths (`tests/unit/aiCall.test.ts` tests the logic directly). No test calls the real API, so tests stay free, fast and keyless.
35. **The e2e test** builds the app and runs `next start` in forced mock mode on port 3123. It checks the example request end to end (review groups, highlights, edit, copy questions via the real clipboard, localStorage restore, no console errors) the 5,000-character limit on client and server, and a 375px phone screen (no sideways scrolling, request and review stacked).

## Gemini errors (fix of 6 Dec 2026, made without the owner)

The bug "The AI service could not be reached" had three causes, found with a standalone probe (`scripts/test-gemini.mjs`, git-ignored) and the dev server log. The `AQ.` key is valid and works with every model.
- Gemini returned **503 "This model is currently experiencing high demand"**. The old code sent every API error to the same generic message and never retried.
- **`gemini-3.8-flash` is very slow under load**: 50s for a one-word answer, and 48-95s for a whole analysis, while `gemini-3.6-flash` took 4s and `gemini-3.5-flash-lite` took 1s.
- The old default model `gemini-2.5-flash` returns **404 "no longer available to new users"**, so any environment without `GEMINI_MODEL` failed.

36. **Default model `gemini-3.8-flash`** everywhere (code, `.env.example`, README), as the owner asked.
37. **Fallback chain** `GEMINI_MODEL` → `gemini-3.6-flash` → `gemini-3.5-flash-lite` (`src/lib/aiCall.ts`). The chain moves to the next model on 429, 503, 404, a 403 about the model, and timeouts. The owner listed 404/403/429. 503 and timeouts were added because they are the errors actually seen. `gemini-3.1-flash-lite` was left out, because three models already cover a long time budget.
38. **One retry with a 1.5s backoff on 429/503**, on the same model, before falling back. It does not wait for Gemini's full `retryDelay`, because the next model is a faster way out.
39. **30s timeout per attempt** (an `AbortSignal` passed to the SDK, plus a race so a hung call cannot block). 30s is about 3x a normal fast-model answer. It is shorter than the slowest `gemini-3.8-flash` answers, so on a slow day the app falls back instead of waiting a minute or more.
40. **Cooldown:** a model that failed with a fallback-worthy error is skipped for 60s (per server instance), so the second Gemini call of the same analysis, and the next requests, do not wait for it again. After 60s it is tried first again.
41. **User messages** (exact texts from the owner): rate limit → "Too many requests right now. Please wait a minute and try again."; bad key (401, or 400/403 mentioning the API key) → "The AI key is not valid. Check GEMINI_API_KEY." and no fallback (the same key would fail everywhere); anything else → the existing "could not be reached" message. If any model was rate limited, the user sees the rate-limit message.
42. **`maxDuration = 300`** on the API route instead of the suggested 60. A full analysis was measured at 82-95s before the fallback existed, and the worst case with timeouts and fallbacks is longer than 60s. A deploy with 300 was confirmed to succeed on this Vercel project (Fluid compute).
43. **Loading text** changed from "a few seconds" to "usually 10-30 seconds, sometimes up to a minute", to match measured times.
44. **`@google/genai` 3.7.0** is already the latest version, so it was not upgraded.
45. **Flaky test start, seen twice:** right after editing source files, the first `vitest run` failed in every file with "Cannot read properties of undefined (reading 'config')". It passed on every rerun and could not be reproduced (cold cache, warm cache, edited sources). No test was changed for it. If it shows up again, run the tests a second time.
