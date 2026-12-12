# Testing BriefReady

No test needs an API key. The unit tests mock the Gemini SDK, and the end-to-end tests run the production build in forced demo mode (`BRIEFREADY_FORCE_MOCK=1`).

```bash
npm run lint          # ESLint
npm run typecheck     # TypeScript, strict
npm test              # Vitest unit tests
npm run build         # production build
npm run test:e2e      # Playwright (first time: npx playwright install chromium)
```

## Latest results (13 Dec 2026, Windows 11, Node 24.22.1)

| Check | Result |
| --- | --- |
| Lint | 0 problems |
| Type-check | 0 errors |
| Unit tests | **183 passed** in 14 files |
| Build | OK (`/`, `/answer`, `/api/analyse`, `/api/read-file`) |
| End-to-end | **12 passed** (also 36/36 with `--repeat-each=3`) |
| Real Gemini, local | English, Hindi, Bengali, one screenshot and one PDF: all correct (below) |

## Unit tests (`tests/unit/`)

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

## End-to-end tests (`tests/e2e/`)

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

## Real Gemini path (run locally, 13 Dec 2026)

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
