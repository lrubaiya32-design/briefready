# Final report: Gemini error fix (6 Dec 2026)

## What was wrong
Your key (`AQ.` format) is valid and works with all four Flash models. The error message "The AI service could not be reached" had three causes:
1. **Gemini was overloaded.** It returned **503 "This model is currently experiencing high demand"**. The app showed one generic message for every error, and never retried or tried another model.
2. **`gemini-3.8-flash` is very slow right now.** It took 50s to answer "OK", and 48-95s for a whole analysis. `gemini-3.6-flash` took 4s and `gemini-3.5-flash-lite` took 1s.
3. **The old default model `gemini-2.5-flash` returns 404** ("no longer available to new users"). Anywhere `GEMINI_MODEL` was not set, the app failed.

## What I fixed
- Default model is now `gemini-3.8-flash` (code, `.env.example`, README).
- Each Gemini call has a **30-second timeout**.
- **One automatic retry** after 1.5s on 429 (too many requests) and 503 (overloaded).
- **Model fallback:** `gemini-3.8-flash` → `gemini-3.6-flash` → `gemini-3.5-flash-lite` on 429, 503, 404, 403 or timeout. A failing model is skipped for 60 seconds.
- **Clear messages:** "Too many requests right now. Please wait a minute and try again." / "The AI key is not valid. Check GEMINI_API_KEY." / the usual friendly message. Gemini's own error text is shown after it. **The key is never shown or logged.**
- The real error (status, model, message) is logged with `console.error`, so it appears in Vercel Logs.
- Vercel time limit (`maxDuration`) is 300s. A deploy with this setting succeeded.
- The loading text now says requests usually take 10-30 seconds.
- New tests: 20 unit tests for retry, fallback, timeout and messages (Gemini is mocked, so no real API calls), and 1 e2e test for phone screens.
- Every choice I made on my own is in `DECISIONS.md` (items 36-45).

## Test results
- `npm run lint`: pass
- `npx tsc --noEmit`: pass
- `npm test`: **109 / 109 pass** (9 files)
- `npm run build`: pass
- Playwright e2e: **3 / 3 pass**
- **Localhost**, "Build a modern website quickly", 3 times: **3 × HTTP 200, real AI results** (48s, 12s, 11s). On the first call, 3.8-flash timed out and the app fell back to 3.6-flash.
- **Live site** (https://briefready-jade-delta.vercel.app), 3 times after the deploy: **3 × HTTP 200, real AI results** (50s, 44s, 12s).
- No secrets in git: `.env.local` and `scripts/test-gemini.mjs` are git-ignored, and the key is not in any commit.

## Plan check
Everything on the plan list is present: privacy note before pasting, exact-quote check in code, vague words, Missing list, labels with icons and words (not colour alone), side-by-side review with highlights, a brief and checklist built only from confirmed items, prioritised questions with copy, editing, the AI notice, security limits, reply loop with saved versions, readiness, Markdown and PDF export, mobile layout, and a README Disclosure.

## What you still need to do
Nothing is required. Optional:
1. **If the app feels slow:** in Vercel, open the project → **Settings** → **Environment Variables** → edit `GEMINI_MODEL`. Change it to `gemini-3.6-flash` → **Save** → **Deployments** → **⋯** on the latest one → **Redeploy**. That makes every analysis about 10s.
2. **To check Gemini yourself:** run `node scripts/test-gemini.mjs` in the project folder. It never prints the key. Add a model name to test another model, for example `node scripts/test-gemini.mjs gemini-3.6-flash`.
3. **If an error appears again:** read the "Details" text in the red box, or open Vercel → project → **Logs** and look for lines starting with `[gemini]` or `analyse failed`.
