import { defineConfig } from "@playwright/test";

const phone = { viewport: { width: 390, height: 844 }, hasTouch: true };
const desktop = { viewport: { width: 1440, height: 900 } };
const privateEnv = {
  APP_MODE: "private", DIST_DIR: ".next-private", APP_URL: "http://localhost:3124", SUPABASE_URL: "http://localhost:3125", SUPABASE_SECRET_KEY: "test-secret-key",
  SESSION_SECRET: "only-for-tests-only-for-tests-only-for-tests", SETUP_CODE: "setup-code-only-for-tests", REMIND_SECRET: "remind-only-for-tests",
  VAPID_PUBLIC_KEY: "BNRZ0B1lQ4Kc", VAPID_PRIVATE_KEY: "x",
};

export default defineConfig({
  testDir: "e2e",
  workers: 1,
  use: { launchOptions: { executablePath: process.env.CHROMIUM_PATH || undefined }, timezoneId: "Asia/Kuala_Lumpur" },
  projects: [
    { name: "phone", testMatch: /pages|demo/, use: { ...phone, baseURL: "http://localhost:3123" } },
    { name: "desktop", testMatch: /pages|demo/, use: { ...desktop, baseURL: "http://localhost:3123" } },
    { name: "private", testMatch: /private/, use: { ...phone, baseURL: "http://localhost:3124" } },
  ],
  webServer: [
    { command: "npm run build && npm run start -- -p 3123", url: "http://localhost:3123", timeout: 120_000, env: { APP_MODE: "demo", DIST_DIR: ".next" } },
    { command: "node e2e/fakeSupabase.mjs", url: "http://localhost:3125/ready" },
    { command: "npm run build && npm run start -- -p 3124", url: "http://localhost:3124", timeout: 120_000, env: privateEnv },
  ],
});
