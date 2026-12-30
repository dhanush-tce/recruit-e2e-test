import { test, expect } from '../../fixtures/test';
import { installMockSession } from '../../utils/mock-session';
import { knownBug, regression, smoke } from '../../utils/tags';

test.describe('TPO role (recruitment-tpo) - RBAC, shell, and allowed routes', () => {
  test('TPO sidebar hides HR-only Gigs and Messages, and Post dialog shows "Post a Job" without Gig tab', smoke, async ({ page }) => {
    await installMockSession(page, 'tpo');
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('banner')).toBeVisible({ timeout: 30_000 });

    // Allowed nav items exist; HR-only Gigs and Messages are absent.
    await expect(page.locator('a[href="/dashboard"]:visible').first()).toBeVisible();
    await expect(page.locator('a[href="/jobs"]:visible').first()).toBeVisible();
    await expect(page.locator('a[href="/search"]:visible').first()).toBeVisible();
    await expect(page.locator('a[href="/gigs"]:visible')).toHaveCount(0);
    await expect(page.locator('a[href="/messages"]:visible')).toHaveCount(0);

    // Post dialog for TPO is titled "Post a Job" and hides the Gig tab.
    await page.getByRole('banner').getByRole('button', { name: /Post Job/i }).click();
    const dlg = page.getByRole('dialog');
    await expect(dlg).toBeVisible();
    await expect(dlg.getByRole('heading', { name: 'Post a Job', exact: true })).toBeVisible();
    await expect(dlg.getByRole('tab', { name: 'Gig' })).toHaveCount(0);
  });

  for (const hrOnlyPath of ['/gigs', '/messages', '/assessments', '/share/abc', '/viewed-profiles']) {
    test(`TPO is denied access to HR-only route ${hrOnlyPath}`, regression, async ({ page }) => {
      await installMockSession(page, 'tpo');
      await page.goto(hrOnlyPath, { waitUntil: 'domcontentloaded' });
      await expect(page.getByRole('heading', { name: 'Something went wrong' })).toBeVisible({ timeout: 30_000 });
    });
  }

  test.fail(
    'TPO is denied access to HR-only route /job-creation/ai (not matched by job-creation/:jobId)',
    knownBug(
      'N-TPO-AI',
      'When HR-only route "job-creation/ai" is omitted for TPO, React Router matches "job-creation/:jobId" with jobId="ai" instead of rendering ErrorPage',
    ),
    async ({ page }) => {
      await installMockSession(page, 'tpo');
      await page.goto('/job-creation/ai', { waitUntil: 'domcontentloaded' });
      await expect(page.getByRole('heading', { name: 'Something went wrong' })).toBeVisible({ timeout: 10_000 });
    },
  );

  test('TPO can open Dashboard, Jobs, and Personal Settings without About Organization tab', regression, async ({ page }) => {
    await installMockSession(page, 'tpo');
    await page.goto('/dashboard', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('banner')).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole('heading', { name: 'Something went wrong' })).toHaveCount(0);

    await page.goto('/jobs', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: 'Something went wrong' })).toHaveCount(0);

    await page.goto('/settings', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('tab', { name: /About Organization/i })).toHaveCount(0);
  });
});
