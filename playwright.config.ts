import { defineConfig } from "@playwright/test";

const baseURL = process.env.VN_TEST_URL ?? "http://localhost:3000";
const socketURL = "http://localhost:3001";

export default defineConfig({
  testDir: "tests/browser",
  timeout: 60_000,
  workers: 1,
  use: {
    baseURL,
    viewport: { width: 1024, height: 768 },
    channel: process.env.VN_TEST_BROWSER,
    headless: process.env.VN_RENDERED_MOVEMENT !== "1",
    launchOptions: {
      args: process.env.VN_RENDERED_MOVEMENT === "1" ? ["--disable-background-timer-throttling", "--disable-renderer-backgrounding", "--disable-backgrounding-occluded-windows"]
        : ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"],
    },
  },
  webServer: process.env.VN_TEST_URL ? undefined : [
    {
      command: "npm run server:start",
      url: socketURL + "/health",
      reuseExistingServer: true,
    },
    {
      command: "npm run dev",
      url: baseURL,
      env: { NEXT_PUBLIC_SOCKET_URL: socketURL },
      timeout: 120_000,
      reuseExistingServer: true,
    },
  ],
});
