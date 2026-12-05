/** Server-side configuration. Never import this from a client component. */

export function getGeminiKey(): string | undefined {
  if (process.env.BRIEFREADY_FORCE_MOCK === "1") return undefined;
  const key = process.env.GEMINI_API_KEY?.trim();
  return key ? key : undefined;
}

export function getGeminiModel(): string {
  return process.env.GEMINI_MODEL?.trim() || "gemini-2.5-flash";
}

export function isMockMode(): boolean {
  return getGeminiKey() === undefined;
}
