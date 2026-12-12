import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    environment: "node",
    include: ["tests/unit/**/*.test.ts"],
    // The on-disk module cache (default on in Vitest 5) sometimes served a
    // stale transform on the first run after an edit ("failed to find the
    // current suite" / "reading 'config'"). Off: slightly slower, always correct.
    fsModuleCache: false,
    // On this Windows machine the default "forks" pool now and then started workers
    // that could not see the test runner (every suite failed with "reading 'config'").
    // Worker threads have not shown it in repeated runs.
    pool: "threads",
  },
});
