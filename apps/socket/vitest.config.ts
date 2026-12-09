import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
    setupFiles: ["./src/test/setup-env.ts"],
    hookTimeout: 120_000,
    testTimeout: 30_000,
    pool: "forks",
  },
});
