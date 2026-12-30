import { test, expect } from '../../fixtures/test';
import { SignInPage } from '../../pages/SignInPage';
import { AppShell } from '../../pages/AppShell';
import { creds, hasCreds } from '../../utils/env';
import { knownBug, smoke, regression } from '../../utils/tags';

test.describe('Sign in', () => {
  test('sign-in page renders with version', smoke, async ({ page }) => {
    const s = new SignInPage(page);
    await s.goto();
    await expect(page.getByTestId('signin-heading')).toBeVisible();
    await expect(s.submit).toBeVisible();
    await expect(s.signUpLink).toHaveAttribute('href', '/signup');
    await expect(s.forgotPassword).toHaveAttribute('href', '/forgot-password');
    await expect(s.version).toBeVisible();
    test.info().annotations.push({ type: 'app-version', description: (await s.version.innerText()).trim() });
  });

  test('valid candidate login lands on Home', smoke, async ({ page }) => {
    test.skip(!hasCreds('candidate'), 'candidate credentials not set');
    const { email, password } = creds('candidate');
    const s = new SignInPage(page);
    await s.goto();
    await s.signIn(email!, password!);
    await expect(page.getByRole('heading', { level: 1, name: /^Welcome back/ })).toBeVisible({ timeout: 60_000 });
  });

  test('wrong password shows "Invalid credentials"', regression, async ({ page, apiWatcher }) => {
    test.skip(!hasCreds('candidate'), 'candidate credentials not set');
    const s = new SignInPage(page);
    await s.goto();
    await s.fill(creds('candidate').email!, 'wrong-password-123');
    await s.submit.click();
    await expect(page.getByText(/invalid credentials/i).first()).toBeVisible();
    await expect(page).toHaveURL(/\/signin/);
    expect(apiWatcher.serverErrors).toHaveLength(0);
  });

  test.fail(
    'empty sign-in shows a field validation message, not a raw API error',
    knownBug('NEW-SIGNIN', 'Submitting an empty sign-in form shows the raw API error "invalid request body"'),
    async ({ page }) => {
    const s = new SignInPage(page);
    await s.goto();
    await s.submit.click();
    await expect(page.getByText(/email is required|enter (a valid )?email/i).first()).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText('invalid request body')).toHaveCount(0);
    },
  );

  test.fail(
    'terms checkbox is not pre-ticked',
    knownBug('Bug 14', 'Terms of Use / Privacy Policy checkbox is pre-ticked on sign-in and sign-up'),
    async ({ page }) => {
      const s = new SignInPage(page);
      await s.goto();
      await expect(s.terms).toBeVisible();
      await expect(s.terms).not.toBeChecked({ timeout: 5_000 });
    },
  );

  test('sign-in is blocked while terms are unticked', regression, async ({ page }) => {
    test.skip(!hasCreds('candidate'), 'candidate credentials not set');
    const s = new SignInPage(page);
    await s.goto();
    await s.email.fill(creds('candidate').email!);
    await s.password.fill(creds('candidate').password!);
    await s.terms.uncheck();
    await s.submit.click();
    await page.waitForTimeout(3_000);
    await expect(page).toHaveURL(/\/signin/);
  });

  test('logout lands on /signin', smoke, async ({ page }) => {
    test.skip(!hasCreds('candidate'), 'candidate credentials not set');
    const { email, password } = creds('candidate');
    const s = new SignInPage(page);
    await s.goto();
    await s.signIn(email!, password!);
    const shell = new AppShell(page);
    await shell.waitForApp();
    await shell.logout();
    await expect(page).toHaveURL(/\/signin/);
    // Protected routes now bounce back to sign-in.
    await page.goto('/profile');
    await expect(page).toHaveURL(/\/signin/, { timeout: 30_000 });
  });
});
