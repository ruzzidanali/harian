import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "e2e",
  use: { baseURL: "http://localhost:3123", launchOptions: { executablePath: process.env.CHROMIUM_PATH || undefined } },
  projects: [
    { name: "phone", use: { viewport: { width: 390, height: 844 }, hasTouch: true } },
    { name: "desktop", use: { viewport: { width: 1440, height: 900 } } },
  ],
  webServer: { command: "npm run start -- -p 3123", port: 3123, reuseExistingServer: false },
});
