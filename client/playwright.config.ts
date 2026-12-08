import { defineConfig, devices } from '@playwright/test';

/**
 * End-to-end browser tests (client/e2e).
 * Needs the API (port 4000, with Redis and the database) and the web app (port 5173).
 * If they are already running they are reused; otherwise Playwright starts them.
 * Run:  npm run test:e2e        (add --headed to watch, or --ui for the Playwright UI)
 */
export default defineConfig({
  testDir: './e2e',
  timeout: 45_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: 'http://localhost:5173',
    // Peak hours are India time, so the browser runs in India time too.
    timezoneId: 'Asia/Kolkata',
    locale: 'en-IN',
    viewport: { width: 1280, height: 800 },
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } } }],
  webServer: [
    {
      command: 'npm --prefix ../server run start:prod',
      url: 'http://localhost:4000/api/docs',
      reuseExistingServer: true,
      timeout: 120_000,
    },
    {
      command: 'npm run dev',
      url: 'http://localhost:5173',
      reuseExistingServer: true,
      timeout: 60_000,
    },
  ],
});
