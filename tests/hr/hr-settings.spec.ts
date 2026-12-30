import { test, expect, requireRole } from '../../fixtures/test';
import { HrSettingsPage } from '../../pages/hr/HrPages';
import { SignInPage } from '../../pages/SignInPage';
import { AppShell } from '../../pages/AppShell';
import { creds } from '../../utils/env';
import { knownBug, regression } from '../../utils/tags';

test.describe('HR - settings and logout', () => {
  requireRole('hr');

  test('About Organization shows name, description, website and Preview', regression, async ({ page }) => {
    const s = new HrSettingsPage(page);
    await s.goto();
    await s.tab('About Organization').click();
    await expect(s.orgName).not.toHaveValue('');
    await expect(s.orgDescription).toBeVisible();
    await expect(s.orgWebsite).toHaveValue(/^https?:\/\//);
    await expect(page.getByRole('img', { name: 'Company Logo' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Preview' })).toBeVisible();
  });

  test('Personal Details: name editable, email read-only, Cancel/Save present', regression, async ({ page }) => {
    const s = new HrSettingsPage(page);
    await s.goto('personal');
    await expect(s.tab('Personal Details')).toHaveAttribute('aria-selected', 'true');
    await expect(s.name).toBeEditable();
    await expect(s.email).toBeDisabled();
    await expect(s.email).toHaveValue(creds('hr').email!);
    await expect(page.getByRole('button', { name: 'Save' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Cancel' })).toBeVisible();
  });

  test('Personal Details: Cancel discards an unsaved name change', regression, async ({ page }) => {
    const s = new HrSettingsPage(page);
    await s.goto('personal');
    await expect(s.name).not.toHaveValue('');
    const original = await s.name.inputValue();
    await s.name.fill(`${original} E2E`);
    await page.getByRole('button', { name: 'Cancel' }).click();
    await page.reload();
    await expect(s.name).toHaveValue(original);
  });

  test('Change Password dialog has three fields and closes with Cancel (never submitted)', regression, async ({ page }) => {
    const s = new HrSettingsPage(page);
    await s.goto('personal');
    await s.changePassword.click();
    const dlg = page.getByRole('dialog', { name: 'Change Password' });
    await expect(dlg).toBeVisible();
    for (const f of ['Enter current password', 'Enter new password', 'Confirm password']) {
      await expect(dlg.getByRole('textbox', { name: f })).toBeVisible();
    }
    await expect(dlg.getByRole('button', { name: 'Update Password' })).toBeVisible();
    await dlg.getByRole('button', { name: 'Cancel' }).click();
    await expect(dlg).toBeHidden();
  });

  test.fail(
    'Change Password validates empty fields before calling the API',
    knownBug('N-CPW', 'Clicking "Update Password" with all fields empty sends PATCH /v1/auth/passwords (no client-side validation)'),
    async ({ page, writeGuard }) => {
      const s = new HrSettingsPage(page);
      await s.goto('personal');
      await s.changePassword.click();
      const dlg = page.getByRole('dialog', { name: 'Change Password' });
      await dlg.getByRole('button', { name: 'Update Password' }).click(); // the guard aborts any request
      await page.waitForTimeout(2_000);
      expect(writeGuard.blocked.filter((b) => b.includes('/auth/passwords'))).toEqual([]);
      await expect(dlg.getByRole('alert').first()).toBeVisible({ timeout: 5_000 });
    },
  );

  test('logout (with confirm) in a separate session', regression, async ({ browser }) => {
    // Own context + own sign-in so the shared HR session keeps working.
    const ctx = await browser.newContext({ storageState: { cookies: [], origins: [] } });
    const page = await ctx.newPage();
    const { email, password } = creds('hr');
    const s = new SignInPage(page);
    await s.goto();
    await s.signIn(email!, password!);
    const shell = new AppShell(page);
    await shell.waitForApp();
    await shell.logout();
    await expect(page).toHaveURL(/\/signin/);
    await page.goto('/dashboard');
    await expect(page).toHaveURL(/\/signin/, { timeout: 30_000 });
    await ctx.close();
  });
});
