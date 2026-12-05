import type { ExtractKind } from "./schemas";
import type { TopicId } from "./topics";

/**
 * Code rules that decide which key decision a verified item covers.
 * The AI's `kind` is only a hint: keyword rules on the verified quote win,
 * and the kind is used only when no rule matches.
 */

const KIND_TO_TOPIC: Record<ExtractKind, TopicId> = {
  deliverable: "deliverable",
  page: "pages",
  feature: "features",
  date: "deadline",
  responsibility: "content",
  audience: "audience",
  design: "design",
  platform: "platform",
  budget: "budget",
  acceptance: "done",
  constraint: "other",
};

const MONTHS =
  "jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?";
const WEEKDAYS = "monday|tuesday|wednesday|thursday|friday|saturday|sunday";

/** Concrete date / deadline patterns (used by the mock and the classifier). */
export const DATE_PATTERN = new RegExp(
  [
    `\\b(?:by|before|until|on|due|deadline(?: is)?|launch(?:es|ing)? (?:on|by)?|go live (?:on|by)?)\\s+(?:the\\s+)?(?:end of\\s+)?(?:${MONTHS})\\b(?:\\s+\\d{1,2}(?:st|nd|rd|th)?)?(?:,?\\s+\\d{4})?`,
    `\\b\\d{1,2}(?:st|nd|rd|th)?\\s+(?:of\\s+)?(?:${MONTHS})\\b(?:,?\\s+\\d{4})?`,
    `\\b(?:${MONTHS})\\s+\\d{1,2}(?:st|nd|rd|th)?\\b(?:,?\\s+\\d{4})?`,
    `\\b\\d{1,2}[/.-]\\d{1,2}[/.-]\\d{2,4}\\b`,
    `\\b\\d{4}-\\d{2}-\\d{2}\\b`,
    `\\b(?:by|before|until|on|due)\\s+(?:next\\s+|this\\s+)?(?:${WEEKDAYS})\\b`,
    `\\b(?:in|within)\\s+(?:\\d+|one|two|three|four|five|six|seven|eight|ten|twelve)\\s+(?:days?|weeks?|months?)\\b`,
    `\\b(?:by|before)\\s+(?:the\\s+)?end of\\s+(?:the\\s+)?(?:week|month|year|quarter|q[1-4])\\b`,
    `\\b(?:next|this)\\s+(?:week|month)\\b`,
    `\\bdeadline\\b[^.\\n]{0,40}`,
  ].join("|"),
  "i",
);

interface Rule {
  topic: TopicId;
  re: RegExp;
}

const RULES: Rule[] = [
  { topic: "budget", re: /(?:[$£€]\s?\d|\b\d[\d,.]*\s?(?:usd|eur|gbp|dollars|pounds|euros)\b|\bbudget\b)/i },
  { topic: "deadline", re: DATE_PATTERN },
  {
    topic: "done",
    re: /\b(?:done when|finished when|complete when|sign[- ]off|signoff|acceptance|approve[sd]?|approval|hand ?over|handover|launch(?:ed)? and|live and|considered done)\b/i,
  },
  {
    topic: "content",
    re: /\b(?:i|we|i'll|we'll|i will|we will|client|you|you'll|you will|they)\b[^.\n]{0,30}\b(?:provide|supply|send|write|give|deliver|hand over|upload|share)\b|\b(?:copy ?writing|copywriting|content|photos?|images?|text)\b[^.\n]{0,25}\b(?:provided|supplied|ready|from us|from me|by us|by me)\b/i,
  },
  {
    topic: "pages",
    re: /\b(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten)\s+(?:pages?|screens?|sections?)\b|\b(?:home|about(?: us)?|contact(?: us)?|services|pricing|faq|blog|portfolio|gallery|team|menu|landing|product|checkout)\s+(?:page|screen)s?\b/i,
  },
  {
    topic: "audience",
    re: /\b(?:audience|target(?:ing|ed)?|aimed at|for (?:our |my )?(?:customers|clients|students|parents|kids|children|teens|seniors|patients|members|users|visitors|tourists|businesses|small businesses|professionals|developers|staff|employees))\b/i,
  },
  {
    topic: "design",
    re: /\b(?:logo|brand(?:ing)?|colou?rs?|palette|font|typography|style ?guide|figma|mock-?ups?|wireframes?|dark mode|theme)\b/i,
  },
  {
    topic: "platform",
    re: /\b(?:wordpress|shopify|wix|squarespace|webflow|react|next\.?js|vue|angular|django|laravel|php|node|ios|android|iphone|flutter|react native|aws|vercel|netlify|hosting|domain|windows|mac(?:os)?|linux|chrome extension|cms)\b/i,
  },
];

/** Decide the topic of a verified Confirmed item. */
export function classifyItem(kind: ExtractKind, quote: string): TopicId {
  const byKind = KIND_TO_TOPIC[kind];
  // What is being built, and named features, have no keyword rule of their
  // own: "a logo" as the deliverable must stay a deliverable.
  if (byKind === "deliverable" || byKind === "features") return byKind;
  // If the hint is a checklist topic and its own rule agrees, keep it.
  const own = RULES.find((r) => r.topic === byKind);
  if (own && own.re.test(quote)) return byKind;
  for (const rule of RULES) {
    if (rule.re.test(quote)) return rule.topic;
  }
  return byKind;
}

/** Topic assigned by kind alone (exported for tests). */
export function topicForKind(kind: ExtractKind): TopicId {
  return KIND_TO_TOPIC[kind];
}
