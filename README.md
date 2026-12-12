# BriefReady

Turn a vague client request into a clear, editable brief, and get the missing answers from the client.

**Live app:** https://briefready-jade-delta.vercel.app
**Repository:** https://github.com/lrubaiya32-design/briefready

A freelancer pastes or uploads a client's message (an email, a WhatsApp chat, a screenshot or a PDF), in English, Hindi, Bengali or Hinglish. BriefReady separates it into:

- **Confirmed**: stated in the request, always shown with the client's exact words
- **Unclear**: mentioned but vague ("modern", "quickly", "जल्दी", "সুন্দর"…), with the quoted phrase
- **Missing**: key decisions for this kind of job that the request never mentions
- **Questions for the client**: short, plain, in priority order, and in the client's language

Then the freelancer sends the questions as an **answer link**. The client answers on their phone, sends a link back, and the brief updates. The app never presents a guess as a fact.

![The review: confirmed with quotes, unclear, missing](docs/round3/img/review.png)

## Features

- **Review with quotes:** every Confirmed item shows the exact phrase. Code checks that the phrase is really in the request.
- **Project types:** website, app, design, content or other, detected by code from the words. Each type has its own key decisions. A dropdown changes the type and the review re-checks at once.
- **Hindi, Bengali and Hinglish:** vague words in all three, quote checking that copes with Indic scripts, and questions in English, हिन्दी or বাংলা (switch at any time).
- **Client answer link:** a phone-friendly page with one box per question and "I don't know yet". The client sends a link back, and the answers become Confirmed items quoting the client. Nothing is stored on a server.
- **File upload:** screenshots (PNG, JPG, WebP), PDF, .txt and .eml emails, by picking, dropping or pasting a screenshot. You check the text we read before it is used.
- **Brief and checklist** built only from Confirmed items. Everything else reads "To be confirmed". Everything is editable.
- **Reply loop, readiness indicator, previous versions, Markdown export, print/PDF.**
- **Reliable:** one request at a time, retry button, offline and timeout messages, recovery after a refresh, model fallback when Gemini is busy.

| Client answer page (phone) | Hindi request |
| --- | --- |
| ![Answer page](docs/round3/img/answer-phone.png) | ![Hindi](docs/round3/img/hindi.png) |

## How it works: "AI reads, code decides"

```mermaid
flowchart LR
  U[Freelancer pastes text<br/>or uploads a file] -->|image / PDF| T[Gemini transcribes<br/>/api/read-file]
  T --> C[User checks<br/>the text]
  C --> A
  U -->|text| A[/api/analyse/]
  A --> X[Gemini extracts items<br/>with exact quotes]
  X --> Q{Code: quote check}
  Q -->|quote not in request| R[Rejected]
  Q --> K[Code: type, language,<br/>vague words, gaps]
  K --> W[Gemini words the questions<br/>code picks topics and order]
  W --> B[Review, brief, checklist]
  B --> L[Answer link<br/>/answer#q=...]
  L --> P[Client answers on phone]
  P -->|link back /#a=...| I[Code: import answers]
  I --> B
```

| Step | Who | What |
| --- | --- | --- |
| Extract | Gemini (server) | Lists stated items as JSON, each with a quote copied from the request, plus a guess at the project type |
| Quote check | Code | Normalises Unicode (NFC/NFD), spaces, quote marks, case, danda and Indic digits. Rejects any item whose quote is not in the request, or that is only a vague word |
| Type and language | Code | Keyword rules in English, Hindi and Bengali. The AI's guess is only a hint |
| Vague words | Code | Editable lists in [`src/lib/vagueWords.ts`](src/lib/vagueWords.ts) |
| Gaps | Code | The key decisions of the project type ([`src/lib/topics.ts`](src/lib/topics.ts)). Anything not covered by a Confirmed item is Missing |
| Questions | Gemini + code | Code decides which questions exist and their order. Gemini only words them, in the chosen language |
| Answers | Code | Answers from the link become Confirmed items for the question's topic. No AI call |

All AI output is validated with Zod and retried once if invalid.

**Demo (mock) mode:** without `GEMINI_API_KEY`, simple built-in rules stand in for Gemini and a banner says so. Screenshots and PDFs cannot be read in demo mode. Everything else, including all tests, works without a key.

## Run it locally

Requirements: **Node.js 20.9 or newer** (tested on Node 24.22) and npm.

```bash
git clone https://github.com/lrubaiya32-design/briefready.git
cd briefready
npm install
npm run dev
```

Open http://localhost:3000. With no key it runs in demo mode.

### Add your Gemini API key

1. Get a key at https://aistudio.google.com/apikey
2. Copy the example file and paste your key into it:
   ```bash
   cp .env.example .env.local
   ```
   ```env
   GEMINI_API_KEY=your-key-here
   GEMINI_MODEL=gemini-3.8-flash   # optional
   ```
3. Restart `npm run dev`. The demo banner disappears.

`.env.local` is git-ignored. The key is read only on the server (`src/lib/config.ts`) and never reaches the browser.

## Tests

```bash
npm run lint                      # ESLint
npm run typecheck                 # TypeScript (strict)
npm test                          # Vitest unit tests (no key needed, Gemini is mocked)
npm run build                     # production build
npx playwright install chromium   # first time only
npm run test:e2e                  # Playwright: builds, then runs the app in forced demo mode
```

`npm run check` runs lint, type-check, unit tests and build in one go. See [TESTING.md](TESTING.md) for what is covered and the latest results.

## Deploy to Vercel

1. Push the repository to GitHub.
2. In Vercel: **Add New… → Project**, then import the repository. Vercel detects Next.js; no extra configuration is needed.
3. In **Project → Settings → Environment Variables**, add `GEMINI_API_KEY` (and optionally `GEMINI_MODEL`) for Production.
4. Deploy (or Redeploy after adding the key).

Without the key the deployed site works in demo mode. The API routes use `maxDuration = 300` (allowed on the Hobby plan with Fluid compute).

## Project structure

```
src/app/page.tsx                 main page (passes only a "demo mode" yes/no to the browser)
src/app/answer/page.tsx          the client's answer page
src/app/api/analyse/route.ts     analysis API: validation, rate limit, pipeline
src/app/api/read-file/route.ts   file reading API: checks, Gemini transcription
src/components/                  UI (BriefReadyApp, AnswerPage, FileUpload, ui)
src/lib/pipeline.ts              quote check → review → questions → brief; rederive() for instant re-checks
src/lib/projectType.ts, lang.ts  project type and language detection (code)
src/lib/topics.ts, classify.ts   key decisions per type, and which decision an item covers
src/lib/vagueWords.ts            vague words in English, Hindi, Bengali and Hinglish
src/lib/questions.ts             question templates in three languages
src/lib/normalize.ts, quoteCheck.ts  Unicode-aware quote matching
src/lib/clientLink.ts            answer-link encoding, checksum and errors
src/lib/answerImport.ts          turning client answers into Confirmed items
src/lib/files.ts                 file checks, .eml reading, PDF password detection
src/lib/gemini.ts, aiCall.ts     Gemini calls, timeout, retry, model fallback (server only)
src/lib/mock.ts                  demo-mode extractor
tests/unit/                      Vitest tests
tests/e2e/                       Playwright tests
tests/fixtures/                  sample requests and a chat screenshot
```

Every design choice is listed in [DECISIONS.md](DECISIONS.md). Plans are in [ROADMAP.md](ROADMAP.md).

## Privacy and limits

- Text is sent to the Google Gemini API to be read. Uploaded screenshots and PDFs are sent to Gemini only to read their text. Nothing is stored on our servers.
- Briefs are saved only in your browser. Answer links carry the questions and answers inside the link (after the `#`, which browsers never send to a server).
- 5,000 characters per analysis, 4 MB per file, 1,000 characters per client answer.
- Rate limits: 10 analyses and 6 files per minute per IP (in memory, per server instance).

## Known limitations

- The AI can misread a request. Every quote is checked, but a correct quote can still be given the wrong meaning. Check before you send.
- Demo mode uses simple rules: it finds less, and it cannot read images or PDFs.
- Hinglish detection relies on a word list; short mixed messages can be taken as English.
- Rate limits are per server instance, so they are approximate on Vercel.
- Answer links are not secret: anyone with the link can read the questions. They are not signed, so a client could make their own link. The freelancer sees every answer before adding it.
- Briefs live in one browser. There are no accounts and no sync between devices yet (see the roadmap).
- Gemini can be slow under load (up to a minute). The app falls back to faster models.

## Disclosure

**AI services**
- **Google Gemini API** (default model `gemini-3.8-flash`, with fallbacks `gemini-3.6-flash` and `gemini-3.5-flash-lite`) reads requests, writes the question wording, and transcribes uploaded screenshots and PDFs, when `GEMINI_API_KEY` is set.

**AI coding help**
- The code and documentation were written with AI coding help: **Claude** (Anthropic), using Claude Code. The team (Team Starver: Rubaiya Laskar and Kunal Kumar) set the goals, reviewed and tested the result.

**Libraries**
- Runtime: [Next.js](https://nextjs.org), [React](https://react.dev), [@google/genai](https://www.npmjs.com/package/@google/genai), [Zod](https://zod.dev), [lz-string](https://github.com/pieroxy/lz-string) (answer-link compression)
- Development: [TypeScript](https://www.typescriptlang.org), [Tailwind CSS](https://tailwindcss.com), [ESLint](https://eslint.org) with `eslint-config-next`, [Vitest](https://vitest.dev), [Playwright](https://playwright.dev), `@types/*`

Hosting: [Vercel](https://vercel.com).
