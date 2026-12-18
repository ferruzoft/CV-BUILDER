import { defineConfig } from '@playwright/test';

/**
 * E2E tests drive the real Electron app through Playwright's `_electron`.
 * - Default: runs the built app from ./out (run `npm run build` first; `npm run verify` does).
 * - Packaged: set CV_BUILDER_E2E_EXECUTABLE to the installed/unpacked executable.
 */
export default defineConfig({
  testDir: './tests/e2e',
  outputDir: './test-results',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'playwright-report' }]],
});
