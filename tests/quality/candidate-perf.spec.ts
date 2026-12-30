import { test, expect } from '../../fixtures/test';
import { ApiTimer, BUDGET, lcp, recordPerf } from '../../utils/perf';
import { regression } from '../../utils/tags';

const PAGES: [string, string, (p: import('@playwright/test').Page) => import('@playwright/test').Locator][] = [
  ['Home', '/', (p) => p.getByRole('heading', { level: 1, name: /^Welcome back/ })],
  ['My Jobs', '/my-jobs', (p) => p.getByRole('main').getByRole('heading', { level: 3 }).first()],
  ['Events', '/events', (p) => p.getByRole('main').getByRole('button', { name: 'Details', exact: true }).first()],
  ['Profile', '/profile', (p) => p.getByRole('tablist')],
  ['Onboarding', '/onboarding?tab=personal-info', (p) => p.getByText(/^Step \d+ of \d+$/)],
];

test.describe('Performance - candidate pages', () => {
  for (const [name, url, ready] of PAGES) {
    test(`${name}: content, LCP and API timings within budget`, regression, async ({ page, browserName }, testInfo) => {
      const timer = new ApiTimer(page);
      const t0 = Date.now();
      await page.goto(url);
      await expect(ready(page)).toBeVisible({ timeout: BUDGET.contentMs });
      const contentMs = Date.now() - t0;
      await page.waitForLoadState('networkidle', { timeout: 20_000 }).catch(() => {});
      const lcpMs = browserName === 'chromium' ? await lcp(page) : -1;
      // The page's API calls can finish after the content is visible; wait for at least one sample.
      await expect.poll(() => timer.samples.length, { timeout: 20_000 }).toBeGreaterThan(0);
      timer.stop();
      await recordPerf(testInfo, { page: name, contentMs, lcpMs, apiCalls: timer.samples.length, apiMedianMs: timer.median, slowest: timer.slowest });
      expect(contentMs, 'time until main content is visible').toBeLessThan(BUDGET.contentMs);
      if (lcpMs >= 0) expect(lcpMs, 'Largest Contentful Paint').toBeLessThan(BUDGET.lcpMs);
      expect(timer.samples.length, 'API calls observed').toBeGreaterThan(0);
      expect(timer.median, 'median API response').toBeLessThan(BUDGET.apiMedianMs);
      const slowest = timer.slowest ?? { url: 'none', ms: 0 };
      expect(slowest.ms, `slowest API: ${slowest.url}`).toBeLessThan(BUDGET.apiMaxMs);
    });
  }
});
