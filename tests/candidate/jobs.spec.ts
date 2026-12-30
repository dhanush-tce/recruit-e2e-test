import { test, expect } from '../../fixtures/test';
import { GapAnalysisPage, JobDetailPage, MyJobsPage } from '../../pages/candidate/JobsPages';
import { env } from '../../utils/env';
import { knownBug, smoke, regression } from '../../utils/tags';

/** Opens /my-jobs, clicks the first active job and returns its id. */
async function openFirstJob(page: import('@playwright/test').Page) {
  const jobs = new MyJobsPage(page);
  await jobs.goto();
  await jobs.waitForCards();
  const card = await jobs.cardInfo(0);
  await jobs.cards.first().click();
  await page.waitForURL(/\/jobs\/[0-9a-f-]{36}$/);
  const id = page.url().match(/\/jobs\/([0-9a-f-]{36})/)![1];
  return { id, card };
}

/** Never let the suite submit a real application. */
async function blockApplyWrites(page: import('@playwright/test').Page) {
  const calls: string[] = [];
  await page.route(`${env.apiUrl}/**`, (route) => {
    const r = route.request();
    if (r.method() !== 'GET' && /appl(y|ication)/i.test(r.url())) {
      calls.push(`${r.method()} ${r.url()}`);
      return route.abort();
    }
    return route.continue();
  });
  return calls;
}

const LIST_BUDGET_MS = 15_000;

test.describe('Jobs (candidate)', () => {
  test('My Jobs lists active jobs with tabs, search and filters', smoke, async ({ page }) => {
    const jobs = new MyJobsPage(page);
    await jobs.goto();
    await jobs.waitForCards();
    await expect(jobs.tab('Active Jobs')).toBeVisible();
    await expect(jobs.tab('Past Jobs')).toBeVisible();
    await expect(jobs.tab('Applied Jobs')).toBeVisible();
    await expect(jobs.search).toBeVisible();
    await expect.poll(() => jobs.tabCount('Active Jobs'), { timeout: 30_000 }).toBeGreaterThan(0); // the badge updates after the cards render
    for (const f of ['Company', 'Job Type', 'Work Type', 'Location', 'Experience Level']) {
      await expect(page.getByRole('combobox').filter({ hasText: f })).toBeVisible();
    }
  });

  // Bug 8 (slow lists, 10-40 s) did not reproduce on v0.27.1, so this is now a
  // plain performance-budget regression test instead of a known-bug test.
  test(
    `My Jobs shows the first job within ${LIST_BUDGET_MS / 1000}s (Bug 8 regression)`,
    { tag: ['@regression'], annotation: { type: 'issue', description: 'Bug 8: slow lists - verify it stays fixed' } },
    async ({ page }) => {
      const jobs = new MyJobsPage(page);
      const start = Date.now();
      await page.goto('/my-jobs');
      const elapsed = await jobs.waitForCards(start, 60_000);
      test.info().annotations.push({ type: 'timing', description: `first job card after ${elapsed} ms` });
      expect(elapsed).toBeLessThan(LIST_BUDGET_MS);
    },
  );

  test('search filters the job list', regression, async ({ page }) => {
    const jobs = new MyJobsPage(page);
    await jobs.goto();
    await jobs.waitForCards();
    const { title } = await jobs.cardInfo(0);
    await jobs.search.fill(title);
    await expect(jobs.cards.first()).toHaveText(title, { timeout: 30_000 });
    await jobs.search.fill('zzzz-e2e-no-such-job');
    await expect(jobs.cards).toHaveCount(0, { timeout: 30_000 });
  });

  test('job detail shows description, type, deadline and CTC', smoke, async ({ page }) => {
    const { card } = await openFirstJob(page);
    const detail = new JobDetailPage(page);
    await expect(detail.title).toHaveText(card.title);
    await expect(page.getByRole('heading', { name: 'Job Descriptions:' })).toBeVisible();
    expect(await detail.field('Deadline')).toMatch(/\d{1,2}\/\d{1,2}\/\d{4}/);
    expect(await detail.field('CTC')).toMatch(/\d/);
    await expect(detail.gapAnalysisLink).toBeVisible();
  });

  test('salary format is the same on the card and the detail page', regression, async ({ page }) => {
    const { card } = await openFirstJob(page);
    const detailCtc = await new JobDetailPage(page).field('CTC');
    expect(detailCtc.replace(/\s+/g, ' ')).toBe(card.ctc);
  });

  test.fail(
    'job type is written in Title Case ("Full Time")',
    knownBug('N-JT', 'Job types are inconsistent: "full time", "full-time", "Full Time"'),
    async ({ page }) => {
      await openFirstJob(page);
      expect(await new JobDetailPage(page).field('Job Type')).toMatch(/^([A-Z][a-z]+)( [A-Z][a-z]+)*$/);
    },
  );

  test('skill gap analysis loads with Toolset/Skillset/Mindset tabs', smoke, async ({ page }) => {
    const { id } = await openFirstJob(page);
    const gap = new GapAnalysisPage(page);
    await gap.goto(id);
    for (const t of ['Toolset', 'Skillset', 'Mindset'] as const) await expect(gap.tab(t)).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Recommended Experiences' })).toBeVisible();
    await expect(page.getByText(/Something went wrong|Failed to load/i)).toHaveCount(0);
  });

  test('Easy Apply responds (applies or explains what is missing)', regression, async ({ page }) => {
    const calls = await blockApplyWrites(page);
    const { id } = await openFirstJob(page);
    const gap = new GapAnalysisPage(page);
    await gap.goto(id);
    await gap.easyApply.click();
    const dialog = page.getByRole('dialog');
    await expect
      .poll(async () => calls.length > 0 || (await dialog.count()) > 0, { timeout: 15_000 })
      .toBe(true);
    if (await dialog.count()) {
      const text = (await dialog.first().innerText()).replace(/\s+/g, ' ');
      test.info().annotations.push({ type: 'easy-apply', description: text.slice(0, 300) });
      if (/not ready to apply/i.test(text)) {
        await expect(dialog.getByRole('button', { name: 'Complete profile' })).toBeVisible();
        await dialog.getByRole('button', { name: 'Stay here' }).click();
      }
    }
  });

  test.fail(
    'job detail page has an Apply button',
    knownBug('Bug 1', 'Candidates cannot apply: job pages have no Apply button (only a link to gap analysis)'),
    async ({ page }) => {
      await openFirstJob(page);
      await expect(new JobDetailPage(page).applyButton).toBeVisible({ timeout: 10_000 });
    },
  );
});
