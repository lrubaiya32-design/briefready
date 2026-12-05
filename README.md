# BriefReady

Turn one vague project request into a clear, editable brief.

A freelancer pastes a client's message, email or note (for example *"Build a modern website quickly"*). BriefReady separates it into:

- **Confirmed**: stated in the request, always shown with the exact quoted phrase
- **Unclear**: mentioned but vague ("modern", "quickly", "simple", "ASAP", …), with the quoted phrase
- **Missing**: key decisions the request never mentions (deadline, definition of done, pages, features, content, audience, design, platform…)
- **Questions for the client**: short, plain, and in priority order (go-live date and definition of done first)

It also builds an editable **brief** and **checklist** from the Confirmed items only. Everything else reads **"To be confirmed"**. The app never presents an assumption as a fact.

Extras: a reply loop (paste the client's answers and the brief updates, with earlier versions kept), a "ready to build" indicator, and export to Markdown or print/PDF.

## How it works: "AI reads, code decides"

| Step | Who | What |
| --- | --- | --- |
| 1. Extract | Gemini (server) | Lists stated items as JSON, each with a `quote` copied from the request |
| 2. Quote check | Code | Normalises whitespace, quote marks and case. Rejects any item whose quote is not really in the request, or that says nothing concrete |
| 3. Vague words | Code | A fixed, editable list ([`src/lib/vagueWords.ts`](src/lib/vagueWords.ts)) turns matches into Unclear items |
| 4. Gap check | Code | A fixed checklist of 9 key decisions. Anything not covered by a verified Confirmed item is Missing |
| 5. Questions | Gemini + code | Code decides which questions exist (one per Unclear/Missing topic) and their order. Gemini only words them |
| 6. Brief | Code | Built only from Confirmed quotes. Everything else is "To be confirmed" |

All AI output is validated with Zod. Invalid output is retried once, then the user sees a friendly error.

**Demo (mock) mode:** without `GEMINI_API_KEY`, a deterministic rule-based extractor stands in for Gemini and a banner says *"Demo mode: no AI key set"*. The app, all tests and the e2e test run without a key.

## Run it locally

Requirements: Node.js 20.9+ (tested on Node 24) and npm.

```bash
npm install
npm run dev
```

Open http://localhost:3000. With no key it runs in demo mode.

### Add your Gemini API key locally

1. Get a key at https://aistudio.google.com/apikey
2. Copy the example env file and paste the key in:
   ```bash
   cp .env.example .env.local
   ```
   ```env
   GEMINI_API_KEY=your-key-here
   GEMINI_MODEL=gemini-3.8-flash   # optional
   ```
3. Restart `npm run dev`. The demo banner disappears.

`.env.local` is git-ignored. The key is read only in the server-side API route (`src/app/api/analyse/route.ts`) and is never sent to the browser.

## Checks and tests

```bash
npm run lint         # ESLint
npx tsc --noEmit     # type-check (strict)
npm test             # Vitest unit tests
npm run build        # production build
npx playwright install chromium   # first time only
npm run test:e2e     # Playwright e2e (builds, then runs in forced mock mode)
```

`npm run check` runs lint, type-check, unit tests and build in one go.

## Deploy to Vercel

1. Push this repository to GitHub, GitLab or Bitbucket.
2. In Vercel: **Add New… → Project**, import the repository. Vercel detects Next.js, and no extra configuration is needed.
3. Before or after the first deploy, open **Project → Settings → Environment Variables** and add:
   - `GEMINI_API_KEY` = your key (environments: Production, plus Preview if you want)
   - `GEMINI_MODEL` = `gemini-3.8-flash` (optional)
4. Click **Deploy** (or **Redeploy** if you added the key after the first deploy).

Or with the Vercel CLI:

```bash
npm i -g vercel
vercel                     # link and make a preview deploy
vercel env add GEMINI_API_KEY production
vercel --prod
```

Without the key the deployed site works in demo mode.

## Limits and security

- Input limit: 5,000 characters, checked in the browser and on the server.
- Rate limit: 10 analyses per minute per IP (in memory, per server instance).
- The API key is server-only. The page receives only a "demo mode" yes/no.
- Nothing is stored on the server. Saved work lives in the browser's localStorage.
- Privacy note shown before pasting: *"Your text is sent to the Google Gemini API to be read. Nothing is stored on our servers."* In demo mode the text is not sent to Gemini at all.
- **When Gemini fails or is slow:** each call has a 30s timeout. On 429/503 the app retries once after a short pause. If the model is still rate limited, overloaded, unavailable or too slow, it falls back to `gemini-3.6-flash`, then `gemini-3.5-flash-lite`. Users see a clear message ("Too many requests right now. Please wait a minute and try again.", "The AI key is not valid. Check GEMINI_API_KEY.", or "The AI service could not be reached…") plus Gemini's own error text. The key is never shown. The real error is logged on the server (Vercel → Project → Logs).

## Project layout

```
src/app/page.tsx               main page (server component, passes demo flag)
src/app/api/analyse/route.ts   API route: validation, rate limit, pipeline
src/components/                UI (client components)
src/lib/pipeline.ts            steps 2-6: verify, flag, gaps, questions, brief
src/lib/quoteCheck.ts          the quote check
src/lib/vagueWords.ts          editable vague-word list
src/lib/topics.ts              the key-decision checklist and question priority
src/lib/classify.ts            code rules: which decision an item covers
src/lib/gemini.ts              Gemini calls (server only)
src/lib/aiCall.ts              timeout, retry, model fallback, AI error messages (server only)
src/lib/mock.ts                deterministic demo-mode extractor
tests/unit/                    Vitest tests
tests/e2e/                     Playwright test
```

See [DECISIONS.md](DECISIONS.md) for every choice made during the build.

## Disclosure

**AI services**
- **Google Gemini API** (model `gemini-3.8-flash` by default) reads the request (step 1) and words the client questions (step 5) when `GEMINI_API_KEY` is set.

**AI coding help**
- This code was written with AI coding help: **Claude** (Anthropic), using Claude Code.

**Libraries**

Runtime:
- [Next.js](https://nextjs.org): React framework (App Router)
- [React](https://react.dev) and React DOM
- [@google/genai](https://www.npmjs.com/package/@google/genai): official Google Gen AI SDK
- [Zod](https://zod.dev): schema validation

Development / build:
- [TypeScript](https://www.typescriptlang.org)
- [Tailwind CSS](https://tailwindcss.com) and `@tailwindcss/turbopack`
- [ESLint](https://eslint.org) with `eslint-config-next`
- [Vitest](https://vitest.dev): unit tests
- [Playwright](https://playwright.dev) (`@playwright/test`): end-to-end test
- `@types/node`, `@types/react`, `@types/react-dom`

Hosting target: [Vercel](https://vercel.com).
