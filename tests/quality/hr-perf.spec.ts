import { test, expect, requireRole } from '../../fixtures/test';
import { ApiTimer, BUDGET, lcp, recordPerf } from '../../utils/perf';
import { regression } from '../../utils/tags';

const PAGES: [string, string, (p: import('@playwright/test').Page) => import('@playwright/test').Locator][] = [
  ['HR Home', '/', (p) => p.getByRole('heading', { level: 2, name: /Recommended profiles/ })],
  ['HR Dashboard', '/dashboard', (p) => p.getByRole('cell').nth(3)],
  ['HR Jobs', '/jobs', (p) => p.locator('tbody tr td').nth(1)],
  ['HR Search History', '/search', (p) => p.getByText(/^Found \d+ profiles$/)],
];

test.describe('Performance - HR pages', () => {
  requireRole('hr');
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
      expect(contentMs).toBeLessThan(BUDGET.contentMs);
      if (lcpMs >= 0) expect(lcpMs).toBeLessThan(BUDGET.lcpMs);
      expect(timer.median).toBeLessThan(BUDGET.apiMedianMs);
      const slowest = timer.slowest ?? { url: 'none', ms: 0 };
      expect(slowest.ms, `slowest API: ${slowest.url}`).toBeLessThan(BUDGET.apiMaxMs);
    });
  }
});
