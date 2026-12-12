import type { Lang } from "./lang";

/** Words on the client's answer page, in the language of the questions. No technical words. */
export interface AnswerPageText {
  heading: string;
  intro: string;
  projectLabel: string;
  answerLabel: (n: number) => string;
  dontKnow: string;
  placeholder: string;
  saved: string;
  create: string;
  ready: string;
  readyHint: string;
  copyLink: string;
  copyText: string;
  longWarning: string;
  tooLong: string;
  noneAnswered: string;
  edit: string;
  brokenHeading: string;
  noLink: string;
  privacy: string;
  answeredCount: (done: number, total: number) => string;
}

const EN: AnswerPageText = {
  heading: "A few questions about your project",
  intro:
    "Your freelancer needs a few answers before they can start. Answer what you can. If you are not sure yet, tick “I don't know yet”.",
  projectLabel: "Project",
  answerLabel: (n) => `Your answer to question ${n}`,
  dontKnow: "I don't know yet",
  placeholder: "Type your answer here",
  saved: "Your answers are saved on this device until you send them.",
  create: "I'm done: make my send-back link",
  ready: "Your answers are ready",
  readyHint:
    "Copy this link and send it back to your freelancer (for example by WhatsApp or email). It contains your answers.",
  copyLink: "Copy link",
  copyText: "Copy answers as text",
  longWarning:
    "This link is long. Some apps cut long links: if your freelancer cannot open it, send the answers as text instead.",
  tooLong: "Your answers are too long for a link. Please copy them as text and send that instead.",
  noneAnswered: "Please answer at least one question, or tick “I don't know yet”.",
  edit: "Change my answers",
  brokenHeading: "This link could not be opened",
  noLink: "This page needs the full link your freelancer sent you. Ask them to send it again.",
  privacy: "Your answers stay inside the link. Nothing is stored on a server.",
  answeredCount: (d, t) => `${d} of ${t} answered`,
};

const HI: AnswerPageText = {
  heading: "आपके प्रोजेक्ट के बारे में कुछ सवाल",
  intro:
    "काम शुरू करने से पहले आपके फ्रीलांसर को कुछ जवाब चाहिए। जितना पता हो, उतना लिखें। अगर अभी पक्का नहीं है, तो “अभी पता नहीं” चुनें।",
  projectLabel: "प्रोजेक्ट",
  answerLabel: (n) => `सवाल ${n} का आपका जवाब`,
  dontKnow: "अभी पता नहीं",
  placeholder: "अपना जवाब यहाँ लिखें",
  saved: "भेजने तक आपके जवाब इसी डिवाइस पर सेव रहते हैं।",
  create: "हो गया: वापस भेजने का लिंक बनाएँ",
  ready: "आपके जवाब तैयार हैं",
  readyHint: "यह लिंक कॉपी करके अपने फ्रीलांसर को भेजें (जैसे WhatsApp या ईमेल से)। इसमें आपके जवाब हैं।",
  copyLink: "लिंक कॉपी करें",
  copyText: "जवाब टेक्स्ट में कॉपी करें",
  longWarning: "यह लिंक लंबा है। कुछ ऐप लंबे लिंक काट देते हैं: अगर लिंक न खुले, तो जवाब टेक्स्ट में भेजें।",
  tooLong: "आपके जवाब लिंक के लिए बहुत लंबे हैं। कृपया उन्हें टेक्स्ट में कॉपी करके भेजें।",
  noneAnswered: "कम से कम एक सवाल का जवाब दें, या “अभी पता नहीं” चुनें।",
  edit: "जवाब बदलें",
  brokenHeading: "यह लिंक खुल नहीं सका",
  noLink: "इस पेज के लिए फ्रीलांसर का भेजा पूरा लिंक चाहिए। उनसे लिंक दोबारा भेजने को कहें।",
  privacy: "आपके जवाब सिर्फ़ लिंक के अंदर रहते हैं। किसी सर्वर पर कुछ सेव नहीं होता।",
  answeredCount: (d, t) => `${t} में से ${d} के जवाब दिए`,
};

const BN: AnswerPageText = {
  heading: "আপনার প্রজেক্ট নিয়ে কয়েকটি প্রশ্ন",
  intro:
    "কাজ শুরু করার আগে আপনার ফ্রিল্যান্সারের কয়েকটি উত্তর দরকার। যতটা জানেন, লিখুন। এখনও নিশ্চিত না হলে “এখনও জানি না” বেছে নিন।",
  projectLabel: "প্রজেক্ট",
  answerLabel: (n) => `প্রশ্ন ${n}-এর উত্তর`,
  dontKnow: "এখনও জানি না",
  placeholder: "আপনার উত্তর এখানে লিখুন",
  saved: "পাঠানো পর্যন্ত আপনার উত্তর এই ডিভাইসেই সেভ থাকবে।",
  create: "শেষ: ফেরত পাঠানোর লিংক তৈরি করুন",
  ready: "আপনার উত্তর তৈরি",
  readyHint: "এই লিংকটি কপি করে আপনার ফ্রিল্যান্সারকে পাঠান (যেমন WhatsApp বা ইমেলে)। এতে আপনার উত্তর আছে।",
  copyLink: "লিংক কপি করুন",
  copyText: "উত্তর টেক্সট হিসেবে কপি করুন",
  longWarning: "লিংকটি লম্বা। কিছু অ্যাপ লম্বা লিংক কেটে দেয়: লিংক না খুললে উত্তর টেক্সট হিসেবে পাঠান।",
  tooLong: "আপনার উত্তর লিংকের জন্য খুব লম্বা। টেক্সট হিসেবে কপি করে পাঠান।",
  noneAnswered: "অন্তত একটি প্রশ্নের উত্তর দিন, অথবা “এখনও জানি না” বেছে নিন।",
  edit: "উত্তর বদলান",
  brokenHeading: "লিংকটি খোলা যায়নি",
  noLink: "এই পেজের জন্য ফ্রিল্যান্সারের পাঠানো পুরো লিংক দরকার। তাঁকে আবার পাঠাতে বলুন।",
  privacy: "আপনার উত্তর শুধু লিংকের ভেতরেই থাকে। কোনো সার্ভারে কিছু সেভ হয় না।",
  answeredCount: (d, t) => `${t}টির মধ্যে ${d}টির উত্তর দেওয়া হয়েছে`,
};

export const ANSWER_PAGE_TEXT: Record<Lang, AnswerPageText> = { en: EN, hi: HI, bn: BN };
