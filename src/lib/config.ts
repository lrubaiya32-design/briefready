/** Server-side configuration. Never import this from a client component. */

/** Used when GEMINI_MODEL is unset. gemini-2.5-flash now 404s for new keys. */
export const DEFAULT_MODEL = "gemini-3.8-flash";

export function getGeminiKey(): string | undefined {
  if (process.env.BRIEFREADY_FORCE_MOCK === "1") return undefined;
  const key = process.env.GEMINI_API_KEY?.trim();
  return key ? key : undefined;
}

export function getGeminiModel(): string {
  return process.env.GEMINI_MODEL?.trim() || DEFAULT_MODEL;
}

export function isMockMode(): boolean {
  return getGeminiKey() === undefined;
}
