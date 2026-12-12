import { describe, expect, it } from "vitest";
import {
  checkFile,
  decodeHeaderWords,
  decodeTextFile,
  FILE_MESSAGES,
  isEncryptedPdf,
  MAX_FILE_BYTES,
  parseEml,
  readPngText,
  sniffType,
  tidyFileText,
} from "@/lib/files";
import { pngWithText } from "../fixtures/png";

const bytes = (s: string) => new Uint8Array(Buffer.from(s, "latin1"));

describe("file checks", () => {
  it("accepts the supported types", () => {
    expect(checkFile({ name: "chat.png", size: 10, type: "image/png" })).toEqual({ ok: true, kind: "image" });
    expect(checkFile({ name: "photo.JPG", size: 10, type: "" })).toEqual({ ok: true, kind: "image" });
    expect(checkFile({ name: "a.webp", size: 10, type: "image/webp" })).toEqual({ ok: true, kind: "image" });
    expect(checkFile({ name: "brief.pdf", size: 10, type: "application/pdf" })).toEqual({ ok: true, kind: "pdf" });
    expect(checkFile({ name: "notes.txt", size: 10, type: "text/plain" })).toEqual({ ok: true, kind: "text" });
    expect(checkFile({ name: "mail.eml", size: 10, type: "message/rfc822" })).toEqual({ ok: true, kind: "email" });
    expect(checkFile({ name: "image.png", size: 10, type: "" }).ok).toBe(true);
  });

  it("rejects wrong types, empty files and files over 4 MB", () => {
    expect(checkFile({ name: "virus.exe", size: 10, type: "application/x-msdownload" })).toEqual({
      ok: false,
      message: FILE_MESSAGES.wrongType,
    });
    expect(checkFile({ name: "doc.docx", size: 10, type: "" }).ok).toBe(false);
    expect(checkFile({ name: "a.png", size: 0, type: "image/png" })).toEqual({ ok: false, message: FILE_MESSAGES.empty });
    const big = checkFile({ name: "a.png", size: MAX_FILE_BYTES + 1, type: "image/png" });
    expect(big.ok).toBe(false);
    expect(!big.ok && big.message).toContain("4 MB");
    expect(checkFile({ name: "a.png", size: MAX_FILE_BYTES, type: "image/png" }).ok).toBe(true);
  });

  it("sniffs real file types from their bytes", () => {
    expect(sniffType(pngWithText())).toBe("png");
    expect(sniffType(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe("jpeg");
    expect(sniffType(bytes("RIFF\0\0\0\0WEBPVP8 "))).toBe("webp");
    expect(sniffType(bytes("%PDF-1.7\n"))).toBe("pdf");
    expect(sniffType(bytes("hello, not an image"))).toBeNull();
  });

  it("spots password-protected PDFs", () => {
    expect(isEncryptedPdf(bytes("%PDF-1.7\n1 0 obj\n<<>>\ntrailer\n<< /Root 1 0 R /Encrypt 5 0 R >>\n%%EOF"))).toBe(true);
    expect(isEncryptedPdf(bytes("%PDF-1.4\ntrailer << /Encrypt << /Filter /Standard >> >>"))).toBe(true);
    expect(isEncryptedPdf(bytes("%PDF-1.7\n1 0 obj\n<<>>\ntrailer\n<< /Root 1 0 R >>\n%%EOF"))).toBe(false);
  });

  it("reads text stored inside a PNG (demo-mode fixture)", () => {
    expect(readPngText(pngWithText("Need a website for my cafe"))).toBe("Need a website for my cafe");
    expect(readPngText(pngWithText())).toBeNull();
    expect(readPngText(bytes("not a png"))).toBeNull();
  });
});

describe("text files", () => {
  it("decodes UTF-8 with a BOM and Windows line endings", () => {
    const b = new Uint8Array([0xef, 0xbb, 0xbf, ...Buffer.from("नमस्ते\r\nहाय", "utf8")]);
    expect(decodeTextFile(b)).toBe("नमस्ते\nहाय");
  });

  it("refuses binary data", () => {
    expect(decodeTextFile(new Uint8Array(200).fill(0))).toBeNull();
  });

  it("tidies text and caps its length", () => {
    expect(tidyFileText("  a  \r\n\r\n\r\n\r\nb  ")).toBe("a\n\nb");
    expect(tidyFileText("x".repeat(50_000)).length).toBe(20_000);
  });
});

describe(".eml emails", () => {
  it("reads a plain email with subject and sender", () => {
    const eml = "From: Asha <asha@example.com>\r\nSubject: New website\r\nContent-Type: text/plain; charset=utf-8\r\n\r\nHi, we need a 5 page website.\r\nThanks";
    expect(parseEml(eml)).toBe("Subject: New website\nFrom: Asha <asha@example.com>\n\nHi, we need a 5 page website.\nThanks");
  });

  it("prefers the text part of a multipart email and skips attachments", () => {
    const eml = [
      "Subject: =?UTF-8?B?4KS14KWH4KSs4KS44KS+4KSH4KSf?=",
      'Content-Type: multipart/mixed; boundary="b1"',
      "",
      "--b1",
      'Content-Type: multipart/alternative; boundary="b2"',
      "",
      "--b2",
      "Content-Type: text/html; charset=utf-8",
      "",
      "<p>HTML version</p>",
      "--b2",
      "Content-Type: text/plain; charset=utf-8",
      "Content-Transfer-Encoding: quoted-printable",
      "",
      "Budget is =E2=82=B920,000 and we need it by =",
      "March.",
      "--b2--",
      "--b1",
      "Content-Type: text/plain",
      "Content-Disposition: attachment; filename=x.txt",
      "",
      "ATTACHMENT",
      "--b1--",
    ].join("\n");
    const out = parseEml(eml);
    expect(out).toContain("Subject: वेबसाइट");
    expect(out).toContain("Budget is ₹20,000 and we need it by March.");
    expect(out).not.toContain("ATTACHMENT");
    expect(out).not.toContain("HTML version");
  });

  it("falls back to the HTML part as text and decodes base64", () => {
    const html = Buffer.from("<div>Logo for my shop<br>3 revisions&nbsp;please</div>").toString("base64");
    const eml = `Subject: Logo\nContent-Type: text/html; charset=utf-8\nContent-Transfer-Encoding: base64\n\n${html}`;
    expect(parseEml(eml)).toBe("Subject: Logo\n\nLogo for my shop\n3 revisions please");
  });

  it("decodes Q-encoded header words", () => {
    expect(decodeHeaderWords("=?utf-8?Q?Caf=C3=A9_website?=")).toBe("Café website");
  });
});
