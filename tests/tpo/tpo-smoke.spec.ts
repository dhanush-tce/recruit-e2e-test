import { test, expect, requireRole } from '../../fixtures/test';
import { regression, smoke } from '../../utils/tags';

test.describe('TPO - Live Smoke & RBAC', () => {
  requireRole('tpo');

  test('TPO home loads and hides HR-only Gigs and Messages links', smoke, async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('banner')).toBeVisible({ timeout: 60_000 });
    await expect(page.locator('a[href="/dashboard"]:visible').first()).toBeVisible();
    await expect(page.locator('a[href="/jobs"]:visible').first()).toBeVisible();
    await expect(page.locator('a[href="/gigs"]:visible')).toHaveCount(0);
    await expect(page.locator('a[href="/messages"]:visible')).toHaveCount(0);
  });

  test('TPO cannot open HR-only routes (/gigs, /messages, /assessments)', regression, async ({ page }) => {
    for (const path of ['/gigs', '/messages', '/assessments']) {
      await page.goto(path);
      await expect(page.getByRole('heading', { name: 'Something went wrong' })).toBeVisible({ timeout: 30_000 });
    }
  });
});
