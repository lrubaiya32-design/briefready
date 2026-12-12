import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    environment: "node",
    include: ["tests/unit/**/*.test.ts"],
    // On this Windows machine Vitest sometimes fails every suite for a short while
    // after a test file changes ("reading 'config'"); it clears by itself.
    // These two settings make it rarer (see DECISIONS.md #45 and #79).
    fsModuleCache: false,
    pool: "threads",
  },
});
