import { defineConfig, devices } from "@playwright/test";

const PORT = 3213;

export default defineConfig({
  testDir: "./tests/verify",
  testMatch: /.*\.verify\.ts/,
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 120_000,
  expect: { timeout: 10_000 },
  outputDir: ".verify/playwright",
  reporter: [["list"]],
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    trace: "on",
    video: "off",
    ...devices["Desktop Chrome"],
  },
  webServer: {
    command: `pnpm exec next start --port ${PORT}`,
    url: `http://127.0.0.1:${PORT}/login`,
    env: { WT_TEST_CLOCK: "1" },
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
