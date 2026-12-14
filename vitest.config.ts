import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

const serverOnlyStub = fileURLToPath(new URL("./src/test/server-only-empty.ts", import.meta.url));

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: "client",
          environment: "jsdom",
          setupFiles: ["./src/test/setup.ts"],
          include: ["src/**/*.test.{ts,tsx}"],
          exclude: ["src/server/**", "e2e/**", "node_modules/**"],
        },
      },
      {
        resolve: {
          alias: { "server-only": serverOnlyStub },
        },
        test: {
          name: "server",
          environment: "node",
          include: ["src/server/**/*.test.ts"],
          exclude: ["node_modules/**"],
        },
      },
    ],
  },
});
