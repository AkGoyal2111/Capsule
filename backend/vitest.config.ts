import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    globals: true,
    environment: "node",
    include: ["tests/**/*.test.ts"],
    testTimeout: 30_000,
    // Generous hook timeout so the first-run MongoDB binary download for the
    // in-memory server (cached thereafter) does not abort the suite.
    hookTimeout: 300_000,
  },
});
