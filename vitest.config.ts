import { defineConfig } from "vitest/config";

export default defineConfig({
  // `server-only` throws outside the react-server condition; server modules are
  // imported by unit tests, so resolve it to its no-op build here. Next.js still
  // enforces the guard for client bundles at build time.
  resolve: {
    conditions: ["react-server"],
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./src/test/setup.ts"],
    include: ["src/**/*.test.{ts,tsx}"],
    exclude: ["e2e/**", "node_modules/**"],
  },
});