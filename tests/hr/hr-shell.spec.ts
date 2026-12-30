import { test, expect, requireRole } from '../../fixtures/test';
import { HrHomePage, HrShell } from '../../pages/hr/HrPages';
import { knownBug, smoke, regression } from '../../utils/tags';

test.describe('HR - home, navigation and shell', () => {
  requireRole('hr');

  test('home shows welcome, search box, filters and recommended profiles', smoke, async ({ page }) => {
    const home = new HrHomePage(page);
    await home.goto();
    await expect(home.query).toBeVisible();
    for (const f of ['College', 'Branch', 'Semester', 'CGPA', 'Availability'] as const) await expect(home.filter(f)).toBeVisible();
    await expect(home.reset).toBeVisible();
    await expect(home.recommendedHeading).toBeVisible({ timeout: 90_000 });
    await expect(page.getByRole('main').getByRole('heading', { level: 3 }).first()).toBeVisible();
    await expect(page.getByText(/v\d+\.\d+\.\d+/).first()).toBeVisible();
  });

  test('College filter opens a searchable checklist; Reset does not submit a search', regression, async ({ page }) => {
    const home = new HrHomePage(page);
    await home.goto();
    await home.filter('College').click();
    const pop = page.getByRole('dialog').filter({ has: page.getByRole('textbox', { name: 'Search...' }) });
    await expect(pop).toBeVisible({ timeout: 30_000 });
    await expect(pop.getByRole('checkbox').first()).toBeVisible();
    await page.keyboard.press('Escape');
    await home.query.fill('e2e query not submitted'); // never submitted (Enter would store a history entry)
    await home.welcome.click(); // close the recent-searches dropdown
    await home.reset.click();
    await expect(page).toHaveURL(/\/$/);
    await expect(home.recommendedHeading).toBeVisible();
  });

  for (const [href, check] of [
    ['/search', /\/search(\/[0-9a-f-]{36})?$/],
    ['/dashboard', /\/dashboard$/],
    ['/jobs', /\/jobs$/],
    ['/gigs', /\/gigs$/],
    ['/messages', /\/messages$/],
    ['/', /\/$/],
  ] as const) {
    test(`side nav link ${href} navigates`, regression, async ({ page }) => {
      await new HrHomePage(page).goto();
      if (href === '/') await page.goto('/jobs');
      await new HrShell(page).navLink(href).click();
      await expect(page).toHaveURL(check, { timeout: 30_000 });
    });
  }

  test('Post Job / Gig opens dialog: Job tab goes to Job Builder, Gig tab offers AI and Gig Builder', regression, async ({ page }) => {
    await new HrHomePage(page).goto();
    const dlg = await new HrShell(page).openCreateJob();
    await expect(dlg.getByText('Upload Job Description (PDF)')).toBeVisible();
    await expect(dlg.getByRole('button', { name: 'Upload PDF' })).toBeVisible();

    const gigTab = dlg.getByRole('tab', { name: 'Gig' });
    if (await gigTab.isVisible()) {
      await gigTab.click();
      await expect(dlg.getByRole('button', { name: /Start with AI/i })).toBeVisible();
      await expect(dlg.getByRole('button', { name: /Go to Gig Builder/i })).toBeVisible();
      await dlg.getByRole('tab', { name: 'Job' }).click();
    }

    await dlg.getByRole('button', { name: 'Go to Job Builder' }).click();
    await expect(page).toHaveURL(/\/job-creation$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Job Creation' })).toBeVisible();
  });

  test('Create Job: PDF upload shows Discard/Create Job; Discard clears it (nothing created)', regression, async ({ page }) => {
    await new HrHomePage(page).goto();
    const dlg = await new HrShell(page).openCreateJob();
    await expect(page.locator('input[type=file]')).toHaveAttribute('accept', 'application/pdf');
    await page.locator('input[type=file]').setInputFiles('test-data/resume.pdf');
    await expect(dlg.getByText('resume.pdf')).toBeVisible();
    await expect(dlg.getByRole('button', { name: 'Create Job' })).toBeVisible();
    await dlg.getByRole('button', { name: 'Discard' }).click();
    await expect(dlg.getByText('resume.pdf')).toBeHidden();
    await expect(dlg.getByRole('button', { name: 'Go to Job Builder' })).toBeVisible();
    await dlg.getByRole('button', { name: 'Close' }).click();
    await expect(dlg).toBeHidden();
  });

  test('Create Job from PDF shows an error when the upload fails (request blocked, nothing created)', regression, async ({ page, writeGuard }) => {
    await new HrHomePage(page).goto();
    const dlg = await new HrShell(page).openCreateJob();
    await page.locator('input[type=file]').setInputFiles('test-data/resume.pdf');
    await dlg.getByRole('button', { name: 'Create Job' }).click();
    await expect(page.locator('[data-sonner-toast]').first()).toBeVisible({ timeout: 30_000 });
    expect(writeGuard.blocked.length).toBeGreaterThan(0);
    await expect(page).not.toHaveURL(/\/job-creation\/[0-9a-f-]{36}/);
  });

  test('notifications panel opens and closes', regression, async ({ page }) => {
    await new HrHomePage(page).goto();
    await new HrShell(page).bell.click();
    const dlg = page.getByRole('dialog', { name: 'Notifications' });
    await expect(dlg).toBeVisible();
    await expect(dlg.getByText(/\d+ unread/)).toBeVisible();
    await dlg.getByRole('button', { name: 'Close' }).first().click();
    await expect(dlg).toBeHidden();
  });

  test('user menu: View Profile opens Settings > Personal Details', regression, async ({ page }) => {
    await new HrHomePage(page).goto();
    await new HrShell(page).userMenu.click();
    const menu = page.getByRole('menu');
    await expect(menu.getByRole('menuitem', { name: 'Logout' })).toBeVisible();
    await menu.getByRole('menuitem', { name: 'View Profile' }).click();
    await expect(page).toHaveURL(/\/settings\?tab=personal/);
  });

  test('assessments shows "Coming Soon"', regression, async ({ page }) => {
    await page.goto('/assessments');
    await expect(page.getByRole('heading', { level: 1, name: 'Assessments' })).toBeVisible({ timeout: 60_000 });
    await expect(page.getByRole('heading', { name: 'Coming Soon' })).toBeVisible();
  });

  test('candidate-only route /my-jobs shows the error page and Go Home works', regression, async ({ page }) => {
    await page.goto('/my-jobs');
    await expect(page.getByRole('heading', { name: 'Something went wrong' })).toBeVisible({ timeout: 60_000 });
    await page.getByRole('button', { name: 'Go Home' }).click();
    await expect(page).toHaveURL(/\/$/);
  });

  test.fail(
    'unknown route shows a "page not found" page',
    knownBug('N-404', 'Unknown routes show "Oops! Something went wrong" (and auto-redirect) instead of a 404 page'),
    async ({ page }) => {
      await page.goto('/e2e-no-such-page');
      await expect(page.getByText(/not found|404/i).first()).toBeVisible({ timeout: 20_000 });
    },
  );

  test('messages page renders real thread workspace without hard-coded demo attachments', regression, async ({ page }) => {
    await page.goto('/messages');
    await expect(page.getByRole('navigation', { name: 'breadcrumb' })).toBeVisible({ timeout: 60_000 });
    await expect(page.getByText('Resume - Samanvitha')).toHaveCount(0, { timeout: 5_000 });
  });
});
