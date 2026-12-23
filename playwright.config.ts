import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "tests/e2e",
  workers: 1,
  use: { baseURL: "http://127.0.0.1:5187" },
  projects: [
    {
      name: "chromium",
      use: {
        browserName: "chromium",
        launchOptions: {
          args: ["--enable-unsafe-swiftshader"],
          // Set by scripts/cloud.sh where Playwright cannot download its browser.
          executablePath: process.env.DS_CHROMIUM || undefined,
        },
      },
    },
    { name: "firefox", use: { browserName: "firefox" } },
    { name: "webkit", use: { browserName: "webkit" } },
  ],
  webServer: {
    command: "pnpm dev --port 5187 --strictPort",
    url: "http://127.0.0.1:5187",
    env: {
      DS_TEST: "1",
      VITE_SUPABASE_URL: "https://ds-test.supabase.co",
      VITE_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test",
    },
  },
});
