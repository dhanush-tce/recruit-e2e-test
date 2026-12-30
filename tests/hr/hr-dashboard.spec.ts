import { test, expect, requireRole } from '../../fixtures/test';
import { ApplicantsPage, DASHBOARD_STATS, HrDashboardPage, HrJobsPage } from '../../pages/hr/HrPages';
import { knownBug, smoke, regression } from '../../utils/tags';

/** The job with the most applications on the dashboard. */
async function busiestJob(page: import('@playwright/test').Page): Promise<[string, number]> {
  const d = new HrDashboardPage(page);
  await d.goto();
  const counts = await d.applicationCounts();
  test.skip(counts.size === 0, 'no jobs with applications on the dashboard');
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
}

async function openJob(page: import('@playwright/test').Page, title: string) {
  const jobs = new HrJobsPage(page);
  await jobs.goto();
  await jobs.search.fill(title);
  await expect(jobs.row(title)).toBeVisible();
  await jobs.row(title).locator('td').nth(1).click();
  await expect(page).toHaveURL(/\/jobs\/[0-9a-f-]{36}$/);
}

test.describe('HR - dashboard and applicants', () => {
  requireRole('hr');

  test('dashboard shows the four stat cards and both tables', smoke, async ({ page }) => {
    const d = new HrDashboardPage(page);
    await d.goto();
    for (const s of DASHBOARD_STATS) await expect(page.getByText(s, { exact: true })).toBeVisible();
    await expect(page.getByText('compared to last month').first()).toBeVisible();
    for (const h of ['Roles', 'Created on', 'No. of views', 'No. of applied']) {
      await expect(d.analyticsTable.getByRole('columnheader', { name: h })).toBeVisible();
    }
    for (const h of ['Sl. No.', 'Jobs', 'Application', 'Shortlisted', 'Offered', 'Hired', 'Rejected']) {
      await expect(d.statusTable.getByRole('columnheader', { name: h, exact: true })).toBeVisible();
    }
    await expect(page.getByText('No. of Application received by Institutions')).toBeVisible();
  });

  test('"View all" buttons navigate to the jobs list', regression, async ({ page }) => {
    const d = new HrDashboardPage(page);
    await d.goto();
    await page.getByRole('button', { name: 'View all' }).first().click();
    await expect(page).toHaveURL(/\/jobs/);
  });

  test.fail(
    'dashboard has a page heading',
    knownBug('N-A11Y-H1', 'HR dashboard has no headings at all (no h1), so screen readers cannot find the page title'),
    async ({ page }) => {
      await new HrDashboardPage(page).goto();
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible({ timeout: 5_000 });
    },
  );

  test.fail(
    "dashboard application counts match each job's applicant list",
    knownBug('H3', 'Dashboard "Application" count differs from "Total Applicants" on the job page (e.g. 7 vs 8)'),
    async ({ page }) => {
      const [title, dashCount] = await busiestJob(page);
      await openJob(page, title);
      const total = await new ApplicantsPage(page).totalCount();
      expect(total, `${title}: dashboard ${dashCount} vs job page ${total}`).toBe(dashCount);
    },
  );

  test('applicant list: total, filters, columns and rows', regression, async ({ page }) => {
    const [title] = await busiestJob(page);
    await openJob(page, title);
    const ap = new ApplicantsPage(page);
    expect(await ap.totalCount()).toBeGreaterThan(0);
    for (const f of ['All Categories', 'All Skills', 'All Status'] as const) await expect(ap.filter(f)).toBeVisible();
    for (const h of ['Rank', 'Applicant Name', 'Matching Skills', 'Applied on', 'Category', 'Type', 'Status']) {
      await expect(ap.table.getByRole('columnheader', { name: h })).toBeVisible();
    }
    await expect(ap.dataRows.first()).toBeVisible();
    await expect(ap.invitedOnly).toBeVisible();
    await expect(page.getByRole('button', { name: 'Help Me' })).toBeVisible();
  });

  test('applicant filters list the expected options (read-only)', regression, async ({ page }) => {
    const [title] = await busiestJob(page);
    await openJob(page, title);
    const ap = new ApplicantsPage(page);
    await ap.totalCount();
    await ap.filter('All Status').click();
    for (const s of ['Pending', 'Screened', 'Shortlisted', 'Rejected', 'Accepted']) {
      await expect(page.getByRole('option').filter({ hasText: new RegExp(`^${s}$`, 'i') })).toBeVisible();
    }
    await page.keyboard.press('Escape');
    await ap.filter('All Categories').click();
    for (const s of ['Best Fit', 'Best Bet', 'Stretch Fit', 'Not Fit']) {
      await expect(page.getByRole('option').filter({ hasText: new RegExp(`^${s}$`, 'i') })).toBeVisible();
    }
    await page.keyboard.press('Escape');
  });

  test('Status filter "Pending" only shows pending applicants', regression, async ({ page }) => {
    const [title] = await busiestJob(page);
    await openJob(page, title);
    const ap = new ApplicantsPage(page);
    await ap.totalCount();
    await ap.filter('All Status').click();
    await page.getByRole('option').filter({ hasText: /^pending$/i }).click();
    await page.waitForTimeout(1_500);
    await ap.waitLoaded();
    const statuses = await ap.dataRows.locator('td:last-child').allInnerTexts();
    for (const s of statuses.filter((t) => !/no .*found/i.test(t))) expect(s.trim().toLowerCase()).toBe('pending');
  });

  test.fail(
    'applicant list has no duplicate rows',
    knownBug('N-DUPROW', 'The same applicant is listed more than once on a job\'s applicant list'),
    async ({ page }) => {
      const [title] = await busiestJob(page);
      await openJob(page, title);
      const keys = await new ApplicantsPage(page).rowKeys();
      const names = keys.map((k) => k.split(' | ')[0]);
      expect(names.filter((k, i) => names.indexOf(k) !== i)).toEqual([]);
    },
  );

  test('applicant review page shows the stage dropdown with every stage (never changed)', regression, async ({ page, writeGuard }) => {
    const [title] = await busiestJob(page);
    await openJob(page, title);
    const ap = new ApplicantsPage(page);
    await ap.waitLoaded();
    const name = (await ap.dataRows.first().locator('td').nth(2).innerText()).trim().split('\n').pop()!.trim();
    await ap.dataRows.first().locator('td').nth(2).getByText(name, { exact: true }).click();
    await expect(page).toHaveURL(/\/applicants$/);
    await expect(page.getByRole('link', { name: 'Applicant Reviews' })).toBeVisible();
    for (const t of ['Toolset', 'Skillset', 'Mindset', 'Projects', 'Personal Info', 'Experience', 'Awards', 'Events', 'Marks Card', 'Timeline']) {
      await expect(page.getByRole('tab', { name: t, exact: true })).toBeVisible();
    }
    const stage = page.getByRole('combobox').filter({ hasText: /^(pending|screened|shortlisted|rejected|accepted)$/i }).first();
    await expect(stage).toBeVisible();
    await stage.click();
    for (const s of ['Pending', 'Screened', 'Shortlisted', 'Rejected', 'Accepted']) {
      await expect(page.getByRole('option').filter({ hasText: new RegExp(`^${s}$`, 'i') })).toBeVisible();
    }
    await page.keyboard.press('Escape'); // never change a real applicant's stage
    expect(writeGuard.blocked.filter((b) => /status|stage|application/i.test(b))).toEqual([]);
  });
});
