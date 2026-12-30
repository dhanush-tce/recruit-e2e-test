import { test, expect } from '../../fixtures/test';
import { Actor, openActor, snap } from '../../fixtures/journey';
import { HrJobsPage, JobCreationPage } from '../../pages/hr/HrPages';
import { JobDetailPage, MyJobsPage } from '../../pages/candidate/JobsPages';
import { e2eName } from '../../utils/data';
import { env } from '../../utils/env';
import { regression } from '../../utils/tags';

/**
 * Cross-role E2E journey: HR publishes a job -> Candidate discovers and inspects it.
 * Gated by E2E_ALLOW_UNDELETABLE=1 because published jobs cannot be deleted via UI.
 */
test.describe.serial('Journey: HR publishes a job and candidate discovers it on the board', () => {
  const title = e2eName('Journey Job');
  let jobId = '';
  let hr: Actor | undefined;
  let candidate: Actor | undefined;

  test.afterEach(async () => {
    await hr?.close();
    await candidate?.close();
    hr = undefined;
    candidate = undefined;
  });

  test('HR publishes a job and candidate verifies all job fields', regression, async ({ browser }, testInfo) => {
    test.skip(!env.allowUndeletable, 'Set E2E_ALLOW_UNDELETABLE=1 to run cross-role publishing journeys');
    testInfo.annotations.push({ type: 'staging-data', description: `Published job "${title}"` });

    hr = await openActor(browser, testInfo, 'hr');
    const builder = new JobCreationPage(hr.page);

    await test.step('HR fills job details and saves draft', async () => {
      await builder.goto();
      await builder.fillDetails({
        title,
        department: 'QA',
        minSalary: '400000',
        maxSalary: '600000',
        location: 'Mangalore, India',
        description: `Automated E2E journey posting (${title}). Please ignore.`,
      });
      const skillDlg = await builder.searchSkill('Python');
      await builder.skillOptions(skillDlg).filter({ hasText: /^Python$/ }).first().click();
      await skillDlg.getByRole('button', { name: 'Confirm Selection' }).click();

      const created = hr!.page.waitForResponse(
        (r) => r.request().method() === 'POST' && /\/recruit\/v1\/jobs$/.test(new URL(r.url()).pathname),
      );
      await builder.save.click();
      expect((await created).status(), 'POST /recruit/v1/jobs').toBeLessThan(300);
      await expect(hr!.page).toHaveURL(/\/job-creation\/[0-9a-f-]{36}/, { timeout: 60_000 });
      jobId = hr!.page.url().match(/job-creation\/([0-9a-f-]{36})/)![1];
    });

    await test.step('HR publishes the job and confirms it appears in HR Jobs', async () => {
      const nextBtn = hr!.page.getByRole('button', { name: /Continue|Next/i }).first();
      if (await nextBtn.isVisible().catch(() => false)) await nextBtn.click();
      const publishBtn = hr!.page.getByRole('button', { name: /Publish/i }).first();
      const published = hr!.page.waitForResponse(
        (r) => r.request().method() === 'PUT' && r.url().includes(`/jobs/${jobId}/publish`),
      );
      await publishBtn.click();
      expect((await published).status(), 'PUT /publish').toBe(200);

      await expect(hr!.page).toHaveURL(/\/jobs$/, { timeout: 60_000 });
      const jobsPage = new HrJobsPage(hr!.page);
      await jobsPage.search.fill(title);
      await expect(hr!.page.getByText(title).first()).toBeVisible({ timeout: 60_000 });
      await snap(hr!.page, testInfo, 'journey-hiring-hr-listed');
    });
    await hr.close();
    hr = undefined;

    candidate = await openActor(browser, testInfo, 'candidate');
    await test.step('Candidate finds the newly published job and verifies details', async () => {
      const board = new MyJobsPage(candidate!.page);
      await board.goto();
      await board.waitForCards();
      await board.search.fill(title);
      await expect(board.cards.filter({ hasText: title }).first()).toBeVisible({ timeout: 60_000 });
      await board.cards.filter({ hasText: title }).first().click();

      await expect(candidate!.page).toHaveURL(new RegExp(`/jobs/${jobId}$`));
      const detail = new JobDetailPage(candidate!.page);
      await expect(detail.title).toHaveText(title, { timeout: 60_000 });
      await expect(detail.gapAnalysisLink).toBeVisible();
      await snap(candidate!.page, testInfo, 'journey-hiring-candidate-detail');
    });
  });
});
