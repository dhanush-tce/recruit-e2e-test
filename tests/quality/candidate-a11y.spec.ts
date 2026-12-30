import { test, expect } from '../../fixtures/test';
import { KNOWN_A11Y, seriousViolations } from '../../utils/a11y';
import { knownBug, regression } from '../../utils/tags';

const PAGES: [string, string, () => RegExp][] = [
  ['Home', '/', () => /^Welcome back/],
  ['My Jobs', '/my-jobs', () => /^Jobs$/],
  ['Events', '/events', () => /^Events$/],
  ['Assessments', '/assessments', () => /^Assessments$/],
];

async function open(page: import('@playwright/test').Page, url: string, h: RegExp) {
  await page.goto(url);
  await expect(page.getByRole('heading', { level: 1, name: h })).toBeVisible({ timeout: 60_000 });
  await page.waitForLoadState('networkidle', { timeout: 20_000 }).catch(() => {});
}

test.describe('Accessibility - candidate pages (axe, WCAG 2.1 AA)', () => {
  for (const [name, url, h] of PAGES) {
    test(`${name}: no new serious/critical violations`, regression, async ({ page }, testInfo) => {
      await open(page, url, h());
      const issues = await seriousViolations(page, testInfo);
      expect(issues.filter((i) => !KNOWN_A11Y.candidate.includes(i.id)).map((i) => i.id)).toEqual([]);
    });
    test.fail(`${name}: zero serious/critical violations`, knownBug('A11Y', `${name} has serious/critical axe violations (icon links without names, contrast)`), async ({ page }, testInfo) => {
      await open(page, url, h());
      expect((await seriousViolations(page, testInfo)).map((i) => i.id)).toEqual([]);
    });
  }

  for (const [name, url] of [['Profile', '/profile'], ['Onboarding - Personal Info', '/onboarding?tab=personal-info'], ['Onboarding - Experience', '/onboarding?tab=experience']] as const) {
    test(`${name}: no new serious/critical violations`, regression, async ({ page }, testInfo) => {
      await page.goto(url);
      await expect(page.getByRole('tablist').or(page.getByText(/^Step \d+ of \d+$/)).first()).toBeVisible({ timeout: 60_000 });
      await page.waitForLoadState('networkidle', { timeout: 20_000 }).catch(() => {});
      const issues = await seriousViolations(page, testInfo);
      expect(issues.filter((i) => !KNOWN_A11Y.candidate.includes(i.id)).map((i) => i.id)).toEqual([]);
    });
    test.fail(`${name}: zero serious/critical violations`, knownBug('A11Y', `${name} has serious/critical axe violations`), async ({ page }, testInfo) => {
      await page.goto(url);
      await expect(page.getByRole('tablist').or(page.getByText(/^Step \d+ of \d+$/)).first()).toBeVisible({ timeout: 60_000 });
      await page.waitForLoadState('networkidle', { timeout: 20_000 }).catch(() => {});
      expect((await seriousViolations(page, testInfo)).map((i) => i.id)).toEqual([]);
    });
  }
});
