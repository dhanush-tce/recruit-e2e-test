import { test, expect, requireRole } from '../../fixtures/test';
import { KNOWN_A11Y, seriousViolations } from '../../utils/a11y';
import { knownBug, regression } from '../../utils/tags';

const PAGES: [string, string, (p: import('@playwright/test').Page) => import('@playwright/test').Locator][] = [
  ['HR Home', '/', (p) => p.getByRole('heading', { level: 1, name: /^Welcome, / })],
  ['HR Dashboard', '/dashboard', (p) => p.getByText('Openings this month')],
  ['HR Jobs', '/jobs', (p) => p.getByRole('textbox', { name: 'Search jobs...' })],
  ['HR Job Creation', '/job-creation', (p) => p.getByRole('heading', { level: 1, name: 'Job Creation' })],
  ['HR Search History', '/search', (p) => p.getByRole('heading', { level: 1, name: 'Histories' })],
  ['HR Settings', '/settings', (p) => p.getByRole('heading', { level: 1, name: 'Settings' })],
  ['HR Viewed Profiles', '/viewed-profiles', (p) => p.getByRole('heading', { level: 1, name: 'Viewed profiles' })],
];

test.describe('Accessibility - HR pages (axe, WCAG 2.1 AA)', () => {
  requireRole('hr');
  for (const [name, url, ready] of PAGES) {
    test(`${name}: no new serious/critical violations`, regression, async ({ page }, testInfo) => {
      await page.goto(url);
      await expect(ready(page)).toBeVisible({ timeout: 60_000 });
      await page.waitForLoadState('networkidle', { timeout: 20_000 }).catch(() => {});
      const issues = await seriousViolations(page, testInfo);
      expect(issues.filter((i) => !KNOWN_A11Y.hr.includes(i.id)).map((i) => i.id)).toEqual([]);
    });
    test.fail(`${name}: zero serious/critical violations`, knownBug('A11Y', `${name} has serious/critical axe violations (unnamed icon buttons/links, contrast, image alt)`), async ({ page }, testInfo) => {
      await page.goto(url);
      await expect(ready(page)).toBeVisible({ timeout: 60_000 });
      await page.waitForLoadState('networkidle', { timeout: 20_000 }).catch(() => {});
      expect((await seriousViolations(page, testInfo)).map((i) => i.id)).toEqual([]);
    });
  }
});
