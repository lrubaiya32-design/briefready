import type { ExtractKind } from "./schemas";
import { requiredTopics, type ProjectType, type TopicId } from "./topics";

/**
 * Code rules that decide which key decision a verified item covers.
 * The AI's `kind` is only a hint: keyword rules on the verified quote win,
 * and the kind is used only when no rule matches. Rules for topics that
 * belong to the current project type are tried first, so "Android" is
 * "Platforms (Android / iOS)" for an app but "Platform" for a website.
 *
 * Rules cover English, Hindi (Devanagari and Latin letters) and Bengali.
 */

/** Word boundaries that work for any script (JS \b is ASCII-only). */
const B = "(?<![\\p{L}\\p{M}\\p{N}])";
const E = "(?![\\p{L}\\p{M}\\p{N}])";
const w = (alternatives: string) => new RegExp(`${B}(?:${alternatives})${E}`, "iu");
/** Any digit: ASCII, Devanagari or Bengali. */
export const DIGIT = "[0-9\\u0966-\\u096F\\u09E6-\\u09EF]";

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
  format: "formats",
  revisions: "revisions",
  files: "source_files",
  quantity: "pieces",
  length: "word_count",
  tone: "tone",
  seo: "seo",
  login: "login",
  offline: "offline",
  publishing: "store",
};

/** Topic a kind maps to for a project type (e.g. "platform" is Android/iOS for an app). */
export function topicForKind(kind: ExtractKind, type: ProjectType = "website"): TopicId {
  const t = KIND_TO_TOPIC[kind];
  if (type === "app" && t === "platform") return "app_platforms";
  if (type === "design" && t === "design") return "brand_assets";
  return t;
}

const MONTHS =
  "jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?";
const WEEKDAYS = "monday|tuesday|wednesday|thursday|friday|saturday|sunday";
const MONTHS_HI = "जनवरी|फ़रवरी|फरवरी|मार्च|अप्रैल|अप्रेल|मई|जून|जुलाई|अगस्त|सितंबर|सितम्बर|अक्टूबर|अक्तूबर|नवंबर|नवम्बर|दिसंबर|दिसम्बर";
const MONTHS_BN = "জানুয়ারি|ফেব্রুয়ারি|মার্চ|এপ্রিল|মে|জুন|জুলাই|আগস্ট|সেপ্টেম্বর|অক্টোবর|নভেম্বর|ডিসেম্বর";

/** Concrete date / deadline patterns in English (used by the mock and the classifier). */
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

/** Concrete dates in Hindi and Bengali (and Hinglish "10 din me"). */
export const DATE_PATTERN_INDIC = new RegExp(
  [
    `${DIGIT}{1,2}\\s*(?:${MONTHS_HI})(?:\\s*${DIGIT}{4})?(?:\\s*(?:तक|से पहले))?`,
    `(?:${MONTHS_HI})\\s*(?:के अंत|के आखिर)?\\s*तक`,
    `${DIGIT}{1,2}\\s*(?:${MONTHS_BN})(?:\\s*${DIGIT}{4})?(?:\\s*(?:এর|-এর)?\\s*(?:মধ্যে|আগে))?`,
    `(?:${MONTHS_BN})(?:ের|-এর)?\\s*(?:শেষে|মধ্যে)`,
    `${DIGIT}+\\s*(?:दिन|हफ़्ते|हफ्ते|सप्ताह|महीने)\\s*(?:में|के अंदर|के भीतर)`,
    `${DIGIT}+\\s*(?:দিনের|সপ্তাহের|মাসের)\\s*মধ্যে`,
    `(?:अगले|इस)\\s*(?:हफ़्ते|हफ्ते|सप्ताह|महीने)`,
    `(?:আগামী|পরের|এই)\\s*(?:সপ্তাহে|মাসে)`,
    `${B}\\d+\\s*(?:din|hafte|mahine)\\s*(?:me|mein|main|ke andar)${E}`,
    `${B}(?:agle|is)\\s+(?:hafte|mahine)${E}`,
  ].join("|"),
  "iu",
);

interface Rule {
  topic: TopicId;
  re: RegExp;
}

const RULES: Rule[] = [
  {
    topic: "budget",
    re: /(?:[$£€₹৳]\s?\d|\b\d[\d,.]*\s?(?:usd|eur|gbp|dollars|pounds|euros|inr|rs|rupees?|rupaye|taka)\b|\brs\.?\s?\d|\bbudget\b|बजट|रुपये|रुपए|বাজেট|টাকা)/iu,
  },
  { topic: "deadline", re: DATE_PATTERN },
  { topic: "deadline", re: DATE_PATTERN_INDIC },
  {
    topic: "done",
    re: /\b(?:done when|finished when|complete when|sign[- ]off|signoff|acceptance|approve[sd]?|approval|hand ?over|handover|launch(?:ed)? and|live and|considered done)\b|पूरा माना|मंज़ूरी|मंजूरी|অনুমোদন|শেষ ধরা/iu,
  },
  // App-specific topics (tried first for apps).
  { topic: "store", re: w("play ?store|app ?store|google play|publish(?:ed|ing)?|developer account|प्ले स्टोर|ऐप स्टोर|প্লে স্টোর|অ্যাপ স্টোর") },
  { topic: "offline", re: w("offline|without (?:the )?internet|no internet|ऑफ़लाइन|ऑफलाइन|बिना इंटरनेट|অফলাইন|ইন্টারনেট ছাড়া") },
  {
    topic: "login",
    re: w("log ?in|login|sign ?up|sign ?in|user accounts?|accounts?|register|registration|otp|लॉगिन|लॉग इन|साइन अप|লগইন|লগ ইন|সাইন আপ"),
  },
  {
    topic: "app_platforms",
    re: w("android|ios|iphone|ipad|both platforms|एंड्रॉइड|एंड्रॉयड|आईफोन|অ্যান্ড্রয়েড|আইফোন"),
  },
  // Design-job topics.
  { topic: "revisions", re: w("revisions?|rounds? of (?:changes|edits|revisions)|changes included|रिविज़न|रिवीजन|बदलाव|রিভিশন|পরিবর্তন") },
  {
    topic: "source_files",
    re: w("source files?|editable(?: files?)?|open files?|(?:psd|ai|figma|fig|sketch|indd|eps) files?|सोर्स फ़ाइल|सोर्स फाइल|সোর্স ফাইল"),
  },
  {
    topic: "formats",
    re: new RegExp(
      `${B}(?:png|jpe?g|svg|pdf|print(?:able)?|a[3-5]|instagram (?:post|story|reel)s?|facebook (?:post|cover)|banner sizes?|formats?|sizes?|फ़ॉर्मेट|फॉर्मेट|साइज़|साइज|ফরম্যাট|সাইজ)${E}|${DIGIT}+\\s?[x×]\\s?${DIGIT}+`,
      "iu",
    ),
  },
  {
    topic: "brand_assets",
    re: w("(?:our|my|the|existing) (?:logo|brand(?:ing)?|brand colou?rs|colou?rs|fonts?|style ?guide)|brand (?:colou?rs|guide|guidelines|assets|kit)|style ?guide|हमारा लोगो|ब्रांड|আমাদের লোগো|ব্র্যান্ড"),
  },
  // Content-writing topics.
  {
    topic: "word_count",
    re: new RegExp(`${DIGIT}[\\d,]*\\s*(?:-\\s*${DIGIT}+\\s*)?(?:words?|शब्द|শব্দ)${E}|${B}word count${E}`, "iu"),
  },
  {
    topic: "pieces",
    re: new RegExp(
      `${B}(?:${DIGIT}+|one|two|three|four|five|six|seven|eight|nine|ten|twelve|twenty)\\s+(?:(?:blog |seo )?articles?|(?:blog |social media |instagram )?posts?|pieces|captions|product descriptions|newsletters?|scripts?|लेख|पोस्ट|আর্টিকেল|পোস্ট|লেখা)${E}`,
      "iu",
    ),
  },
  { topic: "tone", re: w("tone|friendly|formal|informal|casual|funny|witty|conversational|टोन|लहजा|টোন") },
  { topic: "seo", re: w("seo|keywords?|rank(?:ing)?|google search|कीवर्ड|কিওয়ার্ড") },
  // General topics.
  {
    topic: "content",
    re: /\b(?:i|we|i'll|we'll|i will|we will|client|you|you'll|you will|they)\b[^.\n]{0,30}\b(?:provide|supply|send|write|give|deliver|hand over|upload|share)\b|\b(?:copy ?writing|copywriting|content|photos?|images?|text)\b[^.\n]{0,25}\b(?:provided|supplied|ready|from us|from me|by us|by me)\b|(?:हम|मैं)[^।.\n]{0,30}(?:देंगे|दूँगा|दूंगा|दूँगी|दूंगी|भेजेंगे|भेजूँगा)|(?:আমরা|আমি)[^।.\n]{0,30}(?:দেব|দেবো|পাঠাব|পাঠাবো|দিয়ে দেব)|\b(?:hum|main)\b[^.\n]{0,30}\b(?:denge|dunga|dungi|bhejenge)\b/iu,
  },
  {
    topic: "pages",
    re: new RegExp(
      `\\b(?:\\d+|one|two|three|four|five|six|seven|eight|nine|ten)\\s+(?:pages?|screens?|sections?)\\b|\\b(?:home|about(?: us)?|contact(?: us)?|services|pricing|faq|blog|portfolio|gallery|team|menu|landing|product|checkout)\\s+(?:page|screen)s?\\b|${DIGIT}+\\s*(?:पेज|पन्ने|পেজ|পাতা)${E}`,
      "iu",
    ),
  },
  {
    topic: "audience",
    re: /\b(?:audience|target(?:ing|ed)?|aimed at|for (?:our |my )?(?:customers|clients|students|parents|kids|children|teens|seniors|patients|members|users|visitors|tourists|businesses|small businesses|professionals|developers|staff|employees|readers))\b|(?:ग्राहकों|छात्रों|बच्चों|युवाओं|महिलाओं) के लिए|(?:ক্রেতাদের|ছাত্রছাত্রীদের|শিশুদের|তরুণদের) জন্য/iu,
  },
  {
    topic: "design",
    re: /\b(?:logo|brand(?:ing)?|colou?rs?|palette|font|typography|style ?guide|figma|mock-?ups?|wireframes?|dark mode|theme)\b|लोगो|रंग|লোগো|রং/iu,
  },
  {
    topic: "platform",
    re: /\b(?:wordpress|shopify|wix|squarespace|webflow|react|next\.?js|vue|angular|django|laravel|php|node|ios|android|iphone|flutter|react native|aws|vercel|netlify|hosting|domain|windows|mac(?:os)?|linux|chrome extension|cms)\b|होस्टिंग|डोमेन|হোস্টিং|ডোমেইন/iu,
  },
];

/** Topics an app/design/content "feature"-like quote may really be about. */
const FEATURE_LIKE: TopicId[] = ["login", "offline", "store"];

/** Decide the topic of a verified Confirmed item. */
export function classifyItem(kind: ExtractKind, quote: string, type: ProjectType = "website"): TopicId {
  const typeTopics = requiredTopics(type);
  const byKind = topicForKind(kind, type);
  // What is being built has no keyword rule of its own: "a logo" as the
  // deliverable must stay a deliverable.
  if (byKind === "deliverable") return byKind;
  if (byKind === "features") {
    // "log in" is a feature for a website but its own decision for an app.
    const own = RULES.find((r) => FEATURE_LIKE.includes(r.topic) && typeTopics.includes(r.topic) && r.re.test(quote));
    return own ? own.topic : byKind;
  }
  // If the hint's own rule agrees, keep it.
  if (RULES.some((r) => r.topic === byKind && r.re.test(quote))) return byKind;
  // Rules for this type's key decisions first, then the rest.
  const ordered = [
    ...RULES.filter((r) => typeTopics.includes(r.topic)),
    ...RULES.filter((r) => !typeTopics.includes(r.topic) && !isTypeSpecific(r.topic)),
  ];
  for (const rule of ordered) {
    if (rule.re.test(quote)) return rule.topic;
  }
  return byKind;
}

/** Topics that only make sense for one project type. */
function isTypeSpecific(topic: TopicId): boolean {
  return [
    "app_platforms",
    "login",
    "offline",
    "store",
    "formats",
    "revisions",
    "source_files",
    "brand_assets",
    "pieces",
    "word_count",
    "tone",
    "seo",
  ].includes(topic);
}
