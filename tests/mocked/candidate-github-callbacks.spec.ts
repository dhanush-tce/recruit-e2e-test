import { test, expect } from '../../fixtures/test';
import { installMockSession, mockApi } from '../../utils/mock-session';
import { regression } from '../../utils/tags';

test.describe('Candidate - GitHub OAuth & App Callbacks', () => {
  test('/github/auth/callback without code/state shows error toast and returns to /profile', regression, async ({ page }) => {
    await installMockSession(page, 'student');
    await page.goto('/github/auth/callback', { waitUntil: 'domcontentloaded' });
    await expect(page).toHaveURL(/\/profile/, { timeout: 30_000 });
    await expect(page.locator('[data-sonner-toast]').filter({ hasText: 'Missing authorization code or state parameter' }).first()).toBeVisible();
  });

  test('/github/auth/callback with valid code exchanges token and redirects to /profile', regression, async ({ page }) => {
    await installMockSession(page, 'student');
    await mockApi(page, /\/github\/auth\/token/, (r) =>
      r.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ status: 'success', data: { access_token: 'gho_mock_token', requires_app_installation: false } }),
      }),
    );

    await page.goto('/github/auth/callback?code=e2e-code&state=e2e-state', { waitUntil: 'domcontentloaded' });
    await expect(page).toHaveURL(/\/profile/, { timeout: 30_000 });
    await expect(page.locator('[data-sonner-toast]').filter({ hasText: 'GitHub connected successfully' }).first()).toBeVisible();
  });

  test('/github/auth/callback API failure shows error toast and returns to /profile', regression, async ({ page }) => {
    await installMockSession(page, 'student');
    await mockApi(page, /\/github\/auth\/token/, (r) =>
      r.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ status: 'error', message: 'Invalid code' }) }),
    );

    await page.goto('/github/auth/callback?code=bad&state=e2e-state', { waitUntil: 'domcontentloaded' });
    await expect(page).toHaveURL(/\/profile/, { timeout: 30_000 });
    await expect(page.locator('[data-sonner-toast]').filter({ hasText: /Failed to authenticate with GitHub/i }).first()).toBeVisible();
  });

  test('/github/app/callback without installation_id/state shows error toast and redirects to /profile', regression, async ({ page }) => {
    await installMockSession(page, 'student');
    await page.goto('/github/app/callback', { waitUntil: 'domcontentloaded' });
    await expect(page).toHaveURL(/\/profile/, { timeout: 30_000 });
    await expect(page.locator('[data-sonner-toast]').filter({ hasText: 'Missing installation id or state parameter' }).first()).toBeVisible();
  });

  test('/github/app/callback with valid params succeeds and redirects to /profile', regression, async ({ page }) => {
    await installMockSession(page, 'student');
    await mockApi(page, /\/github\/app\/token/, (r) =>
      r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ status: 'success', data: { connected: true } }) }),
    );

    await page.goto('/github/app/callback?installation_id=99999&state=e2e-state', { waitUntil: 'domcontentloaded' });
    await expect(page).toHaveURL(/\/profile/, { timeout: 30_000 });
    await expect(page.locator('[data-sonner-toast]').filter({ hasText: 'GitHub connected successfully' }).first()).toBeVisible();
  });
});
