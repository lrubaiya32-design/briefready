# BriefReady: Round 3 report

Team Starver: Rubaiya Laskar & Kunal Kumar
Live: https://briefready-jade-delta.vercel.app · Code: https://github.com/lrubaiya32-design/briefready

## The three improvements

### 1. Client answer link
- The freelancer presses **Make answer link** under the questions. The link holds the project name and the current questions, compressed into the part after `#`, which browsers never send to a server. Nothing is stored.
- The client opens it on any phone. The page (`/answer`) uses the questions' language for every label (English, Hindi or Bengali). It has one box per question, an **I don't know yet** tick, and no technical words. Drafts are kept on the client's device.
- **I'm done: make my send-back link** gives the client a link plus **Copy link** and **Copy answers as text**.
- When the freelancer opens that link, or pastes it into **Import client answers**, BriefReady shows the answers and adds them with one click. Each answer becomes a Confirmed item quoting the client's words. The topic leaves Missing or Unclear, and the previous version is kept.
- Edge cases handled:
  - Long links: a warning above 4,000 characters, and text only above 30,000.
  - Broken or edited links: a checksum catches them and the user gets a friendly message.
  - The same answers twice: "already added" and nothing changes.
  - Repeated answers in a new send are skipped.
  - Vague answers ("soon") stay open.
  - Answers for another brief: the app offers the matching saved brief, "add anyway" or the text copy.
  - No brief open: the app explains and offers the text copy.

### 2. Project-type checklists, Hindi and Bengali
- Five types (website, app, design, content, other), each with its own key decisions. Deadline and definition of done are always included. Code decides the type from keywords in three languages. The AI's guess is only used when no keyword matches.
- A **Project type** dropdown shows why the type was chosen and re-checks instantly, without an AI call.
- Hindi, Bengali and Hinglish requests work end to end:
  - vague-word lists in each language;
  - a quote check that handles NFC/NFD, zero-width joiners, the danda and Indic digits;
  - questions written in the request's language, with an **English / हिन्दी / বাংলা** switch.
- UI labels stay in English. Fonts fall back to Nirmala UI, Noto Sans Devanagari/Bengali or Kohinoor, and the rendering was checked in screenshots.

### 3. File upload
- **Upload a file**, drag and drop, or paste a screenshot into the request box. Accepted: PNG, JPG and WebP screenshots, PDF, .txt and .eml emails, up to 4 MB.
- Text files and emails are read in the browser. Screenshots and PDFs are transcribed by Gemini on the server and then forgotten.
- The text appears in **Text we read from your file — check it**. Nothing is analysed until the user presses **Use this text and analyse**.
- Friendly errors for:
  - wrong type, or a file whose content doesn't match its name;
  - empty files, and files over 4 MB;
  - password-protected PDFs;
  - blurry or unreadable images, and images with no text;
  - demo mode, which cannot read images.
- The privacy note now says that files are sent to Gemini only to read their text.

All three are complete. Nothing had to be left out.

## Other improvements
- **Reliability:**
  - A double click sends one request.
  - A refresh during an analysis offers "Run it again".
  - Results come back after a refresh.
  - Corrupted or cleared storage is handled with a note.
  - The browser gives up after 150 s; there are offline and timeout messages, a **Try again** button on every failure, technical details folded away, and an elapsed-seconds counter.
  - Inputs are read-only until the page is ready, so nothing typed is lost.
  - Back and forward work.
- **Usability:**
  - "How it works" in 3 steps on the first screen.
  - Logo, Hindi and Bengali samples.
  - "Start a new brief".
  - Clearer empty states and demo-mode text.
  - Footer without developer words.
- **Server:** one shared error mapping for both API routes, a clear timeout message, and a separate rate limit for files.

## Other improvements after Round 2 (final polish)
These came after the three improvements above, and are separate from them.
- **Instant demo:** "Try a demo" shows real saved results for an English email, a Hindi message, a Bengali message and a chat screenshot. No AI call, no waiting, clearly marked as a sample.
- **First-run guidance:** "How it works" in 4 steps, empty states that say what will appear, and "?" tooltips for Confirmed, Unclear, Missing and readiness.
- **Better waiting:** the analysis shows its real steps (reading, checking quotes, finding gaps, writing questions) as the server finishes them, a **Cancel** button, and "This can take up to a minute".
- **PDF / print view:** "Download PDF" prints a clean one-brief layout (Hindi and Bengali render with the system fonts). A print view is at `/print`.
- **Copy for WhatsApp / email:** polite fixed messages in English, Hindi or Bengali with the numbered questions and the answer link.
- **My briefs:** every brief is kept in this browser. Open, rename, duplicate, delete and search. Broken or full storage gives a clear note, and **Delete all my data** clears everything.
- **What changed:** after client answers or a pasted reply, the app lists what is now Confirmed (with the client's words), new questions, and readiness before → after.
- **Readiness explained:** "What stops it being ready" lists each missing decision and vague word, with a button that jumps to it.
- **Polish:** logo and favicon, social preview image, footer (Team Starver, GitHub, privacy, "Built with Gemini"), an About and privacy section, unused code removed.
- **Accessibility and speed:** automated axe checks with no violations, a full keyboard journey, a 360px phone check with 24px tap targets, and a faster first load.
- **Safety net for the AI:** garbled Hindi or Bengali text from the model (wrong encoding) is repaired or replaced by a template question, so the user never sees broken characters.

All promises still hold: no accounts, no database, nothing stored on our server, the key stays on the server, the AI reads and code decides, every Confirmed item has a verified quote, and unknowns say "To be confirmed".

## Tests
- At the end of Round 3: 183 unit tests (14 files) and 12 Playwright end-to-end tests. After the final polish: 229 unit tests (21 files) and 25 end-to-end tests (including axe accessibility checks), all passing. Lint and type-check are clean, and the production build works. Details are in [TESTING.md](TESTING.md).
- The real Gemini path was tested locally: English, Hindi, Bengali, a screenshot and a PDF all came back correct. The key was never printed and does not appear in the server log.
- The README was checked by following it in a fresh clone: install, lint, type-check, tests, build, and the app in demo mode.

## Limitations
See README → Known limitations. In short:
- the AI can misread meaning, even when a quote is real;
- demo mode finds less and cannot read images;
- Hinglish detection depends on a word list;
- answer links are not secret or signed;
- briefs live in one browser;
- rate limits are per server instance.

## Live site
See FINAL_REPORT.md for the post-deploy check.
