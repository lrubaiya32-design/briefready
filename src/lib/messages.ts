/**
 * Ready-to-send messages with the client questions: a short, polite WhatsApp
 * message and an email (subject + body). Fixed templates in the language the
 * questions are written in; no AI.
 */
import type { Lang } from "./lang";

export interface MessageInput {
  lang: Lang;
  /** Project name; "" means "your project". */
  title: string;
  questions: string[];
  /** The answer link, when one was made. */
  link?: string;
}

interface Template {
  project: (title: string) => string;
  waGreeting: (project: string) => string;
  waLink: string;
  waThanks: string;
  subject: (project: string) => string;
  subjectLabel: string;
  emailGreeting: string;
  emailIntro: (project: string) => string;
  emailLink: string;
  emailOrReply: string;
  emailNoLink: string;
  signOff: string;
}

const T: Record<Lang, Template> = {
  en: {
    project: (t) => (t ? `“${t}”` : "your project"),
    waGreeting: (p) =>
      `Hi! 👋 Thank you for your message about ${p}. Before I start, could you please answer a few quick questions?`,
    waLink: "You can also answer here, one question at a time:",
    waThanks: "Thank you!",
    subjectLabel: "Subject",
    subject: (p) => `A few questions about ${p}`,
    emailGreeting: "Hello,",
    emailIntro: (p) =>
      `Thank you for your message about ${p}. Before I start, I need a few details so the work matches exactly what you want:`,
    emailLink: "You can answer each question in this simple form:",
    emailOrReply: "Or simply reply to this email.",
    emailNoLink: "You can simply reply to this email with your answers.",
    signOff: "Best regards,",
  },
  hi: {
    project: (t) => (t ? `“${t}”` : "आपके प्रोजेक्ट"),
    waGreeting: (p) =>
      `नमस्ते! 🙏 ${p} के बारे में आपके संदेश के लिए धन्यवाद। काम शुरू करने से पहले, कृपया इन कुछ सवालों के जवाब दे दीजिए:`,
    waLink: "आप यहाँ एक-एक करके भी जवाब दे सकते हैं:",
    waThanks: "धन्यवाद!",
    subjectLabel: "विषय",
    subject: (p) => `${p} के बारे में कुछ सवाल`,
    emailGreeting: "नमस्ते,",
    emailIntro: (p) =>
      `${p} के बारे में आपके संदेश के लिए धन्यवाद। काम शुरू करने से पहले मुझे कुछ जानकारी चाहिए, ताकि काम ठीक वैसा ही हो जैसा आप चाहते हैं:`,
    emailLink: "आप इस आसान फ़ॉर्म में हर सवाल का जवाब दे सकते हैं:",
    emailOrReply: "या सीधे इस ईमेल का जवाब दें।",
    emailNoLink: "आप अपने जवाब सीधे इस ईमेल के जवाब में भेज सकते हैं।",
    signOff: "सादर,",
  },
  bn: {
    project: (t) => (t ? `“${t}”` : "আপনার প্রজেক্ট"),
    waGreeting: (p) =>
      `নমস্কার! 🙏 ${p} নিয়ে আপনার বার্তার জন্য ধন্যবাদ। কাজ শুরু করার আগে অনুগ্রহ করে এই কয়েকটি প্রশ্নের উত্তর দিন:`,
    waLink: "এখানে একটি একটি করেও উত্তর দিতে পারেন:",
    waThanks: "ধন্যবাদ!",
    subjectLabel: "বিষয়",
    subject: (p) => `${p} নিয়ে কয়েকটি প্রশ্ন`,
    emailGreeting: "নমস্কার,",
    emailIntro: (p) =>
      `${p} নিয়ে আপনার বার্তার জন্য ধন্যবাদ। কাজ শুরু করার আগে কিছু তথ্য দরকার, যাতে কাজটি ঠিক আপনার চাওয়া মতো হয়:`,
    emailLink: "এই সহজ ফর্মে প্রতিটি প্রশ্নের উত্তর দিতে পারেন:",
    emailOrReply: "অথবা সরাসরি এই ইমেলের উত্তর দিন।",
    emailNoLink: "আপনার উত্তরগুলো সরাসরি এই ইমেলের উত্তরে পাঠাতে পারেন।",
    signOff: "শুভেচ্ছা সহ,",
  },
};

function numbered(questions: string[]): string {
  return questions.map((q, i) => `${i + 1}. ${q.trim()}`).join("\n");
}

/** A short WhatsApp message: greeting, numbered questions, the link if any, thanks. */
export function whatsappMessage(m: MessageInput): string {
  const t = T[m.lang];
  const parts = [t.waGreeting(t.project(m.title.trim())), numbered(m.questions)];
  if (m.link) parts.push(`${t.waLink}\n${m.link}`);
  parts.push(t.waThanks);
  return parts.join("\n\n");
}

export function emailSubject(m: MessageInput): string {
  const t = T[m.lang];
  return t.subject(t.project(m.title.trim()));
}

/** A polite email: subject line, greeting, numbered questions, the link if any, sign-off. */
export function emailMessage(m: MessageInput): string {
  const t = T[m.lang];
  const parts = [
    `${t.subjectLabel}: ${emailSubject(m)}`,
    t.emailGreeting,
    t.emailIntro(t.project(m.title.trim())),
    numbered(m.questions),
    m.link ? `${t.emailLink}\n${m.link}\n${t.emailOrReply}` : t.emailNoLink,
    t.signOff,
  ];
  return parts.join("\n\n");
}
