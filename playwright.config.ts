import { defineConfig, devices } from '@playwright/test';
import * as dotenv from 'dotenv';
import * as path from 'path';

dotenv.config({ path: path.resolve(__dirname, '.env'), quiet: true });

const BASE_URL = process.env.BASE_URL || 'https://inpulse-staging-recruitment.web.app';

export default defineConfig({
  testDir: './tests',
  // Staging is slow: list endpoints can take 10-40 s.
  timeout: 180_000,
  expect: { timeout: 45_000 },
  fullyParallel: false, // files run in parallel, tests inside a file run in order
  workers: process.env.CI ? 3 : 4,
  retries: 1,
  forbidOnly: !!process.env.CI,
  reporter: [
    ['list'],
    ['html', { open: 'never', outputFolder: 'playwright-report' }],
    ['json', { outputFile: 'test-results/results.json' }],
  ],
  use: {
    baseURL: BASE_URL,
    // Since v0.28.3 the app marks elements with data-test-id (not Playwright's default data-testid).
    testIdAttribute: 'data-test-id',
    viewport: { width: 1440, height: 900 },
    actionTimeout: 30_000,
    navigationTimeout: 60_000,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },
  projects: [
    { name: 'setup', testMatch: /setup\/.*\.setup\.ts/ },
    { name: 'api', testMatch: /api\/.*\.spec\.ts/ },

    // ---- Desktop Chrome: full suite ------------------------------------
    { name: 'public', testMatch: /public\/.*\.spec\.ts/, use: desktop('Desktop Chrome') },
    { name: 'auth', testMatch: /auth\/.*\.spec\.ts/, use: desktop('Desktop Chrome') },
    { name: 'mocked', testMatch: /mocked\/.*\.spec\.ts/, use: desktop('Desktop Chrome') },
    {
      name: 'candidate',
      testMatch: /candidate\/.*\.spec\.ts/,
      dependencies: ['setup'],
      use: { ...desktop('Desktop Chrome'), storageState: 'auth/candidate.json' },
    },
    {
      name: 'hr',
      testMatch: /hr\/.*\.spec\.ts/,
      dependencies: ['setup'],
      use: { ...desktop('Desktop Chrome'), storageState: 'auth/hr.json' },
    },
    {
      name: 'tpo',
      testMatch: /tpo\/.*\.spec\.ts/,
      dependencies: ['setup'],
      use: { ...desktop('Desktop Chrome'), storageState: 'auth/tpo.json' },
    },
    {
      name: 'internal',
      testMatch: /internal\/.*\.spec\.ts/,
      dependencies: ['setup'],
      use: { ...desktop('Desktop Chrome'), storageState: 'auth/internal.json' },
    },
    {
      name: 'journeys',
      testMatch: /journeys\/.*\.spec\.ts/,
      dependencies: ['setup'],
      use: desktop('Desktop Chrome'),
    },

    // ---- Quality: accessibility (axe) and performance budgets -----------
    { name: 'public-quality', testMatch: /quality\/public-.*\.spec\.ts/, use: desktop('Desktop Chrome') },
    {
      name: 'candidate-quality',
      testMatch: /quality\/candidate-.*\.spec\.ts/,
      dependencies: ['setup'],
      use: { ...desktop('Desktop Chrome'), storageState: 'auth/candidate.json' },
    },
    {
      name: 'hr-quality',
      testMatch: /quality\/hr-.*\.spec\.ts/,
      dependencies: ['setup'],
      use: { ...desktop('Desktop Chrome'), storageState: 'auth/hr.json' },
    },

    // ---- Cross-browser / mobile: @smoke tests ---------------------------
    ...crossBrowser(),
  ],
});

/** Desktop device preset with the suite's standard viewport. */
function desktop(name: string) {
  return { ...devices[name], viewport: { width: 1440, height: 900 } };
}

/**
 * Smoke-tagged tests on Firefox, WebKit, Pixel 7 and iPhone 14 for each area.
 * E2E_NO_WEBKIT=1 (for machines where WebKit's system libraries cannot be
 * installed) drops the WebKit projects and emulates iPhone 14 with Chromium.
 * E2E_CROSS_BROWSER=0 drops all of them.
 */
function crossBrowser() {
  if (process.env.E2E_CROSS_BROWSER === '0') return [];
  const noWebkit = process.env.E2E_NO_WEBKIT === '1';
  const targets: Array<{ suffix: string; use: Record<string, any> }> = [
    { suffix: 'firefox', use: desktop('Desktop Firefox') },
    ...(noWebkit ? [] : [{ suffix: 'webkit', use: desktop('Desktop Safari') }]),
    { suffix: 'pixel7', use: { ...devices['Pixel 7'] } },
    {
      suffix: 'iphone14',
      use: noWebkit ? { ...devices['iPhone 14'], defaultBrowserType: 'chromium', browserName: 'chromium' } : { ...devices['iPhone 14'] },
    },
  ];
  const areas = [
    { area: 'public', testMatch: /public\/.*\.spec\.ts/, storageState: undefined as string | undefined },
    { area: 'auth', testMatch: /auth\/.*\.spec\.ts/, storageState: undefined as string | undefined },
    { area: 'candidate', testMatch: /candidate\/.*\.spec\.ts/, storageState: 'auth/candidate.json' },
    { area: 'hr', testMatch: /hr\/.*\.spec\.ts/, storageState: 'auth/hr.json' },
  ];
  return areas.flatMap(({ area, testMatch, storageState }) =>
    targets.map(({ suffix, use }) => ({
      name: `${area}-${suffix}`,
      testMatch,
      grep: /@smoke/,
      dependencies: storageState ? ['setup'] : [],
      use: storageState ? { ...use, storageState } : use,
    })),
  );
}
