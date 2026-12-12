/** localStorage helpers. Every access is wrapped: storage may be full, blocked or absent. */

export function loadJson<T>(key: string, validate: (v: unknown) => T | null): T | null {
  try {
    if (typeof window === "undefined") return null;
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    return validate(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function saveJson(key: string, value: unknown): boolean {
  try {
    if (typeof window === "undefined") return false;
    window.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function removeKey(key: string): void {
  try {
    if (typeof window !== "undefined") window.localStorage.removeItem(key);
  } catch {
    /* ignore */
  }
}

/** Like loadJson, but also says whether something was stored that could not be read. */
export function loadJsonChecked<T>(
  key: string,
  validate: (v: unknown) => T | null,
): { value: T | null; corrupt: boolean } {
  let raw: string | null = null;
  try {
    if (typeof window === "undefined") return { value: null, corrupt: false };
    raw = window.localStorage.getItem(key);
  } catch {
    return { value: null, corrupt: false };
  }
  if (!raw) return { value: null, corrupt: false };
  try {
    const value = validate(JSON.parse(raw));
    return { value, corrupt: value === null };
  } catch {
    return { value: null, corrupt: true };
  }
}

/* ---- Save status: lets the page say "storage is full" without setState in an effect ---- */

const failedKeys = new Set<string>();
const listeners = new Set<() => void>();
let failedSnapshot = false;

/** Save, and remember whether the last save of this key failed (e.g. storage full). */
export function saveTracked(key: string, value: unknown): boolean {
  const ok = saveJson(key, value);
  const had = failedKeys.has(key);
  if (ok) failedKeys.delete(key);
  else failedKeys.add(key);
  if (had !== !ok) {
    failedSnapshot = failedKeys.size > 0;
    for (const l of listeners) l();
  }
  return ok;
}

export function subscribeSaveStatus(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** True while at least one save is failing. */
export function saveFailing(): boolean {
  return failedSnapshot;
}
