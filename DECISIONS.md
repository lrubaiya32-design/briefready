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

## Round 3 (13 Dec 2026, made without the owner)

The owner was not available. Each choice below was made on the most reasonable reading of the Round 3 prompt.

### Client answer link
46. **Everything travels in the URL fragment** (`/answer#q=…` and `/#a=…`). Browsers never send the fragment to a server, so nothing is stored or logged anywhere. JSON is compressed with `lz-string` (`compressToEncodedURIComponent`, URL-safe).
47. **Checksum (FNV-1a) inside the link** detects links that were cut short or edited by hand. It is not a security feature: anyone can make a link. That is fine, because answers only become Confirmed items quoting the client's words, and the freelancer sees them before adding. Zod checks the shape. Errors are friendly: broken, edited, wrong kind of link, or made by a newer version.
48. **Short keys in the payload** (`t`, `l`, `qs`…) keep links short. A typical link with 8 questions is about 1,500–2,500 characters.
49. **Link length:** above 4,000 characters the app warns that some apps cut long links. Above 30,000 it offers only the text version. Both thresholds are well under what browsers accept, and the warning targets chat apps and SMS.
50. **Answers are capped at 1,000 characters each** (the textarea has `maxLength`, and the decoder cuts too). Blank answers count as "I don't know yet".
51. **Importing needs one click** ("Add answers to the brief"). Opening the link shows the answers first. This lets the freelancer check what comes in and avoids changing a brief behind their back. Then the hash is removed from the address bar (`history.replaceState`), so a refresh or Back does not offer them again.
52. **Import is code-only (no AI call):** each answer becomes a Confirmed item for the topic of the question it answers, quoting the client's words. The answers are added under the request as "Client answers (from the answer link):" so the quote check still finds every quote in the text. An answer that is itself vague ("soon") is not confirmed, and the question stays open.
53. **An answered topic is no longer Unclear:** once the client gives a date, "quickly" is settled. This only applies to topics answered through the link.
54. **Duplicates:** each set of answers is identified by link id + send time. Opening the same link again changes nothing ("already added"). A new send with the same answer for the same topic is also skipped.
55. **Matching answers to the right brief:** the link id is stored with the brief. If the answers belong to an earlier version saved in this browser, the app offers to open that one. If they belong to no saved brief, it warns and offers "Add to the open brief anyway" plus a text copy. If no brief is open at all, it explains and offers the text copy.
56. **The answer page speaks the language of the questions** (English, Hindi or Bengali labels) and uses no technical words. The client's draft answers are saved on their device per link, so a refresh loses nothing. The page is `noindex`.
57. **The questions in the link are always the current ones:** the link is rebuilt from the edited questions each time it is shown, with the same id.

### Project types and languages
58. **Five types:** website, app, design, content, other. Website and other use the original 9 key decisions, so earlier behaviour and tests are unchanged. App: platforms, login, offline use, app store. Design: file formats, revisions, source files, brand assets. Content: number of pieces, length, tone, SEO. Deadline and definition of done are in every type.
59. **Code decides the type** from weighted keywords in English, Hindi and Bengali (`src/lib/projectType.ts`). The AI's guess is used only when no keyword matches, or to break a tie. "Web app" counts towards app, not website. The source is shown ("Detected from the words: “logo”", "Chosen by you").
60. **Changing the type re-checks at once in the browser** (`rederive`, no AI call). The previous version is kept under "Previous versions". Edits to review items are not carried over to the new type: the archived version still has them.
61. **Language is detected by code** from Devanagari/Bengali letters and a list of Hinglish words (2+ strong words). Hinglish counts as Hindi for the questions.
62. **Questions are written in the request's language by default.** The switch (English / हिन्दी / বাংলা) rewrites them from templates at once, without the AI. In AI mode the next update asks Gemini to write in the chosen language. Switching language replaces manual edits to questions (the screen says so).
63. **UI labels stay in English** (as asked). Item labels ("Budget: ₹20,000") stay in English, while quotes stay in the original script.
64. **Quote check for Indic text:** text is stored as NFC. Matching works per character in NFD with lower-casing, skips zero-width joiners and soft hyphens, maps । and ॥ to ".", and treats Devanagari and Bengali digits as digits. Word boundaries use Unicode letter and mark classes, because JavaScript's `\b` only knows ASCII.
65. **Fonts:** a system font stack with Indic fallbacks (Nirmala UI on Windows, Noto Sans Devanagari/Bengali on Android and Linux, Kohinoor on Apple). No web font is downloaded, which keeps the page light. Rendering was checked in Chromium screenshots.

### File upload
66. **.txt and .eml are read in the browser** (no upload). The .eml reader handles headers, multipart, quoted-printable, base64 and encoded subjects, and takes the plain-text part (or HTML turned into text). Attachments are skipped.
67. **Screenshots and PDFs go to `/api/read-file`** as multipart. The limit is 4 MB (Vercel accepts request bodies up to 4.5 MB). The type is checked by its first bytes as well as its name. A password-protected PDF is detected by its `/Encrypt` entry and refused with a clear message.
68. **Gemini transcribes the file** and returns `ok`, `no_text` or `unreadable`, so blurry or empty images get a specific message. Each attempt has a 60s timeout, with the same retry and fallback as analysis. The file is not stored.
69. **The user must check the text** in the box "Text we read from your file — check it" before anything is analysed. The text is capped at 20,000 characters for review. Analysis still needs 5,000 or fewer, and the box says so.
70. **Demo mode cannot read images or PDFs**, and says so. To test the upload flow without a key, the e2e fixture is a real screenshot with its text stored in a PNG `tEXt` chunk, which demo mode reads (`scripts/make-fixtures.mjs`).
71. **Separate rate limit for files:** 6 per minute per IP. `BRIEFREADY_RATE_LIMIT_PER_MIN` overrides both limits (the e2e tests set it to 1000).

### Reliability and usability
72. **One request at a time:** a ref guard plus a disabled button, so a double click sends one request.
73. **Refresh mid-analysis:** a "pending" marker is kept while a request runs. After a refresh the app says the analysis did not finish and offers "Run it again". It does not re-run automatically, which could repeat a paid call.
74. **The browser gives up after 150s** (the server can try several models). Offline is detected before sending and after a failure. Every failed analysis has a "Try again" button. Technical detail is folded under "Details".
75. **Corrupted saved data** is detected and replaced, and a note says the app started fresh.
76. **Inputs are read-only until the page is ready** (a fraction of a second after load), so text typed during loading is not lost when the saved state is restored.
77. **Elapsed seconds** are shown while waiting, with "this can take up to a minute".
78. **"How it works" (3 steps)** is shown on the first screen until a brief exists. Two Indic samples and a design sample were added.

### Testing
79. **Vitest start-up flake (item 45), better understood but not solved:** for up to about a minute after a test file is created or changed, Vitest on this Windows machine can fail every suite in that run with "reading 'config'" / "failed to find the current suite" before any test code runs. It then clears by itself without any change, and the same files pass on every later run. Seen with both the forks and threads pools. Turning off the on-disk module cache (`fsModuleCache: false`) and using `pool: "threads"` made it rarer but did not remove it. It never involves a real test failure, so no test was changed. If it happens: wait a moment and run `npm test` again.
80. **The Playwright expect timeout was raised to 15s:** the first analyses on a cold server, with several workers in parallel, sometimes took more than 5s.

## Polish for final judging (branch `polish`)

### My briefs
81. **Every analysed brief is saved in this browser** under `briefready:v1:briefs` (at most 40, newest first). There are no accounts and no database, and nothing goes to our server. The open brief's latest state is merged into the list as it changes, so the list never lags behind.
82. **Each brief has an id, a name, and created/changed dates.** Briefs saved before this version have no id; they get one when they load, so old data still opens.
83. **"Analyse" on an open brief updates that brief** (the old result is kept under "Previous versions"). "Start a new brief" starts a new one, and the old brief stays in My briefs. Previous versions are shown only for the open brief; old versions without an id are always shown.
84. **The automatic name** is the first meaningful line of the request, skipping greetings such as "Hi there,". The confirmed deliverable ("website") was too vague to tell briefs apart. The client-link project name now defaults to this name.
85. **Duplicate does not copy the answer link,** so answers sent back match exactly one brief. Delete asks first ("Yes, delete" / "Keep it"); deleting the open brief closes it and removes its versions.
86. **Broken entries are skipped one by one,** with a note, instead of the whole list being lost. If the browser's storage is full, a red notice says the latest changes are not saved and suggests deleting old briefs. This uses a small save-status store, so no React state is set inside an effect.
87. **"Delete all my data"** removes every `briefready:*` key: briefs, versions, the open brief, the pending marker and client answer drafts. Keys of other sites are left alone. Empty state is never written back, so nothing is left behind.
88. **Sample (demo) results are not saved** in My briefs.

### Try a demo
89. **The demo results are real AI output,** made once with `scripts/make-demo.mjs` against a local server with the key, and bundled as JSON. "Try a demo" shows them at once, with no API call, no key and no waiting, so judges see a full result even if Gemini is slow or over quota. A unit test checks the promises in the bundled data: every Confirmed quote is found in the request, unknowns read "To be confirmed", and the questions are in the request's language.
90. **Four samples:** an English client email, a Hindi message, a Bengali message, and a chat screenshot (shown next to the text read from it). "Try a demo" opens the English one; the sample banner offers the others and "Paste your own request".
91. **Samples are clearly labelled** "Sample result — paste your own request to analyse it live" and are not saved in My briefs. Analysing your own text replaces the sample with a live result.
92. **The data loads on demand** (a separate chunk of about 30 KB), so the first page load stays light.

### Found while making the demo
93. **Garbled AI text guard:** once, the question writer returned Bengali as UTF-8 bytes read as Latin-1 ("à¦ª…"), with a few bytes lost. Code now repairs strings that decode cleanly, at the AI boundary (`textRepair.ts`, used by `parseAiJson`). A question that is still garbled is replaced by the template question, and a garbled item label by its verified quote. Garbled text is never shown.
94. **Focus after an update now waits for the render:** moving focus to "Review" with `requestAnimationFrame` after an `await` could run before React rendered the update, so focus was sometimes lost. Focus requests now run in an effect after the commit.

### Better waiting
95. **The progress steps are real:** the server streams one JSON line per step as it starts (Reading the request → Checking every quote → Finding gaps → Writing questions), then the result. This happens only when the page asks for it (`Accept: application/x-ndjson`); other clients still get the plain JSON answer, so the API contract and its tests are unchanged. Bad input, rate limits and too-long text are still plain JSON errors with their status codes. Measured on a local server with the key: "Reading" at 0.4s, the next three at 18s (when the AI finished reading), the result at 27s.
96. **Cancel aborts the request** in the browser. The server sees the stream closed and skips the next AI call. The page says "Cancelled. Nothing was changed.", the open brief is untouched, and no "did not finish" note appears after a refresh.
97. **Never a spinner forever:** the browser still gives up after 150s. A stream that closes without a result is an error with "Try again". After 60s the page says the AI is busy and that waiting or cancelling are both fine. The text says "This can take up to a minute" from the start.

### PDF and print view
98. **"Download PDF" uses the browser's own print window** ("Save as PDF"), with print CSS. No PDF library and no server: the browser's fonts render Hindi and Bengali correctly, which most JavaScript PDF libraries cannot do without bundling large fonts. The e2e test makes real PDFs in Chromium (English and Hindi).
99. **Only the clean brief is printed:** the app is hidden on paper, and a separate print layout shows the title, date, type, readiness, the brief, Confirmed items with the client's words, "To be confirmed" items (each missing decision and each vague word), the open questions, and the checklist as ☐/☑.
100. **Print view at `/print`:** the same layout on screen, for the open brief, with "Download PDF" and "Back to BriefReady". It reads the brief from this browser only and is kept out of search engines. With no brief open it says so.

### Copy for WhatsApp / email
101. **Fixed, polite templates (no AI)** in English, Hindi and Bengali, in the language the questions are written in. WhatsApp: greeting, numbered questions, the answer link if one was made, thanks. Email: a subject line, greeting, a short reason, numbered questions, the link (or "simply reply to this email"), and a sign-off without a name, which the user adds.
102. **The project is named only if the user typed a name** (the client-link project name or the brief's name). Otherwise the message says "your project", so it never quotes a long first line back to the client by accident.

### What changed
103. **Computed by code** (`diff.ts`) when client answers are added (from an answer link) or the brief is updated from a pasted reply. It lists what is now Confirmed (with the client's words, and whether it was Missing, Unclear or new), new or reworded questions, how many questions are no longer needed, and readiness before → after. When a decision was both Missing and Unclear (e.g. a deadline said only as "quickly"), it is shown as "was Missing", because that is what counts for readiness.
104. **Stored with the brief,** so it survives a refresh and is kept in versions. "Hide" removes it. A broken stored summary is dropped rather than breaking the brief.

### Testing
105. **E2e warm-up:** the first page loads on a cold `next start` sometimes took more than the 15s wait when the machine was busy, so the first test of a worker failed now and then. A Playwright global setup now loads the page, a demo, `/answer` and `/print`, and runs one analysis before the tests start. Timeouts were not raised.

### First-run guidance and readiness explained
106. **"How it works" has 4 steps:** Paste or upload → Review → Ask your client → Ready brief. It is shown until the first brief exists. Below the input, a dashed placeholder says what the review will show and points to "Try a demo".
107. **Tooltips** ("?" buttons) explain Confirmed, Unclear, Missing and readiness. They open on hover, on keyboard focus or on tap, close with Escape, and are also the button's accessible description, so screen readers hear them. Colour is never the only signal: every status has a text label and an icon.
108. **Readiness explained:** under the readiness meter, "What stops it being ready" lists every missing decision and every vague word. Each has a "Show" button that scrolls to the item and focuses it (no smooth scroll if the user prefers reduced motion). When nothing blocks, it says so. These two features were built together because they share the readiness panel, so they are one commit.

### Polish pass
109. **Logo:** a simple mark (a brief with a check) in the header and as the favicon (`src/app/icon.svg`, plus `apple-icon.png`). The old default `favicon.ico` was removed.
110. **Social preview:** a static 1200×630 Open Graph/Twitter image rendered from HTML by `scripts/make-og.mjs`, with alt text, a description, and `metadataBase` set to the production address (Vercel's `VERCEL_PROJECT_PRODUCTION_URL` when present). The client answer page has its own preview text ("Questions about your project"), so clients are not shown a pitch for a freelancer tool.
111. **Footer and About:** Team Starver, a link to the source on GitHub, "Built with Gemini", a privacy line, and an "About BriefReady and your privacy" section that explains "AI reads, code decides" and exactly what is sent where. A "My briefs (N)" link in the header jumps to the list.
112. **Clean-up:** removed three unused functions (`isLang`, `isProjectType`, `hasVagueWord`). There are no browser console calls; the server logs only failed AI calls (with the key removed) for Vercel Logs. The "Demo mode: no AI key set" note stays, because it tells users why results are simpler.

### Accessibility and performance
113. **axe (WCAG 2.1 A/AA and best practices) runs in the e2e tests** on the start page, the results (English and Hindi, with the blocker list and answer link open), the print view and the client answer page. There are no violations. The `@axe-core/playwright` dev dependency is free and open source.
114. **Keyboard and phone checks in e2e:** the skip link comes first; the whole journey works by keyboard; every focusable element shows a focus outline; the journey at 360px has no sideways scrolling; every visible button and link is at least 24×24 px (WCAG 2.2 target size). The footer links were made 24px tall for this.
115. **First load no longer builds the page twice:** the app used to remount after hydration so it could read saved state without a hydration mismatch. Now it remounts only when there is saved BriefReady data or an answer link in the address bar. A first visit just becomes ready in place. Measured locally, total blocking time fell from about 1,250ms to about 900–1,000ms.

### Final checks
116. **Performance target (90+ on mobile) not fully reached for the main page.** Lighthouse locally gives Accessibility 100 and Best Practices 100 on every page, but Performance is about 72–75 for `/` and 81–83 for `/answer` under simulated slow 4G. An empty Next.js page scores only 86–87 on the same machine, so most of the gap is the framework's own JavaScript. Splitting the results code further (lazy-loading Zod and the review screen) could help, but it touches restore and hydration, which are the riskiest parts of the app, so it is on the roadmap rather than rushed in. The scores are reported honestly in TESTING.md. On the live Vercel site the mobile scores are better (84 for `/`, 91 for `/answer`; desktop 100), but the main page is still under 90 on mobile.
117. **Vercel previews could not be tested from the terminal:** preview deployments are behind Vercel's login (deployment protection). Production is public, so the live checks were run on production after the merge. VERCEL_TODO.md explains the optional setting.
118. **"Online store" in Hindi and Bengali now counts as a website request** (ऑनलाइन स्टोर/दुकान, ई-कॉमर्स, অনলাইন দোকান, ই-কমার্স, "online dukaan"). Found during the real-key check, when a Hindi online-shop request was typed as "other". Unit tests added.
119. **`scripts/live-check.mjs`** drives the real page (demo, English, Hindi and Bengali analyses, a screenshot, WhatsApp copy, print and `/answer`) against any address, so the live site is checked the way a user would use it. It never reads or prints the key.
120. **What changed hides the quote when the item's text already is the quote,** so the same words are not shown twice.
