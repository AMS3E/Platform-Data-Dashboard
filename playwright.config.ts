import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end tests for the critical workflow. They REQUIRE the full running stack
 * (PostgreSQL + Spring Boot API + this Next.js app, with platform APIs mocked for YouTube),
 * reachable at PLAYWRIGHT_BASE_URL. They are not part of `npm test`.
 */
export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  retries: process.env.CI ? 1 : 0,
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: process.env.PLAYWRIGHT_BASE_URL ?? "http://localhost:3000",
    trace: "retain-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
});
