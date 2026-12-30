import { test, expect } from '../../fixtures/test';
import { KNOWN_A11Y, seriousViolations } from '../../utils/a11y';
import { knownBug, regression } from '../../utils/tags';

const PAGES: [string, string, RegExp][] = [
  ['Public Jobs Board', '/jobs', /^Jobs$/],
  ['Industry Mentors', '/industry-mentors', /Become an/],
  ['Sign in', '/signin', /^Sign in$/],
  ['Sign up', '/signup', /Create an account/],
  ['Forgot password', '/forgot-password', /Forgot Your Password\?/],
  ['Reset password', '/reset-password', /^Reset Password$/],
  ['Terms of Use', '/terms-of-use', /Terms of Use/],
  ['Privacy Policy', '/privacy-policy', /Privacy Policy/],
];
/** Pages with no serious/critical issues on v0.27.1. */
const CLEAN = new Set(['/forgot-password']);

test.describe('Accessibility - public pages (axe, WCAG 2.1 AA)', () => {
  for (const [name, url, heading] of PAGES) {
    test(`${name}: no new serious/critical violations`, regression, async ({ page }, testInfo) => {
      await page.goto(url);
      await expect(page.getByRole('heading', { level: 1, name: heading }).first()).toBeVisible({ timeout: 60_000 });
      const issues = await seriousViolations(page, testInfo);
      expect(issues.filter((i) => !KNOWN_A11Y.public.includes(i.id)).map((i) => i.id)).toEqual([]);
    });

    const t = CLEAN.has(url) ? test : test.fail;
    t(
      `${name}: zero serious/critical violations`,
      CLEAN.has(url) ? regression : knownBug('A11Y', `${name} has serious/critical axe violations (see the a11y annotation)`),
      async ({ page }, testInfo) => {
        await page.goto(url);
        await expect(page.getByRole('heading', { level: 1, name: heading }).first()).toBeVisible({ timeout: 60_000 });
        expect((await seriousViolations(page, testInfo)).map((i) => i.id)).toEqual([]);
      },
    );
  }
});
