/**
 * "Try a demo": real results, computed once with the live AI (scripts/make-demo.mjs)
 * and bundled with the app, so judges see a full result instantly, with no API
 * call and no key. They are loaded only when asked for (a separate small chunk).
 */
import { AnalysisSchema } from "./schemas";
import { workspaceFrom, type Workspace } from "./workspace";

export const DEMO_IDS = ["en", "hi", "bn", "screenshot"] as const;
export type DemoId = (typeof DEMO_IDS)[number];

export const DEMO_LABELS: Record<DemoId, string> = {
  en: "English email",
  hi: "Hindi message",
  bn: "Bengali message",
  screenshot: "Chat screenshot",
};

/** Shown next to the sample screenshot, and used as its alt text. */
export const DEMO_IMAGE = {
  src: "/demo/chat-screenshot.png",
  width: 380,
  height: 300,
  alt: "Chat screenshot from Priya (client): Hi! I need a website for my flower shop. About 4 pages: home, shop, about and contact. We will send the photos. Budget is $800. Can it be ready soon? Thanks!",
};

async function raw(id: DemoId): Promise<unknown> {
  switch (id) {
    case "en":
      return (await import("./demo/en.json")).default;
    case "hi":
      return (await import("./demo/hi.json")).default;
    case "bn":
      return (await import("./demo/bn.json")).default;
    case "screenshot":
      return (await import("./demo/screenshot.json")).default;
  }
}

/** A sample result as a workspace, marked as a sample (never saved to My briefs). */
export async function loadDemo(id: DemoId, now: string = new Date().toISOString()): Promise<Workspace> {
  const analysis = AnalysisSchema.parse(await raw(id));
  return {
    ...workspaceFrom(analysis, now),
    sample: { id, image: id === "screenshot" ? DEMO_IMAGE.src : undefined },
  };
}
