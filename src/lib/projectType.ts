import { PROJECT_TYPES, type ProjectType } from "./topics";

/**
 * Project-type detection. Code decides with keyword rules (English, Hindi,
 * Bengali, and Hindi/Bengali in Latin letters). The AI's suggestion is only
 * a hint: it is used when no keyword matches, or to break a tie.
 */

const B = "(?<![\\p{L}\\p{M}\\p{N}])";
const E = "(?![\\p{L}\\p{M}\\p{N}])";

interface Signal {
  re: RegExp;
  /** Strong signals name the deliverable itself ("website", "logo"). */
  weight: number;
}

const sig = (words: string, weight = 2): Signal => ({ re: new RegExp(`${B}(?:${words})${E}`, "giu"), weight });

const SIGNALS: Record<Exclude<ProjectType, "other">, Signal[]> = {
  website: [
    sig("websites?|web ?sites?|web ?pages?|landing pages?|online (?:store|shop)|e-?commerce|webshop|wordpress|shopify|wix|squarespace|webflow"),
    sig("वेबसाइट|वेब साइट|वेबपेज|ওয়েবসাইট|ওয়েব সাইট|ওয়েবপেজ|website banana|website chahiye"),
    sig(
      "ऑनलाइन (?:स्टोर|शॉप|दुकान)|ई-?कॉमर्स|অনলাইন (?:স্টোর|শপ|দোকান)|ই-?কমার্স|online (?:dukaan|dukan)",
    ),
    sig("site|domain|hosting|homepage|home page|डोमेन|होस्टिंग|ডোমেইন|হোস্টিং", 1),
  ],
  app: [
    sig("(?:mobile |android |ios |iphone |phone )?apps?|application|play ?store|app ?store|apk"),
    sig("ऐप|एप|एप्लिकेशन|ऐप्लिकेशन|মোবাইল অ্যাপ|অ্যাপ|অ্যাপ্লিকেশন"),
    sig("android|ios|iphone|एंड्रॉइड|एंड्रॉयड|अँड्रॉइड|অ্যান্ড্রয়েড|আইফোন", 1),
  ],
  design: [
    sig("logos?|posters?|flyers?|banners?|brochures?|business cards?|visiting cards?|brand identity|branding|illustrations?|thumbnails?|packaging|label design|menu card|invitation card|social media (?:graphics|creatives)|creatives"),
    sig("लोगो|पोस्टर|बैनर|ब्रोशर|विज़िटिंग कार्ड|विजिटिंग कार्ड|লোগো|পোস্টার|ব্যানার|ব্রোশিওর|ভিজিটিং কার্ড"),
    sig("design|designer|graphic|graphics|डिज़ाइन|डिजाइन|ডিজাইন|ग्राफ़िक|গ্রাফিক", 1),
  ],
  content: [
    sig("articles?|blog posts?|copywriting|copy ?writer|content writ(?:ing|er)|captions|product descriptions|newsletters?|scripts?|ebooks?|press release|word count"),
    sig("लेख|आर्टिकल|ब्लॉग पोस्ट|कंटेंट राइटिंग|কন্টেন্ট রাইটিং|আর্টিকেল|প্রবন্ধ|ব্লগ পোস্ট|ক্যাপশন"),
    sig("write|writing|writer|words|seo|लिखना|लिखने|লেখা|লিখতে", 1),
  ],
};

export interface TypeDecision {
  type: ProjectType;
  source: "keywords" | "ai" | "default";
  /** The words that decided it (as written in the request). */
  keywords: string[];
  scores: Record<ProjectType, number>;
}

export function detectProjectType(text: string, aiHint?: ProjectType): TypeDecision {
  const scores: Record<ProjectType, number> = { website: 0, app: 0, design: 0, content: 0, other: 0 };
  const found: Record<ProjectType, string[]> = { website: [], app: [], design: [], content: [], other: [] };
  const src = text.normalize("NFC");

  for (const type of Object.keys(SIGNALS) as Array<keyof typeof SIGNALS>) {
    const seen = new Set<string>();
    for (const s of SIGNALS[type]) {
      for (const m of src.matchAll(s.re)) {
        const word = m[0].toLowerCase();
        if (seen.has(word)) continue;
        seen.add(word);
        scores[type] += s.weight;
        found[type].push(m[0]);
      }
    }
  }
  // "web app" is an app, not a website. Ties go to the AI hint if it is one of
  // the tied types, otherwise to the first type in PROJECT_TYPES order.
  if (/\bweb ?apps?\b/i.test(src)) scores.website = Math.max(0, scores.website - 2);

  const best = Math.max(...PROJECT_TYPES.map((t) => scores[t]));
  if (best <= 0) {
    if (aiHint && aiHint !== "other") return { type: aiHint, source: "ai", keywords: [], scores };
    return { type: "other", source: "default", keywords: [], scores };
  }
  const tied = PROJECT_TYPES.filter((t) => scores[t] === best);
  const type = aiHint && tied.includes(aiHint) ? aiHint : tied[0];
  return { type, source: "keywords", keywords: found[type], scores };
}
