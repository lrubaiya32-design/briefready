import { describe, expect, it } from "vitest";
import { DEMO_IDS, loadDemo } from "@/lib/demo";
import { TO_BE_CONFIRMED } from "@/lib/pipeline";
import { WorkspaceSchema } from "@/lib/workspace";

describe("Try a demo (bundled sample results)", () => {
  it("loads all four samples as valid, marked sample workspaces", async () => {
    for (const id of DEMO_IDS) {
      const ws = await loadDemo(id, "2026-01-01T00:00:00.000Z");
      expect(WorkspaceSchema.safeParse(ws).success).toBe(true);
      expect(ws.sample?.id).toBe(id);
      expect(ws.analysis.mode).toBe("ai"); // real AI output, not demo-mode rules
      expect(ws.confirmed.length).toBeGreaterThan(0);
      expect(ws.questions.length).toBeGreaterThan(0);
    }
  });

  it("covers English, Hindi, Bengali and a screenshot", async () => {
    expect((await loadDemo("en")).analysis.language).toBe("en");
    const hi = await loadDemo("hi");
    expect(hi.analysis.language).toBe("hi");
    expect(hi.questions.every((q) => /[ऀ-ॿ]/.test(q.text))).toBe(true);
    const bn = await loadDemo("bn");
    expect(bn.analysis.language).toBe("bn");
    expect(bn.questions.every((q) => /[ঀ-৿]/.test(q.text))).toBe(true);
    const shot = await loadDemo("screenshot");
    expect(shot.sample?.image).toBe("/demo/chat-screenshot.png");
    expect(shot.analysis.request).toMatch(/flower shop/);
  });

  it("keeps the promises: every Confirmed item has a quote found in the request; unknowns read 'To be confirmed'", async () => {
    for (const id of DEMO_IDS) {
      const ws = await loadDemo(id);
      for (const c of ws.confirmed) {
        expect(c.quote, `${id}: ${c.text}`).toBeTruthy();
        expect(ws.analysis.request.normalize("NFC").toLowerCase()).toContain(c.quote!.normalize("NFC").toLowerCase());
      }
      const open = ws.brief.filter((f) => !f.confirmed);
      expect(open.length).toBeGreaterThan(0);
      for (const f of open) expect(f.value).toBe(TO_BE_CONFIRMED);
      expect(JSON.stringify(ws)).not.toMatch(/[Â-ô][\u0080-¿]/); // no garbled text
    }
  });
});
