import { defineConfig, devices } from '@playwright/test';

/**
 * Runs against a running JobTrail (default: the Docker Compose stack on :8080).
 *   docker compose up -d --build && docker compose exec api node dist/db/seed.js
 *   cd e2e && npm ci && npx playwright install chromium && npm test
 * Point it elsewhere with E2E_BASE_URL (e.g. http://localhost:4200 for `ng serve`).
 */
export default defineConfig({
  testDir: './tests',
  // The journey shares the demo account, so tests run one at a time.
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:8080',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
});
