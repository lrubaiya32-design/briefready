import { describe, expect, it } from "vitest";
import { emailMessage, emailSubject, whatsappMessage } from "@/lib/messages";

const Q = ["When should it go live?", "Who provides the photos?"];
const LINK = "https://briefready.example/answer#q=abc";

describe("Copy for WhatsApp / Copy for email", () => {
  it("English WhatsApp: greeting, numbered questions, link, thanks", () => {
    const m = whatsappMessage({ lang: "en", title: "Bakery site", questions: Q, link: LINK });
    expect(m).toBe(
      [
        "Hi! 👋 Thank you for your message about “Bakery site”. Before I start, could you please answer a few quick questions?",
        "1. When should it go live?\n2. Who provides the photos?",
        `You can also answer here, one question at a time:\n${LINK}`,
        "Thank you!",
      ].join("\n\n"),
    );
  });

  it("English email: subject, greeting, questions, link, sign-off", () => {
    const m = emailMessage({ lang: "en", title: "Bakery site", questions: Q, link: LINK });
    const parts = m.split("\n\n");
    expect(parts[0]).toBe("Subject: A few questions about “Bakery site”");
    expect(parts[1]).toBe("Hello,");
    expect(parts[3]).toBe("1. When should it go live?\n2. Who provides the photos?");
    expect(parts[4]).toContain(LINK);
    expect(parts[4]).toContain("Or simply reply to this email.");
    expect(parts.at(-1)).toBe("Best regards,");
    expect(emailSubject({ lang: "en", title: "", questions: Q })).toBe("A few questions about your project");
  });

  it("without a link: no link line, and the email asks for a reply instead", () => {
    const wa = whatsappMessage({ lang: "en", title: "", questions: Q });
    expect(wa).not.toContain("http");
    expect(wa).toContain("your project");
    expect(emailMessage({ lang: "en", title: "", questions: Q })).toContain(
      "You can simply reply to this email with your answers.",
    );
  });

  it("Hindi: polite greeting, Devanagari text, numbered questions, link, sign-off", () => {
    const qs = ["वेबसाइट कब तक चाहिए?", "फोटो कौन देगा?"];
    const wa = whatsappMessage({ lang: "hi", title: "", questions: qs, link: LINK });
    expect(wa.startsWith("नमस्ते! 🙏 आपके प्रोजेक्ट के बारे में")).toBe(true);
    expect(wa).toContain("1. वेबसाइट कब तक चाहिए?\n2. फोटो कौन देगा?");
    expect(wa).toContain(LINK);
    expect(wa.endsWith("धन्यवाद!")).toBe(true);
    const mail = emailMessage({ lang: "hi", title: "बेकरी वेबसाइट", questions: qs, link: LINK });
    expect(mail.startsWith("विषय: “बेकरी वेबसाइट” के बारे में कुछ सवाल")).toBe(true);
    expect(mail.split("\n\n")[1]).toBe("नमस्ते,");
    expect(mail.endsWith("सादर,")).toBe(true);
  });

  it("Bengali: polite greeting, Bengali text, numbered questions, link, sign-off", () => {
    const qs = ["কবে লাগবে?", "ছবি কে দেবে?"];
    const wa = whatsappMessage({ lang: "bn", title: "দোকানের ওয়েবসাইট", questions: qs, link: LINK });
    expect(wa.startsWith("নমস্কার! 🙏 “দোকানের ওয়েবসাইট” নিয়ে")).toBe(true);
    expect(wa).toContain("1. কবে লাগবে?\n2. ছবি কে দেবে?");
    expect(wa).toContain(LINK);
    expect(wa.endsWith("ধন্যবাদ!")).toBe(true);
    const mail = emailMessage({ lang: "bn", title: "", questions: qs });
    expect(mail.startsWith("বিষয়: আপনার প্রজেক্ট নিয়ে কয়েকটি প্রশ্ন")).toBe(true);
    expect(mail).toContain("সরাসরি এই ইমেলের উত্তরে");
    expect(mail.endsWith("শুভেচ্ছা সহ,")).toBe(true);
  });

  it("trims names and questions", () => {
    const m = whatsappMessage({ lang: "en", title: "  Site  ", questions: ["  Why?  "] });
    expect(m).toContain("“Site”");
    expect(m).toContain("1. Why?\n");
  });
});
