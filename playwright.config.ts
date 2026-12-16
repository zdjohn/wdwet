import { defineConfig, devices } from "@playwright/test";

const SMOKE_PORT = 3211;
const PLAIN_PORT = 3212;

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: true,
  forbidOnly: true,
  retries: 0,
  workers: 4,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [["list"], ["json", { outputFile: ".smoke/playwright.json" }]],
  use: {
    baseURL: `http://127.0.0.1:${SMOKE_PORT}`,
    trace: "retain-on-failure",
    ...devices["Desktop Chrome"],
  },
  projects: [
    { name: "app", testIgnore: /production\.spec\.ts/ },
    {
      name: "production",
      testMatch: /production\.spec\.ts/,
      use: { baseURL: `http://127.0.0.1:${PLAIN_PORT}` },
    },
  ],
  webServer: [
    {
      command: `pnpm exec next start --port ${SMOKE_PORT}`,
      url: `http://127.0.0.1:${SMOKE_PORT}/login`,
      env: { WT_TEST_CLOCK: "1" },
      reuseExistingServer: false,
      timeout: 60_000,
    },
    {
      command: `pnpm exec next start --port ${PLAIN_PORT}`,
      url: `http://127.0.0.1:${PLAIN_PORT}/login`,
      env: { WT_TEST_CLOCK: "" },
      reuseExistingServer: false,
      timeout: 60_000,
    },
  ],
});
