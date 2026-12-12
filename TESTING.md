# Testing BriefReady

No test needs an API key. The unit tests mock the Gemini SDK, and the end-to-end tests run the production build in forced demo mode (`BRIEFREADY_FORCE_MOCK=1`).

```bash
npm run lint          # ESLint
npm run typecheck     # TypeScript, strict
npm test              # Vitest unit tests
npm run build         # production build
npm run test:e2e      # Playwright (first time: npx playwright install chromium)
```

## Latest results (13 Dec 2026, final polish, Windows 11, Node 24.22.1)

| Check | Result |
| --- | --- |
| Lint | 0 problems |
| Type-check | 0 errors |
| Unit tests | **229 passed** in 21 files (Round 3: 183 in 14) |
| Build | OK (`/`, `/answer`, `/print`, `/api/analyse`, `/api/read-file`, icons and social images) |
| End-to-end | **25 passed** (Round 3: 12), including axe accessibility checks; also 57/57 with `--repeat-each=3` |
| Accessibility (axe, WCAG 2.1 AA) | **0 violations** on `/`, results (English and Hindi), `/print`, `/answer` |
| Lighthouse (mobile), see below | Accessibility **100**, Best Practices **100** on `/` and `/answer`; Performance 72–77 on `/`, 81–85 on `/answer` on this machine |
| Real Gemini, local UI check | English, Hindi, Bengali and one screenshot: all passed (below) |
| Real Gemini, live site | See "Live site" below |

Earlier (Round 3) results for the real Gemini path are kept further down.

## Added in the final polish

### Unit tests

| File | Tests | What it covers |
| --- | --- | --- |
| `briefs.test.ts` | 11 | My briefs: add, replace, newest first, cap of 40; rename (empty name → automatic title); duplicate without the answer link; delete; search by name, request words (incl. Bengali) and type; broken entries skipped one by one; old saved data gets an id; automatic names skip greetings; "Delete all my data" removes only BriefReady keys |
| `demo.test.ts` | 3 | The bundled demo loads (English, Hindi, Bengali, screenshot), is real AI output, and keeps the promises: every Confirmed quote is in the request, unknowns read "To be confirmed", questions in the request's language, no garbled text |
| `progress.test.ts` | 9 | The pipeline reports its real steps in order; a cancelled analysis makes no second AI call; the browser reads the progress stream even when lines are split across chunks; error events, cut connections and garbage become clear errors; Cancel aborts with "Cancelled. Nothing was changed."; `/api/analyse` streams steps then the result, sends an AI failure as an error event without the key, and still answers bad input with plain JSON and the right status |
| `printModel.test.ts` | 3 | PDF/print content: title, date, type, readiness, Confirmed with quotes, "To be confirmed" items, questions, checklist; Hindi and Bengali keep the client's script |
| `messages.test.ts` | 6 | Copy for WhatsApp / email in English, Hindi and Bengali: greeting, numbered questions, the link (or not), sign-off, subject line, "your project" when no name was typed |
| `diff.test.ts` | 4 | What changed: moved items and where from, questions no longer needed, readiness before → after, new questions, "nothing changed", broken stored summary dropped |
| `textRepair.test.ts` | 6 | Garbled AI text (UTF-8 read as Latin-1) repaired in Bengali, Hindi and English; normal text untouched; text with lost bytes detected; a garbled question falls back to the template, a garbled label to its quote |
| `misc.test.ts` (added) | 2 | Readiness blockers: every missing decision then every vague word, with the item to jump to |
| `typesAndLanguages.test.ts` (added) | 2 | A Hindi "ऑनलाइन स्टोर" and a Bengali "অনলাইন শপ" are website jobs even when they mention design (found in the real-key check) |

### End-to-end tests (`tests/e2e/polish.spec.ts`, `tests/e2e/a11y.spec.ts`)

| Test | Steps |
| --- | --- |
| **My briefs** | Two briefs → refresh → both listed with type and readiness → rename → search → duplicate → open the copy → delete asks first ("Keep it" / "Yes, delete") → deleting the open brief closes it → refresh keeps the list |
| **Delete all my data** | Confirm step → every `briefready:*` key gone (other sites' keys kept) → empty after refresh |
| Broken / full storage | A broken saved list gives a note; a full storage (simulated) shows "Browser storage is full" |
| **Try a demo** | English, Hindi, Bengali and the screenshot sample, instantly, with **no request to the server**; not saved in My briefs; "Paste your own request" → a live analysis replaces it |
| **Cancel during analysis** | The four steps are shown with "This can take up to a minute" → Cancel → "Cancelled. Nothing was changed.", old brief untouched → no "did not finish" after refresh → next analysis works |
| **Print view and Download PDF** | Print CSS shows only the clean brief; a real PDF is made in Chromium (English and Hindi); `/print` shows all sections; Devanagari renders; no brief → a clear message |
| **Copy for WhatsApp / email** | Real clipboard: greeting, numbered questions, no link before one is made, "your project" with the automatic name, the typed name and the link after; Hindi and Bengali messages |
| **What changed** | Client answers two questions on the phone page → import → readiness "1 → 3 of 9", "Now confirmed (2)", "was Missing", "2 questions are no longer needed" → kept after refresh → Hide |
| **Guidance and readiness** | 4-step "How it works", empty state, tooltips by keyboard (Escape hides them), each blocker's "Show" focuses its item |
| Polish | Title, description, Open Graph/Twitter tags, the social image and icons are served, footer (Team Starver, GitHub, Built with Gemini, privacy), About and privacy |
| **Accessibility (axe)** | No WCAG 2.1 A/AA or best-practice violations on the start page, results (English, Hindi), print view and answer page |
| **Keyboard only** | Skip link first; analyse by keyboard; focus goes to "Review"; every control shows a focus outline; blockers and copy by keyboard |
| **360px main journey** | No sideways scrolling from start to demo, link, message and print view; every button and link at least 24×24 px |

A Playwright global setup warms the server once (a page, a demo, one analysis) before the tests, because the very first loads on a cold server sometimes took longer than 15s on this machine.

### Lighthouse (mobile, Lighthouse 12, simulated throttling)

Run locally against `next start` with Playwright's Chromium. This laptop's Lighthouse benchmark index is about 850 (slower than Lighthouse's reference machine), so Performance scores are lower than they would be on PageSpeed Insights. The anonymous PageSpeed Insights quota was used up, and no API key was added.

| Page | Performance | Accessibility | Best Practices | SEO | LCP | TBT | CLS |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `/` | 72–75 | **100** | **100** | 100 | 2.9–3.1 s | 840–1,030 ms | 0 |
| `/answer` | 81–83 | **100** | **100** | 60 (`noindex` on purpose: answer links are private) | 2.7–2.8 s | 540–600 ms | 0 |
| A blank Next.js 16 page (for comparison, same machine) | 86–87 | 100 | 100 | 100 | 2.4–2.6 s | 410–470 ms | 0 |
| Live site before polish (Round 3), same machine | 77 (`/`), 85 (`/answer`) | 100 | 100 | 100 / 60 | | | |

**The 90+ Performance target was not reached on this machine.** Even an empty Next.js page scores 86–87 here. The first load was made lighter (the page is no longer built twice on a first visit). Further work, such as loading the review code only when it is needed, is in ROADMAP.md.

### Real Gemini, local UI check (`scripts/live-check.mjs`, 13 Dec 2026)

A production build with the key from `.env.local`. A browser drove the real page; the key was never printed.

| Check | Result |
| --- | --- |
| No demo-mode banner | PASS |
| Try a demo | PASS, 237 ms |
| English (yoga studio booking site) | PASS: 56 s (the main model was overloaded, then over quota; the fallback answered), website, 5 confirmed, English questions; steps seen: Reading the request → Writing questions |
| Hindi (clothing shop online store) | PASS: 2.7 s (fallback model), 3 confirmed, Hindi questions. It was typed as "design" because of "डिज़ाइन"; fixed: "ऑनलाइन स्टोर" now counts as a website job (unit test added) |
| Bengali (restaurant app) | PASS: 3.6 s, app, 4 confirmed, Bengali questions |
| Screenshot | PASS: read in 1.5 s (flower shop, $800), analysed in 3.9 s in all |
| Copy for WhatsApp with the link, print view, `/answer`, no page errors | PASS |

While making the demo data, the question writer once returned Bengali as garbled bytes. The guard in `textRepair.ts` was added for this; the demo data was made again and is clean (checked by a unit test).

## Live site

Checked on https://briefready-jade-delta.vercel.app after the merge (commit `5216ff0`, Vercel status "success"), with `node scripts/live-check.mjs https://briefready-jade-delta.vercel.app`. The key exists only in Vercel and was never printed.

| Check | Result |
| --- | --- |
| No demo-mode banner (AI key set) | pass |
| Try a demo | shows at once (0.4 s) |
| English request (yoga studio website) | pass: 11.2 s, type website, 5 Confirmed, English questions, progress steps seen |
| Hindi request (clothing store) | pass: 2.9 s, type website, 3 Confirmed, Hindi questions |
| Bengali request (restaurant app) | pass: 2.5 s, type app, 4 Confirmed, Bengali questions |
| Screenshot upload | read in 12.2 s; 16.7 s including the analysis |
| Copy for WhatsApp | includes the answer link |
| Print view, `/answer` | pass |
| Page errors | none |

Lighthouse 12 on the live site (mobile uses simulated slow 4G):

| Page | Performance | Accessibility | Best Practices | SEO |
| --- | --- | --- | --- | --- |
| `/` mobile | 84 | 100 | 100 | 100 |
| `/` desktop | 100 | 100 | 100 | 100 |
| `/answer` mobile | 91 | 100 | 100 | 60* |
| `/answer` desktop | 100 | 100 | 100 | 60* |

\* `/answer` is marked `noindex` on purpose: answer links carry a client's brief, so they must not appear in search results.

Fresh clone: following the README, `git clone`, `npm ci`, lint, type-check, `npm test` (229 passed, 21 files) and `npm run build` all succeeded.

## Round 3 results (kept for reference)

### Unit tests (`tests/unit/`), Round 3 files

| File | Tests | What it covers |
| --- | --- | --- |
| `clientLink.test.ts` | 17 | Link encode/decode round trips (including Hindi, Bengali, emoji); empty, cut-short, garbage, edited (checksum), wrong-shape, wrong-kind and newer-version links; answer length cap; blank = "I don't know yet"; finding a link in pasted text; link size thresholds; text versions |
| `answerImport.test.ts` | 6 | Answers become Confirmed with the client's words quoted; "I don't know yet" stays open; vague answers ("soon") are not confirmed; the same answers twice change nothing; a repeated answer in a new send is skipped; very long answers |
| `typesAndLanguages.test.ts` | 30 | Type detection in English, Hindi and Bengali (AI only a hint); key decisions per type; classification per type; design, content and app jobs end to end; type change and language switch without the AI; language detection incl. Hinglish; Hindi, Bengali and Hinglish vague words; quote check with NFC/NFD, zero-width joiners, danda, Bengali digits; a question template for every topic, type and language |
| `files.test.ts` | 12 | Allowed types, empty files, 4 MB limit, real type from the first bytes, password-protected PDFs, demo PNG text, UTF-8/BOM text files, binary refusal, .eml (plain, multipart, quoted-printable, base64, HTML, encoded subjects, attachments skipped) |
| `readFile.test.ts` | 9 | `/api/read-file`: demo PNG, "needs the AI" in demo mode, empty/wrong/fake/oversized files, locked PDF; with Gemini mocked: images and PDFs sent inline, blurry and blank images, no key in errors or logs |
| `pipeline.test.ts` | 25 | Quote check, gaps, question priority and merging, brief and checklist, reply loop |
| `quoteCheck.test.ts`, `normalize.test.ts`, `vagueWords.test.ts` | 31 | Normalising, hallucinated quotes for every sample request, vague-word matching |
| `gemini.test.ts`, `aiCall.test.ts` | 29 | Gemini mocked: JSON config, retries, model fallback, timeouts, rate-limit and bad-key messages, key never shown |
| `route.test.ts`, `schemas.test.ts`, `misc.test.ts` | 24 | API validation, 5,000-character limit, rate limit, schemas, readiness, export |

### End-to-end tests, Round 3 (`tests/e2e/briefready.spec.ts`, `round3.spec.ts`)

| Test | Steps |
| --- | --- |
| Example request | Paste → Analyse → check groups and highlights → edit an item → edit and copy questions (real clipboard) → reload restores → no console errors |
| 5,000 characters | Blocked in the browser and by the server (413) |
| Phone screen | 375 px wide, no sideways scrolling, sections stacked |
| **Client answer link** | Make link → open it on a phone-sized page (no technical words, no overflow) → answer one, "I don't know yet" on another → send-back link → open it → add to brief → answer is Confirmed, "quickly" no longer Unclear → open the same link again → "already added", nothing doubled → broken links get friendly messages → pasting the link into the reply box works |
| **Hindi and Bengali** | Samples analysed, quotes in the original script, vague words found, questions in Hindi/Bengali, switch to English, glyphs render |
| Project type | Logo job detected as design → change to website → pages become Missing, previous version kept |
| **Upload a screenshot** | Upload the fixture → check and edit the text → analyse → results |
| File errors | Wrong type, empty, over 4 MB, fake image; .eml and .txt read in the browser |
| **Refresh** | Results restored after reload; reload mid-analysis → "did not finish" → run again; corrupted storage → fresh start with a note; cleared storage |
| **Double click** | One request only, button disabled while working |
| Errors | 429 message with folded details and "Try again"; unreadable answer; offline message; recovery |
| Edge inputs | Spaces only, one word, emojis, Hinglish, back/forward between pages |

### Real Gemini path, Round 3 (run locally)

A production build was started with the key from `.env.local` (`next start`). It was called through the API. The key was never printed. The server log was checked afterwards and contains no key.

| Input | Time | Result |
| --- | --- | --- |
| English bakery request | 53 s (the first model timed out after 30 s, then the fallback answered) | type website (keywords); Confirmed website, 5 pages, online ordering, £1,500, March 14; Unclear modern, quick; questions in English |
| Hindi sample | 19 s | website; Confirmed वेबसाइट, 5 पेज, ₹20,000, फोटो और मेनू हम देंगे, 15 मार्च; Unclear आधुनिक, जल्दी; questions in Hindi |
| Bengali sample | 40 s | website; Confirmed ওয়েবসাইট, ৫ পেজ, বাজেট ১৫০০০ টাকা, ছবি আমরা দেব; Unclear সুন্দর, তাড়াতাড়ি; questions in Bengali |
| Chat screenshot (PNG) | 4 s | All four messages transcribed exactly |
| One-page PDF | 4 s | Text transcribed exactly, including ₹2,00,000 |

The full journey (upload, analyse, answer link, client answers, import, Hindi, Bengali, design job) was also run in a browser against this server, to take the screenshots in `docs/round3/img/`.

## Known test quirk

On this Windows machine, Vitest sometimes fails every suite for a short while after a test file is created ("reading 'config'"). It clears by itself with no change; see DECISIONS.md #79. Run `npm test` again if you see it.
