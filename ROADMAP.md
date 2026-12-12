# BriefReady roadmap

What comes next and why. Each step builds on what freelancers told us they still do by hand.

## Next up (from the final polish)

Not built in the final polish, on purpose. Each is listed in DECISIONS.md with the reason.

| What | Why it waited |
| --- | --- |
| **Faster first load on phones** (load the review screen and data checks only when needed) | Lighthouse mobile Performance is about 72–75 on the main page (Accessibility and Best Practices are 100). The fix touches saving and restoring briefs, the riskiest code, so it needs its own careful change. |
| **Scope check** for new client requests ("Already in the brief" / "New, not agreed yet" / "Changes something agreed") | Planned as an optional extra after everything else was finished and green. |
| **Definition-of-done helper** (suggested "done when…" lines per project type, clearly marked as suggestions) | Same as above. |
| **Testable preview deployments** | Vercel previews are behind a login, so they could only be checked after going live. See VERCEL_TODO.md. |

## In 3 months: make the loop faster

| What | Why |
| --- | --- |
| **One-tap sharing** through the phone's share sheet (WhatsApp, email, SMS) | "Copy for WhatsApp / email" is built. Opening the app directly with the message filled in would save one more step. |
| **More languages**: Tamil, Telugu, Marathi, Urdu | The same quote check and vague-word approach works for any script. Each language needs a word list and question templates, not a new design. |
| **Voice notes** (audio upload, transcribed like screenshots) | Many clients send voice messages instead of text. |
| **Saved question sets** per freelancer | Freelancers ask some questions every time (payment terms, revisions). They should not retype them. |
| **Short links** (optional, opt-in) | Long answer links break in some apps. A short link needs a small store, so it must stay optional to keep the "nothing stored" promise for those who want it. |

## In 6 months: from brief to agreement

| What | Why |
| --- | --- |
| **Accounts and sync** (optional) | Today a brief lives in one browser. Freelancers work on a phone and a laptop. |
| **Quote / proposal draft** from the confirmed brief | Once scope is clear, the next document a freelancer writes is a quote. The confirmed items are the scope. |
| **Change tracking** across any two versions ("budget changed from ₹20,000 to ₹25,000") | "What changed" already shows the effect of client answers. Comparing any two saved versions is the next step against scope creep. |
| **Client sign-off** on the brief (a "this is correct" button on the answer page) | A shared, agreed brief prevents "I never said that" later. |
| **More project types** (video, marketing, data work) with their own key decisions | Each type is a short list of decisions in code. Freelancers can suggest them. |

## In 12 months: a tool teams and platforms can use

| What | Why |
| --- | --- |
| **Agency mode**: shared briefs, roles, comments | Small agencies hand briefs between a sales person and a builder. |
| **Integrations**: export to Notion, Trello, Google Docs; import from Gmail | The brief should flow into the tools where the work is tracked. |
| **API for freelance platforms** | Job posts on marketplaces are often as vague as client messages. A platform could flag missing decisions before a job goes live. |
| **Learning from outcomes** (opt-in, anonymous): which missing decisions most often caused disputes | Priorities are fixed by hand today. Real outcomes would show which questions matter most for each type of job. |
| **Offline-first app** (PWA) | Freelancers in smaller towns often have patchy internet. Most of the app already runs in the browser. |

Principles that will not change: the AI reads and code decides, every confirmed fact keeps the client's own words, and nothing is stored without the user choosing it.
