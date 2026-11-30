import { defineConfig } from "@playwright/test";
import { playwrightOutput } from "./tests/playwright-output.js";

export default defineConfig({
  ...playwrightOutput("owner-react"),
  testDir: "./tests/e2e",
  testMatch: "owner-react.*.spec.js",
  globalSetup: "./tests/setup-owner-e2e.mjs",
  workers: 1,
  retries: 0,
  use: { channel: process.env.CI ? undefined : "chrome", serviceWorkers: "block", colorScheme: "light", reducedMotion: "reduce", actionTimeout: 6000, screenshot: "only-on-failure", trace: "retain-on-failure" },
});
