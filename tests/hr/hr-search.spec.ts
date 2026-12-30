import { test, expect, requireRole } from '../../fixtures/test';
import { HrHistoryPage, HrHomePage } from '../../pages/hr/HrPages';
import { env } from '../../utils/env';
import { knownBug, smoke, regression } from '../../utils/tags';

/** The QA candidate test account (its own profile is the only one the suite opens). */
const QA_CANDIDATE_ID = process.env.QA_CANDIDATE_ID || 'ec82a2ca-f6d4-4ad7-bdbf-c556c237c65d';

test.describe('HR - search, history and profiles', () => {
  requireRole('hr');

  test('search history lists previous searches with pagination', smoke, async ({ page }) => {
    const h = new HrHistoryPage(page);
    await h.goto();
    await expect(page).toHaveURL(/\/search\/[0-9a-f-]{36}$/);
    await expect(h.tab('Previous Searches')).toHaveAttribute('aria-selected', 'true');
    await expect(h.count).toBeVisible();
    await expect(h.pagination).toBeVisible();
    await expect(page.getByRole('heading', { level: 2, name: 'Search Results' })).toBeVisible();
    await expect(page.getByText(/^Query: /)).toBeVisible();
    await expect(page.getByText(/^Found \d+ profiles$/)).toBeVisible({ timeout: 60_000 });
  });

  test('history filter narrows the list', regression, async ({ page }) => {
    const h = new HrHistoryPage(page);
    await h.goto();
    await expect(h.count).toBeVisible();
    await h.filter.fill('zzzz-e2e-no-such-query');
    await expect(h.dates).toHaveCount(0, { timeout: 15_000 });
  });

  test('pagination moves to page 2', regression, async ({ page }) => {
    const h = new HrHistoryPage(page);
    await h.goto();
    const firstBefore = await h.dates.first().innerText();
    await h.pagination.getByRole('link', { name: '2', exact: true }).click();
    await expect.poll(async () => h.dates.first().innerText()).not.toBe(firstBefore);
  });

  test('clicking a previous search opens its results', regression, async ({ page }) => {
    const h = new HrHistoryPage(page);
    await h.goto();
    await expect(h.dates.nth(1)).toBeVisible();
    const query = await h.itemQuery(1);
    expect(query).not.toBe('');
    await h.dates.nth(1).click();
    await expect(page.getByText(`Query: ${query}`)).toBeVisible({ timeout: 60_000 });
  });

  test('Viewed Profiles tab lists profiles with view counts', regression, async ({ page }) => {
    const h = new HrHistoryPage(page);
    await h.goto();
    // The page re-selects "Previous Searches" when the latest search loads - wait for it first.
    await expect(page.getByText(/^Found \d+ profiles$/)).toBeVisible({ timeout: 60_000 });
    await h.openTab('Viewed Profiles');
    await expect(page.getByRole('tabpanel').getByRole('heading', { level: 3 }).first()).toBeVisible({ timeout: 60_000 });
    await expect(page.getByRole('tabpanel').getByText(/\d+ views?/).first()).toBeVisible();
  });

  test('viewed-profiles page lists profiles', regression, async ({ page }) => {
    await page.goto('/viewed-profiles');
    await expect(page.getByRole('heading', { level: 1, name: 'Viewed profiles' })).toBeVisible({ timeout: 60_000 });
    await expect(page.getByRole('heading', { level: 3 }).first()).toBeVisible();
  });

  test('candidate profile (QA test account) shows tabs and details; the view is not recorded', regression, async ({ page, writeGuard }) => {
    await page.goto(`/profile/${QA_CANDIDATE_ID}`);
    await expect(page.getByRole('tab', { name: 'Personal Info' })).toBeVisible({ timeout: 60_000 });
    for (const t of ['Toolset', 'Skillset', 'Mindset', 'Projects', 'Personal Info', 'Experience', 'Awards', 'Events', 'Marks Card', 'Timeline']) {
      await expect(page.getByRole('tab', { name: t, exact: true })).toBeVisible();
    }
    await expect(page.getByRole('heading', { name: 'Profile Information' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Contact' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Leave your feedback' })).toBeVisible();
    for (const t of ['Experience', 'Awards', 'Marks Card', 'Timeline']) {
      await page.getByRole('tab', { name: t, exact: true }).click();
      await expect(page.getByRole('tabpanel', { name: t })).toBeVisible();
    }
    await expect.poll(() => writeGuard.blocked.some((b) => b.includes('/views'))).toBe(true); // view POST was blocked
  });

  test('unknown profile id redirects home', regression, async ({ page }) => {
    await page.goto('/profile/00000000-0000-0000-0000-000000000000');
    await expect(page).toHaveURL(/\/$/, { timeout: 60_000 });
  });

  test(
    'a failed search shows an error (no history entry is created)',
    regression,
    async ({ page, apiWatcher }) => {
      apiWatcher.allow5xx = true;
      // The search is GET /recruit/v1/search?query=... - always fulfilled here so no history entry is created.
      await page.route(/\/recruit\/v1\/search\?/, (r) => r.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"e2e forced error"}' }));
      const home = new HrHomePage(page);
      await home.goto();
      await home.query.fill('java developer');
      await home.query.press('Enter');
      await expect(page.locator('[data-sonner-toast]').or(page.getByRole('alert')).filter({ hasText: /error|failed|try again|went wrong/i }).first()).toBeVisible({ timeout: 30_000 });
    },
  );

  test('a new search returns results and is added to history (E2E_ALLOW_UNDELETABLE=1 only)', regression, async ({ page, writeGuard }) => {
    test.skip(!env.allowUndeletable, 'search history entries cannot be deleted - set E2E_ALLOW_UNDELETABLE=1 to run');
    writeGuard.allow.push('/recruit/v1/search');
    const q = `E2E ${Date.now()} react developer`;
    const home = new HrHomePage(page);
    await home.goto();
    await home.query.fill(q);
    await home.query.press('Enter');
    await expect(page.getByText(/^Found \d+ profiles$/)).toBeVisible({ timeout: 180_000 });
    const h = new HrHistoryPage(page);
    await h.goto();
    await expect(page.getByText(q).first()).toBeVisible();
  });
});
