import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "tests",
  testMatch: "**/*.spec.ts",
  workers: 1,
  timeout: 60000,
  use: {
    baseURL: "http://localhost:4200",
    viewport: { width: 1440, height: 935 },
    locale: "uk-UA",
    timezoneId: "Europe/Kyiv",
  },
  webServer: {
    command: "npm start",
    url: "http://localhost:4200",
    reuseExistingServer: !process.env.CI,
    timeout: 120000,
  },
});
