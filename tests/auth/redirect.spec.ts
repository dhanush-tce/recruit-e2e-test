import { test, expect } from '../../fixtures/test';
import { SignInPage } from '../../pages/SignInPage';
import { AppShell } from '../../pages/AppShell';
import { creds, hasCreds } from '../../utils/env';
import { regression } from '../../utils/tags';

test.describe('Sign-in redirect and logout state', () => {
  test('after sign-in the user returns to the page they asked for', regression, async ({ page }) => {
    test.skip(!hasCreds('candidate'), 'candidate credentials not set');
    await page.goto('/events');
    await expect(page).toHaveURL(/\/signin\?redirect=%2Fevents/, { timeout: 60_000 });
    const { email, password } = creds('candidate');
    await new SignInPage(page).signIn(email!, password!);
    await expect(page).toHaveURL(/\/events$/, { timeout: 60_000 });
    await expect(page.getByRole('heading', { level: 1, name: 'Events' })).toBeVisible();
  });

  test('logout clears the stored token and Back does not reopen the app', regression, async ({ page }) => {
    test.skip(!hasCreds('candidate'), 'candidate credentials not set');
    const { email, password } = creds('candidate');
    const s = new SignInPage(page);
    await s.goto();
    await s.signIn(email!, password!);
    const shell = new AppShell(page);
    await shell.waitForApp();
    await page.goto('/my-jobs');
    await expect(page.getByRole('heading', { level: 1, name: 'Jobs' })).toBeVisible({ timeout: 60_000 });
    await shell.logout();
    expect(await page.evaluate(() => localStorage.getItem('access_token'))).toBeFalsy();
    await page.goBack();
    await expect(page).toHaveURL(/\/signin/, { timeout: 30_000 });
  });
});
