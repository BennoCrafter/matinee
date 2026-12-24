import { defineConfig, devices } from "@playwright/test";

const url = "http://127.0.0.1:8473";

export default defineConfig({
  testDir: "e2e",
  testMatch: "*.e2e.ts",
  reporter: "list",
  use: { baseURL: url, locale: "en-GB", reducedMotion: "reduce" },
  projects: [
    { name: "phone", use: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } },
    { name: "desktop", use: { viewport: { width: 1280, height: 850 } } },
    // Safari's own ideas about focus and clicks
    { name: "webkit", use: { ...devices["Desktop Safari"], viewport: { width: 1280, height: 850 } } },
  ],
  // the development build: Solid's warnings then fail the tests, see app.ts
  webServer: { command: "pnpm exec vite --port 8473 --strictPort --host 127.0.0.1", url, env: { FAKE: "" } },
});
