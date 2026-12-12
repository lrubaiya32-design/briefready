import type { z } from "zod";
import { repairDeep } from "./textRepair";

export class AiOutputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AiOutputError";
  }
}

/** Parse model text as JSON (tolerating ```json fences) and validate with Zod. */
export function parseAiJson<T>(raw: string | undefined, schema: z.ZodType<T>): T {
  if (!raw) throw new AiOutputError("Empty AI response");
  const stripped = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "");
  let data: unknown;
  try {
    data = JSON.parse(stripped);
  } catch {
    throw new AiOutputError("AI response was not valid JSON");
  }
  const result = schema.safeParse(repairDeep(data));
  if (!result.success) throw new AiOutputError("AI response did not match the expected schema");
  return result.data;
}

/**
 * Call the model and validate its output. On invalid output, retry once;
 * a second failure throws AiOutputError. Network/API errors propagate as-is.
 */
export async function callWithValidation<T>(
  call: () => Promise<string | undefined>,
  schema: z.ZodType<T>,
  attempts = 2,
): Promise<T> {
  let lastError: unknown;
  for (let i = 0; i < attempts; i++) {
    const raw = await call();
    try {
      return parseAiJson(raw, schema);
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError instanceof Error ? lastError : new AiOutputError("Invalid AI output");
}
