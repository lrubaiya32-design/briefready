You are building a complete, working web app called **BriefReady** on your own, from an empty folder to a finished, tested, deployable project. I am NOT available. Do not ask me any questions and do not stop to wait for approval. When something is unclear, make the most reasonable choice, write it down in DECISIONS.md, and keep going. Work until everything in the "Definition of done" section is true.

The full plan is in the PDF in this folder (BriefReady / Team Starver / We Code Coders). Read it first. The spec below summarises it. If the two disagree, follow this prompt.

## What the app does
A freelancer pastes one vague project request (a chat message, email or note), for example: "Build a modern website quickly". BriefReady turns it into a clear, editable brief that separates:
- **Confirmed**: stated in the request, always shown with the exact quoted phrase
- **Unclear**: mentioned but vague ("modern", "quickly", "simple", "ASAP", etc.), shown with the quoted phrase
- **Missing**: key decisions the request never mentions
- **Questions for the client**: short, plain, prioritised questions (most important first)

Core rule: the app never presents an assumption as a fact. If the client didn't say it, it is Unclear or Missing. Unknown fields in the brief read "To be confirmed".

## Tech stack (fixed)
- Next.js (App Router) + React + TypeScript (strict), Tailwind CSS
- Google Gemini API through the official `@google/genai` SDK, with JSON output. Model name comes from env `GEMINI_MODEL` (default `gemini-2.5-flash`); key comes from env `GEMINI_API_KEY`, used **only on the server** (an API route), never in the browser
- Zod for validating every AI response against a fixed schema
- Vitest for unit tests, Playwright for one end-to-end test
- Browser localStorage only for saving (wrap in try/catch). No database, no accounts, no login
- Must deploy to Vercel with no extra config. Include `.env.example`

## Pipeline (follow exactly: "AI reads, code decides")
1. **AI extract** (server): Gemini returns JSON listing stated items (deliverables, features, constraints, dates, responsibilities), each with a `quote` copied exactly from the request
2. **Code quote check**: normalise whitespace, quotes and case, then reject any item whose quote is not actually a substring of the request. Rejected items are never shown as Confirmed
3. **Code vague-word flags**: a fixed, editable list (modern, simple, quickly, fast, ASAP, soon, clean, nice, professional, user-friendly, cheap, basic, etc.) turns matched words into Unclear items quoting the phrase
4. **Code gap check**: a fixed checklist of key decisions: type of deliverable, pages/screens, main features, who provides content, deadline, definition of "done", target audience, design/branding, platform/tech constraints. Anything not covered by a verified Confirmed item becomes Missing
5. **AI questions**: Gemini writes one plain question per Unclear/Missing item only (never for Confirmed ones). Code sorts them by a fixed priority order (deadline and definition of done first)
6. **Brief + checklist**: built only from Confirmed items. Every other field = "To be confirmed"

Labels and gaps must come from code rules, not from the AI, so results stay consistent and testable.

**Mock mode (required):** if `GEMINI_API_KEY` is missing, the API route uses a deterministic mock extractor/question writer so the whole app, all tests and the e2e test run fully without a key. Show a small banner "Demo mode: no AI key set".

## Screens (one main screen)
- Privacy note shown **before** pasting: "Your text is sent to the Google Gemini API to be read. Nothing is stored on our servers."
- Textarea + "Analyse" button, with 3 sample requests to try
- Side-by-side review: original request on the left (quoted phrases highlighted), review on the right grouped as Confirmed / Unclear / Missing
- Labels must use text and icons as well as colour (never colour alone)
- Editable brief, editable checklist, editable prioritised questions. Each item can be edited or removed. "Copy" button for each section + "Copy questions" one-click
- Notice on screen: "AI can misread a request. Check the quotes before using this brief."
- Keyboard accessible, readable contrast, proper labels, responsive on mobile
- Loading and error states (AI failure, invalid AI JSON, input too long)

## Security
- API key server-side only
- Input length limit (5,000 characters) on client and server
- Simple per-IP rate limit on the API route (in-memory is fine)
- Validate all AI output with Zod before use. On invalid output retry once, then show a friendly error

## After the core works (stretch: do these only once everything above is green)
1. Reply loop: paste the client's answers and the brief updates, with previous versions kept in localStorage
2. Readiness indicator: a "ready to build" level computed by code from Confirmed vs Missing counts
3. Export: download the brief + checklist as Markdown (and PDF if simple)

## How to work (autonomously)
1. Scaffold the project yourself, install dependencies, and init git. Commit after each working step with clear messages
2. Write unit tests for: quote check, vague-word flags, gap check, question priority, Zod schemas, brief builder. Include the example "Build a modern website quickly" and at least 8 varied sample requests (short, long, messy, emails, ones with dates, ones with fake/hallucinated quotes that must be rejected)
3. After every change run: `npm run lint`, `npx tsc --noEmit`, `npm test`, `npm run build`. If anything fails, read the error, fix the root cause, and re-run. Repeat until all pass. Never delete or weaken a test just to make it pass
4. Run the Playwright e2e test in mock mode: paste the example → see Confirmed/Unclear/Missing → edit an item → copy questions
5. Start the dev server and check the page actually renders with no console errors
6. Review your own code at the end for bugs, accessibility and leaked secrets, and fix what you find

## Definition of done
- All lint, type-check, unit tests, e2e test and production build pass
- The example request produces: Confirmed "website", Unclear "modern" and "quickly", Missing pages/features/content/deadline/definition of done, and a question about the go-live date first
- No Confirmed item can ever appear without a quote that exists in the request (proven by tests)
- App works in mock mode with no key, and with a real key once `GEMINI_API_KEY` is set
- README.md with: what it does, how to run, how to set `GEMINI_API_KEY` locally and on Vercel, deploy steps, and a **Disclosure** section listing every library used, the Gemini API, and that the code was written with AI coding help (Claude)
- DECISIONS.md listing every choice you made on your own
- Everything committed to git

When finished, give a short summary: what was built, test results, anything left unfinished, and the exact steps for me to add the Gemini key and deploy to Vercel.
