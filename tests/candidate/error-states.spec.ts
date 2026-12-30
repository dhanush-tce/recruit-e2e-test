import { test, expect } from '../../fixtures/test';
import { env } from '../../utils/env';
import { testFiles } from '../../utils/data';
import { regression } from '../../utils/tags';

const fail500 = (r: import('@playwright/test').Route) =>
  r.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ success: false, message: 'e2e forced error' }) });

/** The app must keep its shell and show some feedback instead of a blank screen. */
async function expectShellAndFeedback(page: import('@playwright/test').Page, feedback: RegExp) {
  await expect(page.getByRole('banner')).toBeVisible({ timeout: 60_000 });
  await expect(page.getByText(feedback).first()).toBeVisible({ timeout: 30_000 });
}

test.describe('Candidate - API error states (responses mocked with page.route)', () => {
  test.beforeEach(({ apiWatcher }) => {
    apiWatcher.allow5xx = true; // the 5xx below are our own mocks
  });

  test('My Jobs: job board API 500 keeps the page usable', regression, async ({ page }) => {
    await page.route(/\/recruit\/v1\/jobs\/board(\?|$)/, fail500);
    await page.goto('/my-jobs');
    await expect(page.getByRole('heading', { level: 1, name: 'Jobs' })).toBeVisible({ timeout: 60_000 });
    await expectShellAndFeedback(page, /no jobs|error|failed|try again|something went wrong/i);
  });

  test('Home: recommended jobs API 500 still renders the dashboard', regression, async ({ page }) => {
    await page.route(/\/recruit\/v1\/jobs\/recommended/, fail500);
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1, name: /^Welcome back/ })).toBeVisible({ timeout: 60_000 });
    await expect(page.getByRole('heading', { name: 'Recommended Jobs for You' })).toBeVisible();
    await expectShellAndFeedback(page, /no jobs|error|failed|try again/i);
  });

  test('Events: events API 500 keeps the page usable', regression, async ({ page }) => {
    await page.route(/inpulse\.education\/events(\?|$)/, fail500);
    await page.goto('/events');
    await expect(page.getByRole('heading', { level: 1, name: 'Events' })).toBeVisible({ timeout: 60_000 });
    await expectShellAndFeedback(page, /no events|error|failed|try again|^0$/i);
  });

  test('Job detail: API 500 shows "Job Not Found" instead of a blank page', regression, async ({ page }) => {
    await page.route(/\/recruit\/v1\/jobs\/[0-9a-f-]{36}(\?|$)/, fail500);
    await page.goto('/jobs/00000000-0000-0000-0000-000000000001');
    await expectShellAndFeedback(page, /not found|error|failed/i);
  });

  test('Profile: experiences API 500 does not crash the profile', regression, async ({ page }) => {
    await page.route(/\/recruit\/v1\/experiences/, fail500);
    await page.goto('/profile?tab=experience');
    await expect(page.getByRole('tablist')).toBeVisible({ timeout: 60_000 });
    await expect(page.getByRole('tabpanel', { name: 'Experience' })).toBeVisible();
  });

  test('network failure on a save shows "Network error" toast (portfolio add aborted)', regression, async ({ page }) => {
    await page.route((u) => u.href.startsWith(env.apiUrl), (r) =>
      ['GET', 'OPTIONS'].includes(r.request().method()) || /auth\/refresh/.test(r.request().url()) ? r.fallback() : r.abort('internetdisconnected'),
    );
    await page.goto('/onboarding?tab=portfolio');
    await page.getByRole('main').getByRole('button', { name: 'Add Portfolio' }).click();
    const d = page.getByRole('dialog');
    await d.getByRole('combobox').click();
    await page.getByRole('option', { name: 'Other', exact: true }).click();
    await d.getByRole('textbox', { name: /your_username/ }).fill('e2e-offline');
    await d.getByRole('textbox', { name: 'https://your_portfolio_url' }).fill('https://e2e.example.com/offline');
    await d.getByRole('button', { name: 'Add Portfolio' }).click();
    await expect(page.locator('[data-sonner-toast]').filter({ hasText: /network error|failed|error/i }).first()).toBeVisible({ timeout: 30_000 });
  });

  test('resume Replace: upload failure shows an error and keeps the old resume', regression, async ({ page }) => {
    const writes: string[] = [];
    await page.route((u) => u.href.startsWith(env.apiUrl), (r) => {
      if (['GET', 'OPTIONS'].includes(r.request().method()) || /auth\/refresh/.test(r.request().url())) return r.fallback();
      writes.push(r.request().url());
      return r.abort('internetdisconnected');
    });
    // Also block direct-to-storage uploads (signed URLs) so nothing is replaced.
    await page.route(/storage\.googleapis\.com|firebasestorage|amazonaws\.com/, (r) => (r.request().method() === 'GET' ? r.fallback() : r.abort()));
    await page.goto('/profile?tab=resume');
    const panel = page.getByRole('tabpanel', { name: 'Resume' });
    await expect(panel.getByRole('button', { name: 'Replace' })).toBeVisible({ timeout: 60_000 });
    const chooser = page.waitForEvent('filechooser', { timeout: 10_000 }).catch(() => null);
    await panel.getByRole('button', { name: 'Replace' }).click();
    const fc = await chooser;
    if (fc) await fc.setFiles(testFiles.pdf);
    else await page.locator('input[type=file]').last().setInputFiles(testFiles.pdf);
    await expect(page.locator('[data-sonner-toast]').filter({ hasText: /network error|failed|error/i }).first()).toBeVisible({ timeout: 30_000 });
    await expect(panel.getByRole('button', { name: 'View Resume' })).toBeVisible();
  });
});
