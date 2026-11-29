import { defineConfig, devices } from '@playwright/test';

// Optional: point at a preinstalled Chromium instead of Playwright's download.
const executablePath = process.env.PLAYWRIGHT_CHROMIUM_PATH || undefined;

export default defineConfig({
  testDir: 'e2e',
  use: { baseURL: 'http://localhost:4173', trace: 'retain-on-failure', launchOptions: { executablePath } },
  projects: [
    { name: 'phone', use: { ...devices['iPhone 13'], defaultBrowserType: 'chromium' } },
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
  ],
  // The real Worker (API + assets) with a local D1 database. DEV_LOGIN returns
  // sign-in codes instead of emailing them.
  webServer: {
    command:
      'npm run build && npx wrangler d1 migrations apply sudoku --local && npx tsx scripts/seed-daily.ts --days 3 --local && npx wrangler dev --port 4173 --var DEV_LOGIN:true',
    port: 4173,
    reuseExistingServer: true,
    timeout: 180_000,
  },
});
