import { test, expect } from '../../fixtures/test';
import { HomePage } from '../../pages/candidate/HomePage';
import { AppShell } from '../../pages/AppShell';
import { knownBug, smoke, regression } from '../../utils/tags';

test.describe('Candidate - navigation, header and empty/not-found states', () => {
  for (const [href, heading] of [
    ['/my-jobs', /^Jobs$/],
    ['/gigs', /^Gigs$/],
    ['/assessments', /^Assessments$/],
    ['/events', /^Events$/],
    ['/', /^Welcome back/],
  ] as const) {
    test(`side nav link ${href} opens the page`, regression, async ({ page }) => {
      await page.goto(href === '/' ? '/events' : '/');
      await expect(page.getByRole('banner')).toBeVisible({ timeout: 60_000 });
      await page.locator(`a[href="${href}"]:visible`).first().click();
      await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible({ timeout: 60_000 });
    });
  }

  test('notifications panel lists notifications and closes', smoke, async ({ page }) => {
    await new HomePage(page).goto();
    await page.getByRole('banner').getByRole('button').first().click();
    const dlg = page.getByRole('dialog', { name: 'Notifications' });
    await expect(dlg).toBeVisible();
    await expect(dlg.getByText(/^\d+ unread$/)).toBeVisible();
    await dlg.getByRole('button', { name: 'Close' }).last().click();
    await expect(dlg).toBeHidden();
  });

  test('"Action Required" expands to show pending items (no action taken)', regression, async ({ page }) => {
    await new HomePage(page).goto();
    const toggle = page.getByRole('button', { name: /^Action Required/ });
    const hasPending = await toggle.waitFor({ timeout: 30_000 }).then(() => true, () => false);
    test.skip(!hasPending, 'no pending actions for this account');
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByRole('button', { name: /^(Verify email|Complete profile|Update events)$/ }).first()).toBeVisible();
  });

  test('"Complete profile" action opens onboarding', regression, async ({ page }) => {
    await new HomePage(page).goto();
    const toggle = page.getByRole('button', { name: /^Action Required/ });
    const hasPending = await toggle.waitFor({ timeout: 30_000 }).then(() => true, () => false);
    test.skip(!hasPending, 'no pending actions for this account');
    await toggle.click();
    const btn = page.getByRole('button', { name: 'Complete profile' });
    const hasBtn = await btn.waitFor({ timeout: 10_000 }).then(() => true, () => false);
    test.skip(!hasBtn, 'profile already complete');
    await btn.click();
    await expect(page).toHaveURL(/\/(onboarding|profile)/);
  });

  test('"View All Jobs" opens My Jobs', regression, async ({ page }) => {
    await new HomePage(page).goto();
    await page.getByRole('button', { name: 'View All Jobs' }).click();
    await expect(page).toHaveURL(/\/my-jobs/);
  });

  test('home shows an empty state when no jobs match', regression, async ({ page }) => {
    await page.route(/\/recruit\/v1\/jobs\/recommended/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: [], success: true }) }));
    await new HomePage(page).goto();
    await expect(page.getByText('No jobs match your skills yet.')).toBeVisible({ timeout: 30_000 });
  });

  test('assessments shows its empty state', regression, async ({ page }) => {
    await page.goto('/assessments');
    await expect(page.getByRole('heading', { level: 1, name: 'Assessments' })).toBeVisible({ timeout: 60_000 });
    await expect(page.getByText('No assessments found').or(page.getByRole('main').getByRole('heading', { level: 3 }).first())).toBeVisible();
  });

  test('unknown job id shows "Job Not Found"', regression, async ({ page }) => {
    await page.goto('/jobs/00000000-0000-0000-0000-000000000000');
    await expect(page.getByRole('heading', { name: 'Job Not Found' })).toBeVisible({ timeout: 60_000 });
    await expect(page.getByText("The job you're looking for doesn't exist.")).toBeVisible();
  });

  test('unknown event id goes back to the events list', regression, async ({ page }) => {
    await page.goto('/events/00000000-0000-0000-0000-000000000000');
    await expect(page).toHaveURL(/\/events$/, { timeout: 60_000 });
  });

  test('HR-only routes (/dashboard, /search) show the error page and Go Home works', regression, async ({ page }) => {
    for (const r of ['/dashboard', '/search']) {
      await page.goto(r);
      await expect(page.getByRole('heading', { name: 'Something went wrong' })).toBeVisible({ timeout: 60_000 });
    }
    await page.getByRole('button', { name: 'Go Home' }).click();
    await expect(page.getByRole('heading', { level: 1, name: /^Welcome back/ })).toBeVisible({ timeout: 60_000 });
  });

  test('unknown route auto-redirects to Home', regression, async ({ page }) => {
    await page.goto('/e2e-no-such-page');
    await expect(page).toHaveURL(/\/$/, { timeout: 30_000 });
  });

  test.fail(
    'unknown route shows a "page not found" page',
    knownBug('N-404', 'Unknown routes show "Oops! Something went wrong" and auto-redirect home instead of a 404 page'),
    async ({ page }) => {
      await page.goto('/e2e-no-such-page');
      await expect(page.getByText(/not found|404/i).first()).toBeVisible({ timeout: 10_000 });
    },
  );

  test('messages page renders real messaging layout and breadcrumb returns Home', regression, async ({ page }) => {
    await page.goto('/messages');
    await expect(page.getByRole('navigation', { name: 'breadcrumb' })).toBeVisible({ timeout: 60_000 });
    await expect(page.getByText('Resume - Samanvitha')).toHaveCount(0, { timeout: 5_000 });
    await page.getByRole('navigation', { name: 'breadcrumb' }).getByRole('link', { name: 'Home' }).click();
    await expect(page.getByRole('heading', { level: 1, name: /^Welcome back/ })).toBeVisible({ timeout: 60_000 });
  });

  test('footer shows the copyright and version', regression, async ({ page }) => {
    await new HomePage(page).goto();
    await expect(page.getByText(/© \d{4} Inunity Pvt Ltd/)).toBeVisible();
    await expect(new AppShell(page).footerVersion).toBeVisible();
  });
});
