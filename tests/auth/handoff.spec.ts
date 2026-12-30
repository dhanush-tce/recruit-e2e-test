import { test, expect } from '../../fixtures/test';
import { regression, smoke } from '../../utils/tags';

test.describe('Auth handoff, magic link and verification redirects', () => {
  test('/auth/handoff without code shows invalid link heading and sign-in link', smoke, async ({ page }) => {
    await page.goto('/auth/handoff', { waitUntil: 'domcontentloaded' });
    await expect(page.getByTestId('handoff-heading-invalid')).toBeVisible({ timeout: 30_000 });
    await page.getByTestId('handoff-link-signin').click();
    await expect(page).toHaveURL(/\/signin/);
  });

  test('/auth/handoff with invalid or expired code shows Sign in failed (API mocked)', regression, async ({ page }) => {
    await page.route(/\/v1\/auth\/handoff/, (r) =>
      r.fulfill({ status: 401, contentType: 'application/json', body: JSON.stringify({ success: false, message: 'Invalid handoff code' }) }),
    );
    await page.goto('/auth/handoff?code=e2e-expired-code', { waitUntil: 'domcontentloaded' });
    await expect(page.getByTestId('handoff-heading-failed')).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId('handoff-link-signin')).toHaveAttribute('href', '/signin');
  });

  test('/auth/magic-link with invalid token shows Sign in failed (API mocked)', regression, async ({ page }) => {
    await page.route(/\/v1\/auth\/magic-link/, (r) =>
      r.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ success: false, message: 'Invalid magic link' }) }),
    );
    await page.goto('/auth/magic-link?token=e2e-bad-magic-token', { waitUntil: 'domcontentloaded' });
    await expect(page.getByTestId('magic-link-heading-failed')).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId('magic-link-link-signin')).toHaveAttribute('href', '/signin');
  });

  test('root path "/?token=..." redirects to /verify-email?token=...', regression, async ({ page }) => {
    await page.route(/\/v1\/auth\/verif/i, (r) =>
      r.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ status: 'error', message: 'Expired token' }) }),
    );
    await page.goto('/?token=e2e-verify-token', { waitUntil: 'domcontentloaded' });
    await expect(page).toHaveURL(/\/verify-email\?token=e2e-verify-token/, { timeout: 30_000 });
    await expect(page.getByTestId('verify-email-heading-failed')).toBeVisible({ timeout: 30_000 });
  });
});
