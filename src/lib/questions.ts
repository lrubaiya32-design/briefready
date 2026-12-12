import type { Lang } from "./lang";
import type { ProjectType, TopicId } from "./topics";

/**
 * Fixed, plain client questions per key decision, in English, Hindi and
 * Bengali. Code uses them in demo mode, when the AI skips a question, and
 * when the user switches the question language.
 */

type Table = Record<TopicId, string>;

const EN = (deliverable: string): Table => ({
  deadline: `What date does the ${deliverable} need to go live?`,
  done: `How will we both know the ${deliverable} is finished? What must be working for you to sign it off?`,
  deliverable: "What exactly should be built or delivered (for example a website, app, logo or document)?",
  pages: "Which pages or screens do you need?",
  features: "What are the main things people must be able to do with it?",
  content: "Who will provide the text, images and other content, and when?",
  audience: "Who is it for? Who are the main users or customers?",
  design: "Do you have a logo, brand colours, or examples of designs you like?",
  platform: "Are there any platform, hosting or technology requirements?",
  app_platforms: "Should the app work on Android, iPhone (iOS), or both?",
  login: "Do users need to sign up and log in? If yes, how (email, phone number, Google)?",
  offline: "Does the app need to work without an internet connection?",
  store: "Should the app be published on Google Play and the Apple App Store? Whose developer accounts will we use?",
  formats: "Which formats and sizes do you need (for example print, Instagram post, website banner)?",
  revisions: "How many rounds of changes (revisions) are included?",
  source_files: "Do you need the editable source files (for example Figma, AI or PSD) as well as the final images?",
  brand_assets: "Do you have a logo, brand colours or fonts that must be used? Please share them.",
  pieces: "How many pieces do you need (for example how many articles or posts)?",
  word_count: "How long should each piece be (how many words)?",
  tone: "What tone should the writing have (for example friendly, formal or fun)?",
  seo: "Are there keywords the text should rank for on Google?",
  budget: "What budget do you have for this?",
  other: "Is there anything else we should agree on before starting?",
});

const HI: Table = {
  deadline: "प्रोजेक्ट किस तारीख तक पूरा और लाइव होना चाहिए?",
  done: "हम दोनों कैसे जानेंगे कि प्रोजेक्ट पूरा हो गया? मंज़ूरी देने से पहले क्या-क्या काम करना चाहिए?",
  deliverable: "ठीक-ठीक क्या बनाना या देना है (जैसे वेबसाइट, ऐप, लोगो या कोई दस्तावेज़)?",
  pages: "आपको कौन-कौन से पेज या स्क्रीन चाहिए?",
  features: "लोग इससे मुख्य रूप से क्या-क्या कर पाएँ?",
  content: "टेक्स्ट, फ़ोटो और बाकी कंटेंट कौन देगा, और कब तक?",
  audience: "यह किसके लिए है? मुख्य यूज़र या ग्राहक कौन हैं?",
  design: "क्या आपके पास लोगो, ब्रांड के रंग, या पसंद के डिज़ाइन के उदाहरण हैं?",
  platform: "क्या प्लेटफ़ॉर्म, होस्टिंग या टेक्नोलॉजी को लेकर कोई ज़रूरत है?",
  app_platforms: "ऐप Android पर चाहिए, iPhone (iOS) पर, या दोनों पर?",
  login: "क्या यूज़र्स को साइन अप और लॉग इन करना होगा? अगर हाँ, तो कैसे (ईमेल, फ़ोन नंबर, Google)?",
  offline: "क्या ऐप को बिना इंटरनेट के भी चलना चाहिए?",
  store: "क्या ऐप को Google Play और Apple App Store पर पब्लिश करना है? किसके डेवलपर अकाउंट से?",
  formats: "आपको कौन-से फ़ॉर्मेट और साइज़ चाहिए (जैसे प्रिंट, Instagram पोस्ट, वेबसाइट बैनर)?",
  revisions: "कितने राउंड के बदलाव (रिविज़न) शामिल हैं?",
  source_files: "क्या आपको फ़ाइनल इमेज के साथ एडिट करने लायक सोर्स फ़ाइलें (जैसे Figma, AI या PSD) भी चाहिए?",
  brand_assets: "क्या कोई लोगो, ब्रांड के रंग या फ़ॉन्ट हैं जिनका इस्तेमाल ज़रूरी है? कृपया उन्हें भेजें।",
  pieces: "आपको कुल कितने लेख या पोस्ट चाहिए?",
  word_count: "हर लेख या पोस्ट कितना लंबा होना चाहिए (कितने शब्द)?",
  tone: "लिखने का टोन कैसा होना चाहिए (जैसे दोस्ताना, औपचारिक या मज़ेदार)?",
  seo: "क्या कोई कीवर्ड हैं जिन पर टेक्स्ट को Google में रैंक करना चाहिए?",
  budget: "इस काम के लिए आपका बजट कितना है?",
  other: "शुरू करने से पहले क्या कुछ और तय करना है?",
};

const BN: Table = {
  deadline: "প্রজেক্টটি কোন তারিখের মধ্যে শেষ করে চালু (লাইভ) করতে হবে?",
  done: "প্রজেক্ট শেষ হয়েছে কিনা আমরা দুজনে কীভাবে বুঝব? অনুমোদনের আগে কী কী কাজ করতে হবে?",
  deliverable: "ঠিক কী তৈরি বা জমা দিতে হবে (যেমন ওয়েবসাইট, অ্যাপ, লোগো বা কোনো ডকুমেন্ট)?",
  pages: "আপনার কোন কোন পেজ বা স্ক্রিন দরকার?",
  features: "মানুষ এটি দিয়ে মূলত কী কী করতে পারবে?",
  content: "লেখা, ছবি আর অন্যান্য কনটেন্ট কে দেবে, আর কবে দেবে?",
  audience: "এটি কাদের জন্য? প্রধান ব্যবহারকারী বা গ্রাহক কারা?",
  design: "আপনার কাছে কি লোগো, ব্র্যান্ডের রং, বা পছন্দের ডিজাইনের উদাহরণ আছে?",
  platform: "প্ল্যাটফর্ম, হোস্টিং বা প্রযুক্তি নিয়ে কোনো শর্ত আছে কি?",
  app_platforms: "অ্যাপটি Android-এ লাগবে, iPhone (iOS)-এ, নাকি দুটোতেই?",
  login: "ব্যবহারকারীদের কি সাইন আপ আর লগ ইন করতে হবে? হলে কীভাবে (ইমেল, ফোন নম্বর, Google)?",
  offline: "ইন্টারনেট ছাড়াও কি অ্যাপটি চলতে হবে?",
  store: "অ্যাপটি কি Google Play আর Apple App Store-এ প্রকাশ করতে হবে? কার ডেভেলপার অ্যাকাউন্ট থেকে?",
  formats: "কোন কোন ফরম্যাট আর সাইজ লাগবে (যেমন প্রিন্ট, Instagram পোস্ট, ওয়েবসাইট ব্যানার)?",
  revisions: "কত রাউন্ড পরিবর্তন (রিভিশন) এর মধ্যে ধরা আছে?",
  source_files: "চূড়ান্ত ছবির সঙ্গে কি এডিট করার মতো সোর্স ফাইলও (যেমন Figma, AI বা PSD) লাগবে?",
  brand_assets: "কোনো লোগো, ব্র্যান্ডের রং বা ফন্ট কি ব্যবহার করতেই হবে? থাকলে পাঠিয়ে দিন।",
  pieces: "মোট কতগুলো লেখা বা পোস্ট লাগবে?",
  word_count: "প্রতিটি লেখা কত বড় হবে (কত শব্দ)?",
  tone: "লেখার ধরন কেমন হবে (যেমন বন্ধুত্বপূর্ণ, আনুষ্ঠানিক বা মজার)?",
  seo: "Google-এ র‍্যাংক করার জন্য কোনো নির্দিষ্ট কিওয়ার্ড আছে কি?",
  budget: "এই কাজের জন্য আপনার বাজেট কত?",
  other: "শুরু করার আগে আর কিছু ঠিক করে নেওয়ার আছে কি?",
};

/** Deadline wording for jobs that are handed over, not launched. */
const HANDOVER_DEADLINE: Record<Lang, string> = {
  en: "By what date do you need the finished work?",
  hi: "आपको तैयार काम किस तारीख तक चाहिए?",
  bn: "তৈরি কাজটি আপনার কোন তারিখের মধ্যে দরকার?",
};

/** Hosting/domain wording for websites. */
const WEBSITE_PLATFORM: Record<Lang, string> = {
  en: "Do you already have a domain and hosting, or a platform you want to use (for example WordPress)?",
  hi: "क्या आपके पास पहले से डोमेन और होस्टिंग है, या कोई प्लेटफ़ॉर्म (जैसे WordPress) चाहिए?",
  bn: "আপনার কি আগে থেকেই ডোমেইন আর হোস্টিং আছে, নাকি কোনো প্ল্যাটফর্ম (যেমন WordPress) চান?",
};

/** "You said X. What does that mean in practice?" */
export function vagueFollowUp(quotes: string[], lang: Lang): string {
  if (quotes.length === 0) return "";
  const q = quotes.map((x) => `"${x}"`);
  if (lang === "hi") return ` आपने ${q.join(" और ")} कहा। इसका ठीक-ठीक मतलब क्या है?`;
  if (lang === "bn") return ` আপনি ${q.join(" আর ")} বলেছেন। এর মানে ঠিক কী?`;
  return ` You said ${q.join(" and ")}. What does that mean in practice?`;
}

export function baseQuestion(
  topic: TopicId,
  lang: Lang = "en",
  deliverable = "project",
  type: ProjectType = "website",
): string {
  if (topic === "deadline" && (type === "design" || type === "content")) return HANDOVER_DEADLINE[lang];
  if (topic === "platform" && type === "website") return WEBSITE_PLATFORM[lang];
  if (lang === "hi") return HI[topic];
  if (lang === "bn") return BN[topic];
  return EN(deliverable)[topic];
}
