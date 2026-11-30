import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import path from "node:path";

export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./src/test/setup.ts"],
    include: ["src/**/*.{test,spec}.{ts,tsx}"],
    coverage: {
      provider: "v8",
      include: ["shared/storefront/**/*.ts"],
      exclude: ["**/*.test.ts", "**/types.ts", "**/cart-types.ts"],
      reporter: ["text", "json-summary", "lcov"],
      reportsDirectory: "coverage/contracts",
    },
  },
  resolve: {
    dedupe: ["react", "react-dom"],
    alias: { "@": path.resolve(__dirname, "./src") },
  },
});
