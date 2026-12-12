/**
 * Client answer links. Everything lives in the URL fragment (after "#"),
 * which browsers never send to a server: nothing is stored anywhere.
 *
 *   freelancer --/answer#q=...--> client --/#a=...--> freelancer
 *
 * Payloads are JSON, compressed with lz-string, with a small checksum so a
 * link that was cut short or edited by hand is caught with a friendly error.
 */
import LZString from "lz-string";
import { z } from "zod";
import { LANGS, type Lang } from "./lang";
import type { Question } from "./schemas";
import { TOPIC_IDS, type TopicId } from "./topics";

export const LINK_VERSION = 1;
/** Max characters per client answer. */
export const MAX_ANSWER_CHARS = 1000;
/** Max characters of a project title in a link. */
export const MAX_TITLE_CHARS = 120;
/** Above this many characters, warn that some apps may cut the link. */
export const LINK_WARN_CHARS = 4000;
/** Above this many characters, do not offer the link at all: send the text version. */
export const LINK_MAX_CHARS = 30000;

const TopicSchema = z.enum(TOPIC_IDS);

const QuestionsBody = z.object({
  v: z.literal(LINK_VERSION),
  k: z.literal("q"),
  /** Link id: matches the answers back to the right brief. */
  id: z.string().min(4).max(40),
  /** Project title shown to the client. */
  t: z.string().max(MAX_TITLE_CHARS),
  /** Language of the questions (and the page labels). */
  l: z.enum(LANGS),
  qs: z
    .array(z.object({ i: z.string().min(1).max(40), p: TopicSchema, x: z.string().min(1).max(600) }))
    .min(1)
    .max(40),
});

const AnswersBody = z.object({
  v: z.literal(LINK_VERSION),
  k: z.literal("a"),
  id: z.string().min(4).max(40),
  /** When the client pressed "Send back" (ISO time). Identifies this set of answers. */
  at: z.string().min(1).max(40),
  t: z.string().max(MAX_TITLE_CHARS),
  l: z.enum(LANGS),
  as: z
    .array(
      z.object({
        i: z.string().min(1).max(40),
        p: TopicSchema,
        q: z.string().max(600),
        /** null = "I don't know yet". */
        a: z.string().max(MAX_ANSWER_CHARS).nullable(),
      }),
    )
    .min(1)
    .max(40),
});

const Signed = z.object({ d: z.unknown(), h: z.string() });

export interface LinkQuestion {
  id: string;
  topic: TopicId;
  text: string;
}
export interface QuestionsPayload {
  id: string;
  title: string;
  lang: Lang;
  questions: LinkQuestion[];
}
export interface ClientAnswer {
  id: string;
  topic: TopicId;
  question: string;
  /** null = "I don't know yet". */
  answer: string | null;
}
export interface AnswersPayload {
  id: string;
  answeredAt: string;
  title: string;
  lang: Lang;
  answers: ClientAnswer[];
}

export type LinkError = "empty" | "corrupt" | "edited" | "wrong_kind" | "unsupported";

export const LINK_ERROR_MESSAGES: Record<LinkError, string> = {
  empty: "This link has no questions or answers in it. Ask for the full link again.",
  corrupt:
    "This link looks broken or cut short, so it could not be opened. Ask for the full link again, or use the text version.",
  edited:
    "This link was changed after it was made, so it cannot be trusted. Ask for the original link again.",
  wrong_kind: "This is a different kind of BriefReady link.",
  unsupported: "This link was made by a newer version of BriefReady. Please reload the page and try again.",
};

export type DecodeResult<T> = { ok: true; data: T } | { ok: false; error: LinkError };

/** FNV-1a 32-bit hash, hex. Detects edits and truncation; not a security feature. */
export function checksum(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, "0");
}

function pack(body: unknown): string {
  const d = JSON.stringify(body);
  return LZString.compressToEncodedURIComponent(JSON.stringify({ d: body, h: checksum(d) }));
}

function unpack(encoded: string): DecodeResult<unknown> {
  const trimmed = encoded.trim();
  if (!trimmed) return { ok: false, error: "empty" };
  let json: string | null = null;
  try {
    json = LZString.decompressFromEncodedURIComponent(trimmed);
  } catch {
    json = null;
  }
  if (!json) return { ok: false, error: "corrupt" };
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return { ok: false, error: "corrupt" };
  }
  const signed = Signed.safeParse(raw);
  if (!signed.success) return { ok: false, error: "corrupt" };
  if (checksum(JSON.stringify(signed.data.d)) !== signed.data.h) return { ok: false, error: "edited" };
  return { ok: true, data: signed.data.d };
}

function bodyError(d: unknown, kind: "q" | "a"): LinkError {
  if (d && typeof d === "object") {
    const o = d as { v?: unknown; k?: unknown };
    if (typeof o.v === "number" && o.v > LINK_VERSION) return "unsupported";
    if (o.k !== kind && (o.k === "q" || o.k === "a")) return "wrong_kind";
  }
  return "corrupt";
}

/** A short random id for a link. */
export function newLinkId(): string {
  const bytes = new Uint8Array(8);
  globalThis.crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

const oneLine = (s: string) => s.replace(/\s+/g, " ").trim();

export function encodeQuestions(p: QuestionsPayload): string {
  return pack({
    v: LINK_VERSION,
    k: "q",
    id: p.id,
    t: oneLine(p.title).slice(0, MAX_TITLE_CHARS),
    l: p.lang,
    qs: p.questions.map((q) => ({ i: q.id, p: q.topic, x: q.text.trim().slice(0, 600) })),
  });
}

export function decodeQuestions(encoded: string): DecodeResult<QuestionsPayload> {
  const u = unpack(encoded);
  if (!u.ok) return u;
  const r = QuestionsBody.safeParse(u.data);
  if (!r.success) return { ok: false, error: bodyError(u.data, "q") };
  const b = r.data;
  return {
    ok: true,
    data: { id: b.id, title: b.t, lang: b.l, questions: b.qs.map((q) => ({ id: q.i, topic: q.p, text: q.x })) },
  };
}

/** Trim answers, turn blank ones into "I don't know yet", cap their length. */
export function cleanAnswer(a: string | null): string | null {
  if (a === null) return null;
  const t = a.normalize("NFC").replace(/\s+/g, " ").trim();
  return t ? t.slice(0, MAX_ANSWER_CHARS) : null;
}

export function encodeAnswers(p: AnswersPayload): string {
  return pack({
    v: LINK_VERSION,
    k: "a",
    id: p.id,
    at: p.answeredAt,
    t: oneLine(p.title).slice(0, MAX_TITLE_CHARS),
    l: p.lang,
    as: p.answers.map((a) => ({ i: a.id, p: a.topic, q: a.question.slice(0, 600), a: cleanAnswer(a.answer) })),
  });
}

export function decodeAnswers(encoded: string): DecodeResult<AnswersPayload> {
  const u = unpack(encoded);
  if (!u.ok) return u;
  const r = AnswersBody.safeParse(u.data);
  if (!r.success) return { ok: false, error: bodyError(u.data, "a") };
  const b = r.data;
  return {
    ok: true,
    data: {
      id: b.id,
      answeredAt: b.at,
      title: b.t,
      lang: b.l,
      answers: b.as.map((a) => ({ id: a.i, topic: a.p, question: a.q, answer: cleanAnswer(a.a) })),
    },
  };
}

/** Value of `name=` in a URL fragment ("#q=..." or "q=..."). */
export function fragmentParam(hash: string, name: "q" | "a"): string | null {
  const h = hash.startsWith("#") ? hash.slice(1) : hash;
  for (const part of h.split("&")) {
    const eq = part.indexOf("=");
    if (eq > 0 && part.slice(0, eq) === name) return part.slice(eq + 1);
  }
  return null;
}

export type PastedLink =
  | { kind: "answers"; encoded: string }
  | { kind: "questions"; encoded: string }
  | { kind: "none" };

/** Find a BriefReady link (or a bare fragment) anywhere in pasted text. */
export function findLinkInText(text: string): PastedLink {
  const m = text.match(/#([aq])=([A-Za-z0-9+\-$_]+)/);
  if (!m) return { kind: "none" };
  return m[1] === "a" ? { kind: "answers", encoded: m[2] } : { kind: "questions", encoded: m[2] };
}

export function questionsLink(origin: string, encoded: string): string {
  return `${origin}/answer#q=${encoded}`;
}
export function answersLink(origin: string, encoded: string): string {
  return `${origin}/#a=${encoded}`;
}

export type LinkSize = "ok" | "long" | "too_long";
export function linkSize(link: string): LinkSize {
  if (link.length > LINK_MAX_CHARS) return "too_long";
  if (link.length > LINK_WARN_CHARS) return "long";
  return "ok";
}

/** Plain-text version of the questions, for when a link is too long or will not open. */
export function questionsAsText(title: string, questions: Array<Pick<Question, "text">>): string {
  const head = title ? `Questions about: ${oneLine(title)}` : "Questions about your project";
  return [head, "", ...questions.map((q, i) => `${i + 1}. ${q.text}`)].join("\n");
}

export const DONT_KNOW_TEXT = "I don't know yet";

/** Plain-text version of the client's answers. */
export function answersAsText(p: Pick<AnswersPayload, "title" | "answers">): string {
  const head = p.title ? `Answers about: ${oneLine(p.title)}` : "Answers";
  return [
    head,
    "",
    ...p.answers.flatMap((a, i) => [`${i + 1}. ${a.question}`, `   ${a.answer ?? DONT_KNOW_TEXT}`]),
  ].join("\n");
}

/** "linkId:answeredAt" identifies one set of answers (used to skip duplicates). */
export function answerSetKey(p: Pick<AnswersPayload, "id" | "answeredAt">): string {
  return `${p.id}:${p.answeredAt}`;
}
