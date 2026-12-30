import { test, expect } from '../../fixtures/test';
import { HomePage } from '../../pages/candidate/HomePage';
import { AppShell } from '../../pages/AppShell';
import { OnboardingPage, PersonalInfoSection } from '../../pages/candidate/OnboardingPage';
import { creds } from '../../utils/env';
import { knownBug, smoke, regression } from '../../utils/tags';

test.describe('Candidate home', () => {
  test('home loads with stats, nav and version', smoke, async ({ page }) => {
    const home = new HomePage(page);
    await home.goto();
    await expect(home.stats).toHaveCount(4);
    await expect(home.recommendedJobs).toBeVisible();
    for (const href of ['/', '/my-jobs', '/assessments', '/events']) {
      // The app renders a hidden mobile nav too; check the visible link.
      await expect(page.locator(`a[href="${href}"]:visible`).first()).toBeVisible();
    }
    await expect(new AppShell(page).footerVersion).toBeVisible();
  });

  test('user menu has View Profile and Logout', regression, async ({ page }) => {
    await new HomePage(page).goto();
    const menu = await new AppShell(page).openUserMenu();
    await expect(menu.getByRole('menuitem', { name: 'View Profile' })).toBeVisible();
    await expect(menu.getByRole('menuitem', { name: 'Logout' })).toBeVisible();
    await menu.getByRole('menuitem', { name: 'View Profile' }).click();
    await expect(page).toHaveURL(/\/profile/);
  });

  test.fail(
    'welcome greets the user by profile name, not email handle',
    knownBug('Bug 20', 'Home says "Welcome back, <email handle>!" instead of the profile name'),
    async ({ page }) => {
      const ob = new OnboardingPage(page);
      await ob.goto('personal-info');
      const profileName = (await ob.main.getByRole('heading', { level: 4 }).first().innerText()).trim();
      const home = new HomePage(page);
      await home.goto();
      const greeted = await home.greetedName();
      const handle = creds('candidate').email!.split('@')[0];
      expect(greeted).not.toBe(handle);
      expect(greeted).toBe(profileName);
    },
  );

  test('assessments page loads', regression, async ({ page }) => {
    await page.goto('/assessments');
    await expect(page.getByRole('heading', { level: 1, name: 'Assessments' })).toBeVisible({ timeout: 60_000 });
    await expect(page.getByText('Manage and track assessment progress')).toBeVisible();
  });
});
