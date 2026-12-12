import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MAX_FILE_BYTES } from "@/lib/files";
import { pngWithText } from "../fixtures/png";

/** Fake Gemini SDK: each call pops the next scripted response text. */
const script: Array<string | Error> = [];
const calls: Array<{ model: string; contents: unknown }> = [];

vi.mock("@google/genai", () => {
  class GoogleGenAI {
    models = {
      generateContent: async (req: { model: string; contents: unknown }) => {
        calls.push(req);
        const next = script.shift();
        if (next instanceof Error) throw next;
        return { text: next };
      },
    };
  }
  const Type = { OBJECT: "OBJECT", ARRAY: "ARRAY", STRING: "STRING" };
  return { GoogleGenAI, Type };
});

const { POST } = await import("@/app/api/read-file/route");

let ip = 0;
function upload(data: Uint8Array | string, name: string, type: string) {
  const form = new FormData();
  form.append("file", new File([data as BlobPart], name, { type }));
  return POST(
    new Request("http://localhost/api/read-file", {
      method: "POST",
      headers: { "x-forwarded-for": `192.0.2.${++ip}` },
      body: form,
    }),
  );
}

const pdf = (extra = "") => `%PDF-1.7\n1 0 obj\n<<>>\nendobj\ntrailer\n<< /Root 1 0 R ${extra}>>\n%%EOF`;

describe("POST /api/read-file: checks (no AI needed)", () => {
  beforeEach(() => vi.stubEnv("GEMINI_API_KEY", ""));
  afterEach(() => vi.unstubAllEnvs());

  it("reads the text stored in a demo PNG", async () => {
    const res = await upload(pngWithText("Need a logo for my shop"), "chat.png", "image/png");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ text: "Need a logo for my shop", mode: "mock" });
  });

  it("explains that other screenshots need the AI in demo mode", async () => {
    const res = await upload(pngWithText(), "chat.png", "image/png");
    expect(res.status).toBe(501);
    expect((await res.json()).error.code).toBe("needs_ai");
  });

  it("rejects empty files, wrong types and fakes", async () => {
    expect((await (await upload("", "a.png", "image/png")).json()).error.code).toBe("empty");
    expect((await (await upload("MZ...", "a.exe", "application/x-msdownload")).json()).error.code).toBe("wrong_type");
    expect((await (await upload("hello", "a.txt", "text/plain")).json()).error.code).toBe("wrong_type");
    const fake = await upload("just text, not a picture", "photo.png", "image/png");
    expect(fake.status).toBe(415);
    expect((await fake.json()).error.code).toBe("not_what_it_says");
    // A PDF renamed to .png is not an image.
    expect((await (await upload(pdf(), "x.png", "image/png")).json()).error.code).toBe("not_what_it_says");
  });

  it("rejects files over 4 MB", async () => {
    const big = new Uint8Array(MAX_FILE_BYTES + 10);
    big.set(pngWithText());
    const res = await upload(big, "big.png", "image/png");
    expect(res.status).toBe(413);
    expect((await res.json()).error.message).toContain("4 MB");
  });

  it("explains password-protected PDFs", async () => {
    const res = await upload(pdf("/Encrypt 5 0 R "), "locked.pdf", "application/pdf");
    expect(res.status).toBe(422);
    expect((await res.json()).error.code).toBe("pdf_locked");
  });
});

describe("POST /api/read-file: AI mode (Gemini SDK mocked)", () => {
  beforeEach(() => {
    script.length = 0;
    calls.length = 0;
    vi.stubEnv("GEMINI_API_KEY", "test-key");
    vi.stubEnv("GEMINI_MODEL", "gemini-test-model");
  });
  afterEach(() => vi.unstubAllEnvs());

  it("returns the transcribed text, sending the file inline", async () => {
    script.push(JSON.stringify({ status: "ok", text: "मुझे वेबसाइट चाहिए\n\n\n\nजल्दी" }));
    const res = await upload(pngWithText(), "chat.png", "image/png");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ text: "मुझे वेबसाइट चाहिए\n\nजल्दी", mode: "ai" });
    expect(JSON.stringify(calls[0].contents)).toContain("image/png");
  });

  it("reads a PDF", async () => {
    script.push(JSON.stringify({ status: "ok", text: "Brief: 3 page website" }));
    const res = await upload(pdf(), "brief.pdf", "application/pdf");
    expect(res.status).toBe(200);
    expect(JSON.stringify(calls[0].contents)).toContain("application/pdf");
  });

  it("gives friendly errors for blurry and empty images", async () => {
    script.push(JSON.stringify({ status: "unreadable", text: "" }));
    const blurry = await upload(pngWithText(), "blurry.png", "image/png");
    expect(blurry.status).toBe(422);
    expect((await blurry.json()).error.code).toBe("unreadable");

    script.push(JSON.stringify({ status: "no_text", text: "" }));
    const blank = await upload(pngWithText(), "blank.png", "image/png");
    expect((await blank.json()).error.code).toBe("no_text");
  });

  it("never shows the key when the AI fails", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    script.push(new Error("boom key=test-key"));
    const res = await upload(pngWithText(), "chat.png", "image/png");
    expect(res.status).toBe(503);
    const text = await res.text();
    expect(text).not.toContain("test-key");
    expect(JSON.stringify(spy.mock.calls)).not.toContain("test-key");
    spy.mockRestore();
  });
});
