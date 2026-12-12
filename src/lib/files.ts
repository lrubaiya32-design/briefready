/**
 * File upload helpers, safe in the browser and on the server.
 * - .txt and .eml are read in the browser (no upload needed).
 * - Screenshots (PNG/JPG/WebP) and PDFs are sent to /api/read-file, where the
 *   AI transcribes them. Nothing is stored.
 */

export const MAX_FILE_BYTES = 4 * 1024 * 1024;
/** Text read from a file is cut to this many characters (the analyser limit is 5,000). */
export const MAX_FILE_TEXT_CHARS = 20_000;

export type FileKind = "image" | "pdf" | "text" | "email";
export type SniffedType = "png" | "jpeg" | "webp" | "pdf";

const EXT_KIND: Record<string, FileKind> = {
  png: "image",
  jpg: "image",
  jpeg: "image",
  webp: "image",
  pdf: "pdf",
  txt: "text",
  eml: "email",
};

const MIME_KIND: Record<string, FileKind> = {
  "image/png": "image",
  "image/jpeg": "image",
  "image/webp": "image",
  "application/pdf": "pdf",
  "text/plain": "text",
  "message/rfc822": "email",
};

export const ACCEPT_ATTR = ".png,.jpg,.jpeg,.webp,.pdf,.txt,.eml,image/png,image/jpeg,image/webp,application/pdf,text/plain,message/rfc822";

export const SNIFFED_MIME: Record<SniffedType, string> = {
  png: "image/png",
  jpeg: "image/jpeg",
  webp: "image/webp",
  pdf: "application/pdf",
};

export const FILE_MESSAGES = {
  empty: "This file is empty. Please choose another file or paste the text.",
  tooBig: (bytes: number) =>
    `This file is too big (${(bytes / 1024 / 1024).toFixed(1)} MB). The limit is 4 MB. Try a smaller screenshot, or paste the text instead.`,
  wrongType:
    "We can read screenshots (PNG, JPG, WebP), PDFs, .txt files and .eml emails. This file type is not supported.",
  notWhatItSays:
    "This file does not look like a real image or PDF, so we could not open it. Try saving it again, or paste the text instead.",
  noText:
    "We could not find any text in this file. If it is a photo, try a clear screenshot of the message, or paste the text instead.",
  unreadable:
    "This file is too blurry or damaged to read reliably. Try a clearer screenshot, or paste the text instead.",
  pdfLocked:
    "This PDF is password-protected, so we cannot open it. Remove the password and try again, or paste the text instead.",
  binaryText: "This file does not contain readable text. Please paste the text instead.",
  needsAi:
    "Reading screenshots and PDFs needs the AI, which is switched off on this copy of BriefReady (demo mode). Please paste the text instead.",
  failed: "We could not read this file. Please try again, or paste the text instead.",
} as const;

export type FileCheck = { ok: true; kind: FileKind } | { ok: false; message: string };

function extOf(name: string): string {
  const dot = name.lastIndexOf(".");
  return dot >= 0 ? name.slice(dot + 1).toLowerCase() : "";
}

/** First check on name, size and declared type (before reading the bytes). */
export function checkFile(f: { name: string; size: number; type: string }): FileCheck {
  const kind = EXT_KIND[extOf(f.name)] ?? MIME_KIND[f.type.toLowerCase()];
  if (!kind) return { ok: false, message: FILE_MESSAGES.wrongType };
  if (f.size === 0) return { ok: false, message: FILE_MESSAGES.empty };
  if (f.size > MAX_FILE_BYTES) return { ok: false, message: FILE_MESSAGES.tooBig(f.size) };
  return { ok: true, kind };
}

/** What the bytes really are, from their first few "magic" bytes. */
export function sniffType(b: Uint8Array): SniffedType | null {
  if (b.length >= 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "png";
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpeg";
  if (
    b.length >= 12 &&
    b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && // RIFF
    b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50 // WEBP
  )
    return "webp";
  // "%PDF" may follow a little junk in real-world files.
  const head = latin1(b.subarray(0, 1024));
  if (head.includes("%PDF-")) return "pdf";
  return null;
}

function latin1(b: Uint8Array): string {
  let s = "";
  for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]);
  return s;
}

/** A PDF with an /Encrypt dictionary needs a password (or has restrictions we cannot lift). */
export function isEncryptedPdf(b: Uint8Array): boolean {
  // The trailer is near the end; the dictionary may be anywhere in older files.
  const tail = latin1(b.subarray(Math.max(0, b.length - 64 * 1024)));
  if (/\/Encrypt\s*\d+\s+\d+\s+R|\/Encrypt\s*<</.test(tail)) return true;
  const all = latin1(b);
  return /\/Encrypt\s*\d+\s+\d+\s+R|\/Encrypt\s*<</.test(all);
}

/**
 * Text stored inside a PNG's tEXt/iTXt chunks (keyword "Description" or "Comment").
 * Used in demo mode so a test screenshot can be "read" without the AI.
 */
export function readPngText(b: Uint8Array): string | null {
  if (sniffType(b) !== "png") return null;
  const view = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let pos = 8;
  while (pos + 12 <= b.length) {
    const len = view.getUint32(pos);
    const type = latin1(b.subarray(pos + 4, pos + 8));
    const data = b.subarray(pos + 8, pos + 8 + len);
    if (type === "tEXt" || type === "iTXt") {
      const nul = data.indexOf(0);
      if (nul > 0) {
        const keyword = latin1(data.subarray(0, nul));
        if (keyword === "Description" || keyword === "Comment") {
          let rest = data.subarray(nul + 1);
          if (type === "iTXt") {
            // compression flag, method, language tag \0, translated keyword \0
            if (rest[0] !== 0) return null; // compressed: not supported
            rest = rest.subarray(2);
            const a = rest.indexOf(0);
            rest = rest.subarray(a + 1);
            const c = rest.indexOf(0);
            rest = rest.subarray(c + 1);
            return new TextDecoder("utf-8").decode(rest).trim() || null;
          }
          return latin1(rest).trim() || null;
        }
      }
    }
    if (type === "IEND") break;
    pos += 12 + len;
  }
  return null;
}

/** Decode a text file. Returns null when it looks binary (not text). */
export function decodeTextFile(b: Uint8Array): string | null {
  let text = new TextDecoder("utf-8").decode(b);
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  // Lots of NULs or replacement characters means this is not a text file.
  const bad = (text.match(/[\u0000�]/g) ?? []).length;
  if (text.length > 0 && bad / text.length > 0.05) return null;
  return text.replace(/\r\n?/g, "\n");
}

/* ---------------- .eml (email) ---------------- */

interface Part {
  headers: Map<string, string>;
  body: string;
}

function splitHeaders(raw: string): Part {
  const text = raw.replace(/\r\n?/g, "\n");
  const end = text.indexOf("\n\n");
  const head = end >= 0 ? text.slice(0, end) : text;
  const body = end >= 0 ? text.slice(end + 2) : "";
  const headers = new Map<string, string>();
  let last = "";
  for (const line of head.split("\n")) {
    if (/^[ \t]/.test(line) && last) {
      headers.set(last, `${headers.get(last)} ${line.trim()}`);
      continue;
    }
    const colon = line.indexOf(":");
    if (colon > 0) {
      last = line.slice(0, colon).trim().toLowerCase();
      headers.set(last, line.slice(colon + 1).trim());
    }
  }
  return { headers, body };
}

function param(header: string | undefined, name: string): string | undefined {
  if (!header) return undefined;
  const m = header.match(new RegExp(`${name}\\s*=\\s*(?:"([^"]*)"|([^;\\s]+))`, "i"));
  return m ? (m[1] ?? m[2]) : undefined;
}

function bytesToText(bytes: Uint8Array, charset = "utf-8"): string {
  try {
    return new TextDecoder(charset.toLowerCase()).decode(bytes);
  } catch {
    return new TextDecoder("utf-8").decode(bytes);
  }
}

function base64Bytes(s: string): Uint8Array {
  const clean = s.replace(/[^A-Za-z0-9+/=]/g, "");
  const bin = atob(clean);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function quotedPrintableBytes(s: string): Uint8Array {
  const soft = s.replace(/=\n/g, "");
  const out: number[] = [];
  for (let i = 0; i < soft.length; i++) {
    const ch = soft[i];
    if (ch === "=" && /^[0-9A-Fa-f]{2}$/.test(soft.slice(i + 1, i + 3))) {
      out.push(parseInt(soft.slice(i + 1, i + 3), 16));
      i += 2;
    } else {
      // Characters outside Latin-1 should not appear in QP; encode them as UTF-8 if they do.
      const code = ch.charCodeAt(0);
      if (code < 0x80) out.push(code);
      else out.push(...new TextEncoder().encode(ch));
    }
  }
  return new Uint8Array(out);
}

function decodeBody(part: Part): string {
  const enc = (part.headers.get("content-transfer-encoding") ?? "").toLowerCase();
  const charset = param(part.headers.get("content-type"), "charset") ?? "utf-8";
  try {
    if (enc === "base64") return bytesToText(base64Bytes(part.body), charset);
    if (enc === "quoted-printable") return bytesToText(quotedPrintableBytes(part.body), charset);
  } catch {
    return "";
  }
  return part.body;
}

/** Decode =?utf-8?B?...?= and =?utf-8?Q?...?= words in headers. */
export function decodeHeaderWords(value: string): string {
  return value
    .replace(/\?=\s+=\?/g, "?==?")
    .replace(/=\?([^?]+)\?([BbQq])\?([^?]*)\?=/g, (_, charset: string, enc: string, data: string) => {
      try {
        const bytes =
          enc.toUpperCase() === "B" ? base64Bytes(data) : quotedPrintableBytes(data.replace(/_/g, " "));
        return bytesToText(bytes, charset);
      } catch {
        return data;
      }
    });
}

function htmlToText(html: string): string {
  return html
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|tr|h\d)>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n");
}

/** Best text body of a (possibly multipart) MIME part. */
function bestBody(part: Part, depth = 0): { text: string; html: boolean } | null {
  const type = (part.headers.get("content-type") ?? "text/plain").toLowerCase();
  if (type.startsWith("multipart/") && depth < 5) {
    const boundary = param(part.headers.get("content-type"), "boundary");
    if (!boundary) return null;
    const pieces = part.body.split(`--${boundary}`).slice(1);
    let html: { text: string; html: boolean } | null = null;
    for (const piece of pieces) {
      if (piece.startsWith("--")) break;
      const sub = splitHeaders(piece.replace(/^\n/, ""));
      const disp = (sub.headers.get("content-disposition") ?? "").toLowerCase();
      if (disp.startsWith("attachment")) continue;
      const found = bestBody(sub, depth + 1);
      if (found && !found.html) return found;
      if (found && !html) html = found;
    }
    return html;
  }
  if (type.startsWith("text/plain")) return { text: decodeBody(part), html: false };
  if (type.startsWith("text/html")) return { text: htmlToText(decodeBody(part)), html: true };
  return null;
}

/** Turn an .eml file into readable text: subject, sender and the message body. */
export function parseEml(raw: string): string {
  const root = splitHeaders(raw);
  const body = bestBody(root)?.text.trim() ?? "";
  const lines: string[] = [];
  const subject = root.headers.get("subject");
  const from = root.headers.get("from");
  if (subject) lines.push(`Subject: ${decodeHeaderWords(subject)}`);
  if (from) lines.push(`From: ${decodeHeaderWords(from)}`);
  if (lines.length) lines.push("");
  lines.push(body);
  return lines.join("\n").trim();
}

/** Tidy text read from a file before the user checks it. */
export function tidyFileText(text: string): string {
  return text
    .normalize("NFC")
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, MAX_FILE_TEXT_CHARS);
}
