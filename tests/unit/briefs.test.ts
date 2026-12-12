import { describe, expect, it } from "vitest";
import {
  autoTitle,
  BRIEFS_KEY,
  briefReadiness,
  briefTitle,
  clearAllData,
  deleteBrief,
  duplicateBrief,
  entryFrom,
  MAX_BRIEFS,
  parseBriefs,
  renameBrief,
  searchBriefs,
  upsertBrief,
  type BriefEntry,
} from "@/lib/briefs";
import { mockExtractor, mockWriter } from "@/lib/mock";
import { runPipeline } from "@/lib/pipeline";
import { parseSaved, withBriefId, workspaceFrom, type Workspace } from "@/lib/workspace";

async function ws(text: string, at: string): Promise<Workspace> {
  const a = await runPipeline(text, { extractor: mockExtractor, writer: mockWriter, mode: "mock" });
  return workspaceFrom(a, at);
}

/** Round-trip through JSON, as localStorage does. */
const stored = (v: unknown) => JSON.parse(JSON.stringify(v));

describe("saved briefs (My briefs)", () => {
  it("adds, replaces by id, and lists newest first", async () => {
    const a = entryFrom(await ws("Build a modern website quickly", "2026-01-01T10:00:00.000Z"), "a");
    const b = entryFrom(await ws("Need a logo for my tea shop", "2026-01-02T10:00:00.000Z"), "b");
    let list = upsertBrief([], a);
    list = upsertBrief(list, b);
    expect(list.map((x) => x.input)).toEqual(["b", "a"]);
    const a2 = { ...a, input: "a2", workspace: { ...a.workspace, updatedAt: "2026-01-03T10:00:00.000Z" } };
    list = upsertBrief(list, a2);
    expect(list).toHaveLength(2);
    expect(list.map((x) => x.input)).toEqual(["a2", "b"]);
  });

  it("keeps at most MAX_BRIEFS", async () => {
    const base = await ws("website", "2026-01-01T00:00:00.000Z");
    let list: BriefEntry[] = [];
    for (let i = 0; i < MAX_BRIEFS + 5; i++) {
      const at = new Date(Date.UTC(2026, 0, 1, 0, i)).toISOString();
      list = upsertBrief(list, entryFrom({ ...base, briefId: `b${i}`, updatedAt: at }, ""));
    }
    expect(list).toHaveLength(MAX_BRIEFS);
    expect(list[0].id).toBe(`b${MAX_BRIEFS + 4}`);
  });

  it("renames; an empty name falls back to the automatic title", async () => {
    const w = await ws("Need a logo for my tea shop. I want 3 revisions.", "2026-01-01T00:00:00.000Z");
    let list = [entryFrom(w, "x")];
    list = renameBrief(list, w.briefId, "  Tea shop logo  ", "2026-02-01T00:00:00.000Z");
    expect(briefTitle(list[0].workspace)).toBe("Tea shop logo");
    expect(list[0].workspace.updatedAt).toBe("2026-02-01T00:00:00.000Z");
    list = renameBrief(list, w.briefId, "   ", "2026-02-02T00:00:00.000Z");
    expect(briefTitle(list[0].workspace)).toBe(autoTitle(w));
    expect(briefTitle(list[0].workspace).length).toBeGreaterThan(0);
  });

  it("duplicates under a new id, without the answer link", async () => {
    const w = await ws("Build a modern website quickly", "2026-01-01T00:00:00.000Z");
    const withLink = { ...w, clientLink: { id: "L1", createdAt: "x", title: "Site" } };
    const { list, copy } = duplicateBrief([entryFrom(withLink, "in")], w.briefId, "2026-03-01T00:00:00.000Z", "b-copy");
    expect(list).toHaveLength(2);
    expect(copy?.id).toBe("b-copy");
    expect(copy?.workspace.briefId).toBe("b-copy");
    expect(copy?.workspace.clientLink).toBeNull();
    expect(copy?.input).toBe("in");
    expect(briefTitle(copy!.workspace)).toMatch(/^Copy of /);
    expect(list[0].id).toBe("b-copy"); // newest first
    expect(duplicateBrief(list, "nope", "x").copy).toBeNull();
  });

  it("deletes one brief", async () => {
    const a = entryFrom(await ws("website", "2026-01-01T00:00:00.000Z"), "");
    const b = entryFrom(await ws("logo", "2026-01-02T00:00:00.000Z"), "");
    expect(deleteBrief([a, b], a.id).map((x) => x.id)).toEqual([b.id]);
  });

  it("searches name, request text and project type, ignoring case", async () => {
    const a = entryFrom(await ws("Build a modern WEBSITE quickly", "2026-01-01T00:00:00.000Z"), "");
    const b = entryFrom(await ws("Need a logo for my tea shop", "2026-01-02T00:00:00.000Z"), "");
    const c = entryFrom(await ws("आमार দোকানের জন্য ওয়েবসাইট", "2026-01-03T00:00:00.000Z"), "");
    const list = renameBrief([a, b, c], b.id, "Chai branding", "2026-01-04T00:00:00.000Z");
    expect(searchBriefs(list, "modern").map((x) => x.id)).toEqual([a.id]);
    // The Bengali request is a website job too: the type matches.
    expect(searchBriefs(list, "website").map((x) => x.id)).toEqual([a.id, c.id]);
    expect(searchBriefs(list, "CHAI").map((x) => x.id)).toEqual([b.id]);
    expect(searchBriefs(list, "design").map((x) => x.id)).toEqual([b.id]);
    expect(searchBriefs(list, "দোকান").map((x) => x.id)).toEqual([c.id]);
    expect(searchBriefs(list, "  ")).toHaveLength(3);
    expect(searchBriefs(list, "nothing like this")).toHaveLength(0);
  });

  it("reads saved lists; skips broken entries instead of losing everything", async () => {
    const a = entryFrom(await ws("website", "2026-01-01T00:00:00.000Z"), "x");
    const good = stored([a]);
    expect(parseBriefs(good)).toEqual({ briefs: good, skipped: 0 });
    const mixed = parseBriefs([stored(a), { id: "bad" }, 42, stored(a)]);
    expect(mixed.briefs).toHaveLength(1);
    expect(mixed.skipped).toBe(3); // two broken, one duplicate id
    expect(parseBriefs({ not: "a list" })).toEqual({ briefs: [], skipped: 1 });
    expect(parseBriefs(null)).toEqual({ briefs: [], skipped: 0 });
  });

  it("gives briefs saved before this version an id (old data still loads)", async () => {
    const w = await ws("Build a modern website quickly", "2026-01-01T00:00:00.000Z");
    const old = stored({ input: "x", workspace: w });
    delete old.workspace.briefId;
    delete old.workspace.title;
    delete old.workspace.createdAt;
    delete old.workspace.updatedAt;
    delete old.workspace.sample;
    delete old.workspace.changes;
    const saved = parseSaved(old);
    expect(saved?.workspace?.briefId).toBe("");
    const fixed = withBriefId(saved!.workspace!);
    expect(fixed.briefId).toMatch(/^b-/);
    expect(fixed.createdAt).not.toBe("");
  });

  it("names a brief from its first meaningful line, skipping greetings", async () => {
    const email = await ws("Hi there,\n\nWe run a small bakery and need a website with 5 pages.", "2026-01-01T00:00:00.000Z");
    expect(autoTitle(email)).toBe("We run a small bakery and need a website with 5 pages.");
    const long = await ws(`Build ${"a very ".repeat(20)}long website`, "2026-01-01T00:00:00.000Z");
    expect(autoTitle(long).length).toBeLessThanOrEqual(61);
    expect(autoTitle(long).endsWith("…")).toBe(true);
    const reply = await ws("Build a website\n\nClient reply:\nBy May", "2026-01-01T00:00:00.000Z");
    expect(autoTitle(reply)).toBe("Build a website");
  });

  it("shows readiness for a saved brief", async () => {
    const w = await ws("Build a modern website quickly", "2026-01-01T00:00:00.000Z");
    expect(briefReadiness(w).label).toBe("Not ready to build");
  });

  it("'Delete all my data' removes every BriefReady key and nothing else", () => {
    const data = new Map<string, string>([
      [BRIEFS_KEY, "[]"],
      ["briefready:v1:current", "{}"],
      ["briefready:v1:answers:abc", "{}"],
      ["other-app", "keep"],
    ]);
    const storage = {
      get length() {
        return data.size;
      },
      key: (i: number) => [...data.keys()][i] ?? null,
      removeItem: (k: string) => void data.delete(k),
    };
    expect(clearAllData(storage)).toBe(3);
    expect([...data.keys()]).toEqual(["other-app"]);
  });
});
