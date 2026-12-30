import { test, expect } from '../../fixtures/test';
import { knownBug, smoke, regression } from '../../utils/tags';

/**
 * Forgot/reset password and email links. The real endpoints are NEVER called:
 * every write is fulfilled or aborted by page.route, so no email is sent and
 * no password changes.
 */
async function mockAuthWrites(page: import('@playwright/test').Page, status: number | 'abort', body: object = {}) {
  const calls: string[] = [];
  await page.route(/\/v1\/auth\/(forgot-password|reset-password|password|verify-email|magic-link)/, (r) => {
    calls.push(`${r.request().method()} ${r.request().url().split('?')[0]}`);
    if (status === 'abort') return r.abort('internetdisconnected');
    return r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
  });
  return calls;
}

test.describe('Forgot password', () => {
  test('page renders with email field and back link', smoke, async ({ page }) => {
    await page.goto('/forgot-password');
    await expect(page.getByRole('heading', { level: 1, name: 'Forgot Your Password?' })).toBeVisible({ timeout: 60_000 });
    await expect(page.getByRole('textbox', { name: 'name@example.com' })).toBeVisible();
    await page.getByRole('link', { name: 'Back to sign in' }).click();
    await expect(page).toHaveURL(/\/signin/);
  });

  test('empty and invalid email are rejected client-side', regression, async ({ page }) => {
    const calls = await mockAuthWrites(page, 'abort');
    await page.goto('/forgot-password');
    await page.getByRole('button', { name: 'Reset Password' }).click();
    await expect(page.getByRole('alert').filter({ hasText: 'Email is required' })).toBeVisible();
    await page.getByRole('textbox', { name: 'name@example.com' }).fill('not-an-email');
    await page.getByRole('button', { name: 'Reset Password' }).click();
    await expect(page.getByRole('alert').filter({ hasText: 'Please enter a valid email' })).toBeVisible();
    expect(calls).toEqual([]);
  });

  test('valid email: success feedback (API mocked, no email sent)', regression, async ({ page }) => {
    const calls = await mockAuthWrites(page, 200, { success: true, message: 'Password reset link sent', data: null });
    await page.goto('/forgot-password');
    await page.getByRole('textbox', { name: 'name@example.com' }).fill('qa.nobody@example.com');
    await page.getByRole('button', { name: 'Reset Password' }).click();
    await expect.poll(() => calls.length).toBe(1);
    await expect(page.getByText(/sent|check your (email|inbox)|link/i).first()).toBeVisible({ timeout: 15_000 });
  });

  test('network failure shows "Network error"', regression, async ({ page }) => {
    await mockAuthWrites(page, 'abort');
    await page.goto('/forgot-password');
    await page.getByRole('textbox', { name: 'name@example.com' }).fill('qa.nobody@example.com');
    await page.getByRole('button', { name: 'Reset Password' }).click();
    await expect(page.locator('[data-sonner-toast]').filter({ hasText: /network error/i })).toBeVisible();
  });
});

test.describe('Reset password', () => {
  test('page renders two password fields with show/hide toggles', regression, async ({ page }) => {
    await page.goto('/reset-password?token=e2e-fake');
    await expect(page.getByRole('heading', { level: 1, name: 'Reset Password' })).toBeVisible({ timeout: 60_000 });
    const pwd = page.getByRole('textbox', { name: 'Enter new password' });
    await expect(pwd).toHaveAttribute('type', 'password');
    await pwd.fill('Secret123!');
    await pwd.locator('xpath=following-sibling::button[1]').click();
    await expect(page.getByRole('textbox', { name: 'Enter new password' })).toHaveAttribute('type', 'text');
    await expect(page.getByRole('textbox', { name: 'Confirm new password' })).toBeVisible();
  });

  test('empty, short and mismatched passwords are rejected client-side', regression, async ({ page }) => {
    const calls = await mockAuthWrites(page, 'abort');
    await page.goto('/reset-password?token=e2e-fake');
    const submit = page.getByRole('button', { name: 'Reset Password' });
    await submit.click();
    await expect(page.getByRole('alert').first()).toBeVisible();
    await page.getByRole('textbox', { name: 'Enter new password' }).fill('abc');
    await page.getByRole('textbox', { name: 'Confirm new password' }).fill('abc');
    await submit.click();
    await expect(page.getByRole('alert').filter({ hasText: /at least|characters|short/i }).first()).toBeVisible();
    await page.getByRole('textbox', { name: 'Enter new password' }).fill('LongEnough123!');
    await page.getByRole('textbox', { name: 'Confirm new password' }).fill('Different123!');
    await submit.click();
    await expect(page.getByRole('alert').filter({ hasText: /match/i }).first()).toBeVisible();
    expect(calls).toEqual([]);
  });

  test('an invalid token is reported by the API (mocked 400)', regression, async ({ page }) => {
    await mockAuthWrites(page, 400, { success: false, message: 'invalid or expired token' });
    await page.goto('/reset-password?token=e2e-fake');
    await page.getByRole('textbox', { name: 'Enter new password' }).fill('LongEnough123!');
    await page.getByRole('textbox', { name: 'Confirm new password' }).fill('LongEnough123!');
    await page.getByRole('button', { name: 'Reset Password' }).click();
    await expect(page.getByText(/invalid|expired|failed|error/i).first()).toBeVisible({ timeout: 15_000 });
  });

  test.fail(
    'reset page without a token says the link is invalid',
    knownBug('N-RESET', '/reset-password without a token shows the full reset form instead of an "invalid link" message'),
    async ({ page }) => {
      await page.goto('/reset-password');
      await expect(page.getByText(/invalid|expired|missing/i).first()).toBeVisible({ timeout: 10_000 });
    },
  );
});

test.describe('Email verification and magic link', () => {
  test('verify-email without a token shows "Invalid verification link"', regression, async ({ page }) => {
    await page.goto('/verify-email');
    await expect(page.getByRole('heading', { name: 'Invalid verification link' })).toBeVisible({ timeout: 60_000 });
    await page.getByRole('link', { name: 'Go to sign in' }).click();
    await expect(page).toHaveURL(/\/signin/);
  });

  test('verify-email with a bad token shows "Verification failed" (API mocked)', regression, async ({ page }) => {
    await page.route(/\/v1\/auth\/verif/i, (r) => r.fulfill({ status: 400, contentType: 'application/json', body: '{"status":"error","message":"invalid token"}' }));
    await page.goto('/verify-email?token=e2e-fake');
    await expect(page.getByTestId('verify-email-heading-failed')).toBeVisible({ timeout: 60_000 });
  });

  test('magic link without a token shows "Invalid magic link"', regression, async ({ page }) => {
    await page.goto('/auth/magic-link');
    await expect(page.getByTestId('magic-link-heading-invalid')).toBeVisible({ timeout: 60_000 });
    await expect(page.getByTestId('magic-link-link-signin')).toBeVisible();
  });
});
