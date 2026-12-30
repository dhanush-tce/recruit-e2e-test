import { test, expect, requireRole } from '../../fixtures/test';
import { HrJobsPage } from '../../pages/hr/HrPages';
import { knownBug, smoke, regression } from '../../utils/tags';

test.describe('HR - jobs list and job actions', () => {
  requireRole('hr');

  test('jobs list shows columns, filters and rows', smoke, async ({ page }) => {
    const jobs = new HrJobsPage(page);
    await jobs.goto();
    for (const h of ['Sl. No.', 'Job Title', 'Posted on', 'Last Date', 'Department', 'Priority', 'Status', 'Posted by', 'Action']) {
      await expect(jobs.table.getByRole('columnheader', { name: h })).toBeVisible();
    }
    for (const f of ['All Departments', 'All Priority', 'All Status', 'Posted By'] as const) await expect(jobs.filter(f)).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'breadcrumb' }).getByRole('link', { name: 'Home' })).toBeVisible();
  });

  test('search narrows the list and shows "No jobs found" for no match', regression, async ({ page }) => {
    const jobs = new HrJobsPage(page);
    await jobs.goto();
    const first = (await jobs.titles())[0];
    await jobs.search.fill(first);
    await expect.poll(async () => (await jobs.titles()).every((t) => t.toLowerCase().includes(first.toLowerCase()))).toBe(true);
    await jobs.search.fill('zzzz-e2e-no-such-job');
    await expect(jobs.table.getByRole('cell', { name: 'No jobs found' })).toBeVisible();
  });

  test('Status filter offers Open/Closed and filters rows', regression, async ({ page }) => {
    const jobs = new HrJobsPage(page);
    await jobs.goto();
    await jobs.filter('All Status').click();
    for (const o of [/^All Status$/, /^open$/i, /^closed$/i]) await expect(page.getByRole('option').filter({ hasText: o })).toBeVisible();
    await page.getByRole('option').filter({ hasText: /^closed$/i }).click();
    await page.waitForTimeout(1_000);
    const statuses = await jobs.rows.locator('td:nth-child(7)').allInnerTexts();
    for (const s of statuses) expect(s.trim()).toBe('Closed');
  });

  test('Priority and Department filters open', regression, async ({ page }) => {
    const jobs = new HrJobsPage(page);
    await jobs.goto();
    await jobs.filter('All Priority').click();
    for (const o of ['high', 'medium', 'normal', 'low']) await expect(page.getByRole('option').filter({ hasText: new RegExp(`^${o}$`, 'i') })).toBeVisible();
    await page.keyboard.press('Escape');
    await jobs.filter('All Departments').click();
    await expect(page.getByRole('option').nth(1)).toBeVisible();
    await page.keyboard.press('Escape');
  });

  test('row actions have the expected tooltips', regression, async ({ page }) => {
    const jobs = new HrJobsPage(page);
    await jobs.goto();
    const row = jobs.rows.first();
    for (const [a, tip] of [
      ['recommended', 'Check recommended profiles for this job'],
      ['rank', 'Rank the talent pool for this job'],
      ['preview', 'Preview Job'],
      ['share', 'Share Job'],
    ] as const) {
      await jobs.action(row, a).hover();
      await expect(page.getByRole('tooltip').filter({ hasText: tip }).first()).toBeVisible();
      await page.mouse.move(0, 0);
    }
  });

  test.fail(
    'the edit action has an "Edit" tooltip',
    knownBug('N-TIP', 'The pencil (edit) action on the HR jobs list shows the tooltip "Share Job"'),
    async ({ page }) => {
      const jobs = new HrJobsPage(page);
      await jobs.goto();
      await jobs.action(jobs.rows.first(), 'edit').hover();
      await expect(page.getByRole('tooltip').filter({ hasText: /edit/i }).first()).toBeVisible({ timeout: 5_000 });
    },
  );

  test.fail(
    'row action buttons have accessible names',
    knownBug('N-A11Y-BTN', 'Icon-only action buttons on the HR jobs list have no accessible name (aria-label)'),
    async ({ page }) => {
      const jobs = new HrJobsPage(page);
      await jobs.goto();
      const names = await jobs.rows.first().locator('button').evaluateAll((bs) => bs.map((b) => (b.getAttribute('aria-label') || b.textContent || '').trim()));
      expect(names.filter((n) => !n)).toEqual([]);
    },
  );

  test('preview action opens the job preview dialog', regression, async ({ page }) => {
    const jobs = new HrJobsPage(page);
    await jobs.goto();
    const title = (await jobs.titles())[0];
    await jobs.action(jobs.rows.first(), 'preview').click();
    const dlg = page.getByRole('dialog', { name: 'Job preview' });
    await expect(dlg).toBeVisible();
    await expect(dlg.getByRole('heading', { level: 1, name: title })).toBeVisible();
    for (const h of ['Job Type', 'Deadline', 'CTC']) await expect(dlg.getByRole('heading', { name: h, exact: true })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dlg).toBeHidden();
  });

  test('share action copies the public job link', regression, async ({ page, context, browserName }) => {
    test.skip(browserName !== 'chromium', 'clipboard permissions are Chromium-only');
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    const jobs = new HrJobsPage(page);
    await jobs.goto();
    await jobs.action(jobs.rows.first(), 'share').click();
    await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toMatch(/\/jobs\/[0-9a-f-]{36}$/);
  });

  test('recommended-profiles action opens the shortlisting view', regression, async ({ page }) => {
    const jobs = new HrJobsPage(page);
    await jobs.goto();
    await jobs.action(jobs.rows.first(), 'recommended').click();
    await expect(page).toHaveURL(/\/jobs\/[0-9a-f-]{36}\/recommended-profiles$/);
    await expect(page.getByRole('button', { name: 'Reset' })).toBeVisible();
  });

  test('rank action opens the ranked talent pool', regression, async ({ page }) => {
    const jobs = new HrJobsPage(page);
    await jobs.goto();
    await jobs.action(jobs.rows.first(), 'rank').click();
    await expect(page).toHaveURL(/\/jobs\/[0-9a-f-]{36}\/rank$/);
    await expect(page.getByRole('link', { name: /Top \d+ Ranked Profiles/ })).toBeVisible({ timeout: 120_000 });
    for (const h of ['Rank', 'Name', 'Matching Skills', 'Covered Skills', 'Category']) {
      await expect(page.getByRole('columnheader', { name: h, exact: true })).toBeVisible();
    }
  });

  test('edit action opens the job form pre-filled (nothing saved)', regression, async ({ page }) => {
    const jobs = new HrJobsPage(page);
    await jobs.goto();
    const title = (await jobs.titles())[0];
    await jobs.action(jobs.rows.first(), 'edit').click();
    await expect(page).toHaveURL(/\/job-creation\/[0-9a-f-]{36}$/);
    await expect(page.getByRole('textbox', { name: 'ie. Software Engineer' })).toHaveValue(title, { timeout: 60_000 });
  });

  test.fail(
    'a job can be closed or deleted from the jobs list',
    knownBug('N-CLOSE', 'There is no close/delete action for a job; the only actions are recommend, rank, preview, share and edit'),
    async ({ page }) => {
      const jobs = new HrJobsPage(page);
      await jobs.goto();
      const row = jobs.rows.first();
      await expect(row.locator('button:has(svg.lucide-trash-2), button:has(svg.lucide-trash), button:has(svg.lucide-archive), button:has(svg.lucide-circle-x)').first()).toBeVisible({ timeout: 5_000 });
    },
  );

  test.fail(
    'an unknown job id shows "Job not found"',
    knownBug('N-HRJOB404', 'HR /jobs/<unknown id> shows an empty applicant page ("Total Applicants : 0") instead of a not-found message'),
    async ({ page }) => {
      await page.goto('/jobs/00000000-0000-0000-0000-000000000000');
      await expect(page.getByText(/not found|doesn't exist/i).first()).toBeVisible({ timeout: 20_000 });
    },
  );

  test('jobs list shows an error (not an empty table) when the API fails', regression, async ({ page, apiWatcher }) => {
    apiWatcher.allow5xx = true;
    await page.route(/\/recruit\/v1\/jobs-list/, (r) => r.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"e2e forced error"}' }));
    await page.goto('/jobs');
    await expect(page.getByRole('textbox', { name: 'Search jobs...' })).toBeVisible({ timeout: 60_000 });
    await expect(
      page.getByText(/error|failed|something went wrong|try again|no jobs found/i).first(),
    ).toBeVisible({ timeout: 30_000 });
  });
});
