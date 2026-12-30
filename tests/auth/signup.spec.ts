import { test, expect } from '../../fixtures/test';
import { SignUpPage } from '../../pages/SignUpPage';
import { knownBug, smoke, regression } from '../../utils/tags';

// No account is ever created: the sign-up API call is aborted unless the
// password is too short for the server to accept (the length rule is only
// enforced server-side).
test.beforeEach(async ({ page }) => {
  await page.route('**/v1/auth/signup**', (r) => {
    const pw = String((r.request().postDataJSON() ?? {}).password ?? '');
    return pw.length > 0 && pw.length < 8 ? r.continue() : r.abort();
  });
});

test.describe('Sign up validation', () => {
  test('page renders', smoke, async ({ page }) => {
    const s = new SignUpPage(page);
    await s.goto();
    await expect(page.getByRole('heading', { name: /Create an account/ })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Sign In' })).toHaveAttribute('href', '/signin');
  });

  test('empty form shows required messages', regression, async ({ page }) => {
    const s = new SignUpPage(page);
    await s.goto();
    await s.submit.click();
    await expect(s.message('email is required')).toBeVisible();
    await expect(s.message('password is required')).toBeVisible();
    await expect(s.message('confirm password is required')).toBeVisible();
  });

  test('invalid email shows "Enter a valid email address"', regression, async ({ page }) => {
    const s = new SignUpPage(page);
    await s.goto();
    await s.email.fill('not-an-email');
    await s.submit.click();
    await expect(s.message('Enter a valid email address')).toBeVisible();
  });

  test('short password is rejected', regression, async ({ page }) => {
    const s = new SignUpPage(page);
    await s.goto();
    await s.email.fill('e2e.signup@example.com');
    await s.password.fill('abc');
    await s.confirmPassword.fill('abc');
    await s.submit.click();
    await expect(s.message('password must be at least 8 characters long')).toBeVisible();
  });

  test('mismatched passwords are rejected without calling the API', regression, async ({ page }) => {
    const s = new SignUpPage(page);
    await s.goto();
    let signupCalls = 0;
    page.on('request', (r) => {
      if (r.url().includes('/v1/auth/signup')) signupCalls++;
    });
    await s.email.fill('e2e.signup@example.com');
    await s.password.fill('Abcdef#123');
    await s.confirmPassword.fill('Different#123');
    await s.submit.click();
    await expect(s.message('passwords are not matching')).toBeVisible();
    await page.waitForTimeout(2_000);
    expect(signupCalls, 'sign-up request must not be sent when passwords differ').toBe(0);
  });

  test.fail(
    'terms checkbox is not pre-ticked on sign-up',
    knownBug('Bug 14', 'Terms checkbox is pre-ticked on sign-up'),
    async ({ page }) => {
      const s = new SignUpPage(page);
      await s.goto();
      await expect(s.terms).toBeVisible();
      await expect(s.terms).not.toBeChecked({ timeout: 5_000 });
    },
  );
});
