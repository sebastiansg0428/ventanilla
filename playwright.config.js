import { defineConfig, devices } from "@playwright/test";

const webServer = process.env.VISUAL_SERVER_MANAGED === "1" ? undefined : {
  command: "node node_modules/vite/bin/vite.js --host 127.0.0.1 --port 5173",
  url: "http://127.0.0.1:5173/login.html",
  reuseExistingServer: false,
  timeout: 120_000,
};
const reporter = process.env.VISUAL_HTML_REPORT === "1"
  ? [["list"], ["html", { outputFolder: "playwright-report", open: "never" }]]
  : [["list"]];

export default defineConfig({
  testDir: "./tests/visual",
  timeout: 30_000,
  expect: { timeout: 5_000 },
  fullyParallel: false,
  workers: 1,
  reporter,
  use: {
    baseURL: "http://127.0.0.1:5173",
    browserName: "chromium",
    channel: "msedge",
    serviceWorkers: "block",
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
  },
  webServer,
  projects: [
    {
      name: "mobile-320",
      use: { ...devices["Desktop Chrome"], viewport: { width: 320, height: 800 } },
    },
    {
      name: "mobile-375",
      use: { ...devices["Desktop Chrome"], viewport: { width: 375, height: 812 } },
    },
    {
      name: "mobile-440",
      use: { ...devices["Desktop Chrome"], viewport: { width: 440, height: 900 } },
    },
    {
      name: "desktop",
      use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 900 } },
    },
  ],
});
