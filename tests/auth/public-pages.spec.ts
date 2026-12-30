import { test, expect } from '../../fixtures/test';
import { SignInPage } from '../../pages/SignInPage';
import { knownBug, smoke, regression } from '../../utils/tags';

test.describe('Public pages: legal, sign-in/up links and controls', () => {
  test('Terms of Use renders with version and links', smoke, async ({ page }) => {
    await page.goto('/terms-of-use');
    await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible({ timeout: 60_000 });
    await expect(page.getByText(/^Version \d{4}-\d{2}-\d{2}$/)).toBeVisible();
    await page.getByRole('link', { name: 'Privacy Policy' }).click();
    await expect(page).toHaveURL(/\/privacy-policy/);
    await expect(page.getByRole('heading', { level: 1, name: 'Privacy Policy' })).toBeVisible();
    await page.getByRole('link', { name: 'Terms of Use' }).click();
    await expect(page).toHaveURL(/\/terms-of-use/);
    await page.getByRole('link', { name: 'Back to sign in' }).click();
    await expect(page).toHaveURL(/\/signin/);
  });

  test.fail(
    'candidate-facing Terms of Use are not the recruiter terms',
    knownBug('N-TERMS', 'The Terms link on the candidate sign-up page opens "InSync Recruiter Terms of Use" (written for recruiters)'),
    async ({ page }) => {
      await page.goto('/signup');
      await page.getByRole('link', { name: 'Terms of Use' }).click();
      await expect(page).toHaveURL(/\/terms-of-use/);
      const h1 = page.getByRole('heading', { level: 1, name: /Terms of Use/ });
      await expect(h1).toBeVisible({ timeout: 60_000 });
      await expect(h1).not.toHaveText(/Recruiter/, { timeout: 5_000 });
    },
  );

  test('sign-in links: Sign Up, Forgot password, Terms, Privacy', regression, async ({ page }) => {
    const s = new SignInPage(page);
    await s.goto();
    await s.signUpLink.click();
    await expect(page).toHaveURL(/\/signup/);
    await page.getByRole('link', { name: 'Sign In' }).click();
    await expect(page).toHaveURL(/\/signin/);
    await s.forgotPassword.click();
    await expect(page).toHaveURL(/\/forgot-password/);
    await s.goto();
    await expect(page.getByRole('link', { name: 'Terms of Use' })).toHaveAttribute('href', /terms-of-use/);
    await expect(page.getByRole('link', { name: 'Privacy Policy' })).toHaveAttribute('href', /privacy-policy/);
  });

  test('sign-in password show/hide toggle', regression, async ({ page }) => {
    const s = new SignInPage(page);
    await s.goto();
    await s.password.fill('not-a-real-password');
    await expect(s.password).toHaveAttribute('type', 'password');
    await s.password.locator('xpath=following-sibling::button[1]').click();
    await expect(s.password).toHaveAttribute('type', 'text');
  });

  test('"Login with inpulse" SSO button is offered', regression, async ({ page }) => {
    const s = new SignInPage(page);
    await s.goto();
    await expect(page.getByRole('button', { name: /Login with/ })).toBeVisible();
  });

  test.fail(
    'invalid email format on sign-in is rejected before calling the API',
    knownBug('N-EMAILFMT', 'Sign-in posts "not-an-email" to /v1/auth/signin instead of showing a client-side email format error'),
    async ({ page }) => {
    const calls: string[] = [];
    await page.route(/\/v1\/auth\/signin/, (r) => { calls.push(r.request().url()); return r.abort(); });
    const s = new SignInPage(page);
    await s.goto();
    await s.fill('not-an-email', 'whatever123');
    await s.submit.click();
    await page.waitForTimeout(2_000);
    expect(calls).toEqual([]);
    await expect(page).toHaveURL(/\/signin/);
  },
  );

  test('sign-in shows "Network error" when the API is unreachable', regression, async ({ page }) => {
    await page.route(/\/v1\/auth\/signin/, (r) => r.abort('internetdisconnected'));
    const s = new SignInPage(page);
    await s.goto();
    await s.fill('qa.nobody@example.com', 'whatever123');
    await s.submit.click();
    await expect(page.locator('[data-sonner-toast]').filter({ hasText: /network error/i })).toBeVisible();
  });

  test('sign-in shows an error when the API returns 500 (mocked)', regression, async ({ page, apiWatcher }) => {
    apiWatcher.allow5xx = true;
    await page.route(/\/v1\/auth\/signin/, (r) => r.fulfill({ status: 500, contentType: 'application/json', body: '{"success":false,"message":"e2e forced error"}' }));
    const s = new SignInPage(page);
    await s.goto();
    await s.fill('qa.nobody@example.com', 'whatever123');
    await s.submit.click();
    await expect(page.locator('[data-sonner-toast]').or(page.getByRole('alert')).first()).toBeVisible({ timeout: 15_000 });
    await expect(page).toHaveURL(/\/signin/);
  });

  test('sign-up password show/hide toggles', regression, async ({ page }) => {
    await page.goto('/signup');
    const pw = page.getByTestId('signup-password');
    await expect(pw.first()).toBeVisible({ timeout: 60_000 });
    await pw.first().fill('Secret123!');
    await pw.first().locator('xpath=following-sibling::button[1]').click();
    await expect(page.locator('input[type="text"]').filter({ hasNot: page.locator('[name*="email" i]') }).first()).toBeVisible();
  });

  test.fail(
    'sign-up "Confirm Password" field has its own label',
    knownBug('N-LABEL', 'Sign-up Confirm Password input has no accessible label of its own (the visible label is not attached to the input)'),
    async ({ page }) => {
      await page.goto('/signup');
      await expect(page.getByTestId('signup-confirm-password')).toBeVisible({ timeout: 60_000 });
      await expect(page.getByLabel(/confirm password/i)).toHaveCount(1, { timeout: 5_000 });
    },
  );

  test.fail(
    'sign-in and sign-up labels are attached to their inputs',
    knownBug('N-LABELS-DETACHED', 'Email Address, Password and Confirm Password labels are not attached to their inputs (no for/id or wrapping); screen readers only see placeholders'),
    async ({ page }) => {
      await page.goto('/signin', { waitUntil: 'domcontentloaded' });
      await expect(page.getByTestId('signin-email')).toBeVisible({ timeout: 60_000 });
      await expect(page.getByLabel('Email Address')).toHaveCount(1, { timeout: 5_000 });
      await expect(page.getByLabel('Password', { exact: true })).toHaveCount(1, { timeout: 5_000 });
      await page.goto('/signup', { waitUntil: 'domcontentloaded' });
      await expect(page.getByTestId('signup-email')).toBeVisible({ timeout: 60_000 });
      await expect(page.getByLabel('Email Address')).toHaveCount(1, { timeout: 5_000 });
      await expect(page.getByLabel('Password', { exact: true })).toHaveCount(1, { timeout: 5_000 });
      await expect(page.getByLabel('Confirm Password')).toHaveCount(1, { timeout: 5_000 });
    },
  );
});
