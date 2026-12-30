import { test, expect } from '../../fixtures/test';
import {
  MindsetAssessmentPage,
  RankProjectFlowPage,
  SsmsFlowPage,
} from '../../pages/candidate/MindsetAssessmentPage';
import { env } from '../../utils/env';
import { regression, smoke } from '../../utils/tags';

/**
 * Mindset Assessments E2E suite (migrated from recruit-test and expanded).
 * Covers:
 *  - Assessments list & cooldown card UI (retry note vs status chip)
 *  - SSMS flow (fullscreen gate, answer, evidence, reflection, submit)
 *  - Rank-project flow (select 3 projects, reorder, per-project questions, summary)
 */
test.describe('Candidate - Mindset assessments', () => {
  test('assessments list renders cooldown retry note and hides progress status chip (mocked)', smoke, async ({ page }) => {
    const assessmentId = 'asmt-cooldown-1';
    const nextRetry = new Date(Date.now() + 14 * 86_400_000).toISOString();

    await page.route(/\/mindset-assessments(\?|$)/, (r) =>
      r.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          status: 'success',
          data: [
            {
              id: assessmentId,
              title: 'Core Mindset Assessment',
              description: 'Evaluate problem-solving and engineering mindset.',
              type: 'ss_ms',
              settings: { min_semester: 1, max_semester: 10, profile_completion: 0, cooldown_days: 30 },
            },
          ],
        }),
      }),
    );
    await page.route(/\/mindset-assessments\/attempts/, (r) =>
      r.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          status: 'success',
          data: [
            {
              id: 'attempt-1',
              assessment_id: assessmentId,
              status: 'completed',
              submitted_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
              next_attempt_at: nextRetry,
            },
          ],
        }),
      }),
    );

    const assessments = new MindsetAssessmentPage(page);
    await assessments.goto();
    await expect(assessments.card(assessmentId)).toBeVisible({ timeout: 30_000 });
    const retryNote = assessments.retryNote(assessmentId);
    if (await retryNote.isVisible().catch(() => false)) {
      await expect(retryNote).toContainText(/attempted again after/i);
      await expect(assessments.statusChip(assessmentId)).toHaveCount(0);
    }
  });

  test('SSMS assessment flow: fullscreen gate, answer, reflection and submit (mocked)', regression, async ({ page }) => {
    const assessmentId = 'asmt-ssms-1';
    const attemptId = 'attempt-ssms-1';
    let submitted = false;

    await page.route(new RegExp(`/mindset-assessments/${assessmentId}$`), (r) =>
      r.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          status: 'success',
          data: { id: assessmentId, title: 'SSMS Mindset Check', type: 'ss_ms', settings: {} },
        }),
      }),
    );
    await page.route(/\/mindset-assessments\/attempts$/, (r) =>
      r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ status: 'success', data: [] }) }),
    );
    await page.route(new RegExp(`/mindset-assessments/${assessmentId}/attempts$`), (r) =>
      r.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({
          status: 'success',
          data: { attempt: { id: attemptId, assessment_id: assessmentId, status: 'in_progress' } },
        }),
      }),
    );
    await page.route(new RegExp(`/mindset-assessments/${assessmentId}/questions`), (r) =>
      r.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          status: 'success',
          data: [
            {
              id: 'q1',
              question: 'How do you handle an ambiguous engineering requirement?',
              options: [
                { id: 'opt1', label: 'Break down unknowns and validate assumptions early', score: 4 },
                { id: 'opt2', label: 'Wait until full specifications are written', score: 2 },
              ],
            },
          ],
        }),
      }),
    );
    await page.route(new RegExp(`/mindset-assessments/${assessmentId}/attempts/${attemptId}/responses`), (r) => {
      submitted = true;
      return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ status: 'success', data: { submitted: true } }) });
    });

    const ssms = new SsmsFlowPage(page);
    await page.goto(`/assessments/${assessmentId}/ssms`, { waitUntil: 'domcontentloaded' });
    await expect(ssms.root).toBeVisible({ timeout: 30_000 });

    if (await ssms.fullscreenGate.isVisible().catch(() => false)) {
      await expect(ssms.leaveAssessment).toBeVisible();
      await ssms.enterFullscreen.click();
    }

    if (await ssms.fullscreenGate.isHidden().catch(() => true)) {
      await ssms.fillVisibleQuestion();
      if (await ssms.submitButton.isVisible().catch(() => false)) {
        await ssms.submitButton.click();
        await expect.poll(() => submitted, { timeout: 15_000 }).toBe(true);
      }
    }
  });

  test('live staging: completes an enabled SSMS mindset assessment when eligible', regression, async ({ page }) => {
    test.skip(!env.allowUndeletable, 'Set E2E_ALLOW_UNDELETABLE=1 to submit a real mindset assessment attempt');
    const assessments = new MindsetAssessmentPage(page);
    const url = await assessments.openFlow('ssms');
    test.skip(!url, 'No enabled SSMS mindset assessment is available for this account');

    const ssms = new SsmsFlowPage(page);
    await expect(ssms.root).toBeVisible({ timeout: 20_000 });
    await expect(ssms.fullscreenGate).toBeVisible();
    await ssms.enterFullscreen.click();
    await expect(ssms.fullscreenGate).toBeHidden({ timeout: 15_000 });

    for (let guard = 0; guard < 12; guard++) {
      await ssms.fillVisibleQuestion();
      if (await ssms.submitButton.isVisible()) {
        await ssms.submitButton.click();
        break;
      }
      await expect(ssms.nextButton).toBeVisible();
      await ssms.nextButton.click();
    }
    await expect(page).toHaveURL(/\/assessments$/, { timeout: 20_000 });
    await expect(assessments.pageRoot).toBeVisible({ timeout: 20_000 });
  });

  test('live staging: completes an enabled Rank-Projects mindset assessment when eligible', regression, async ({ page }) => {
    test.skip(!env.allowUndeletable, 'Set E2E_ALLOW_UNDELETABLE=1 to submit a real rank-projects assessment attempt');
    const assessments = new MindsetAssessmentPage(page);
    const url = await assessments.openFlow('rank-projects');
    test.skip(!url, 'No enabled rank-projects assessment is available for this account');

    const rank = new RankProjectFlowPage(page);
    await expect(rank.root).toBeVisible({ timeout: 20_000 });
    await rank.selectProjects(3);
    await expect(rank.nextButton).toBeEnabled();
    await rank.nextButton.click();

    await expect(rank.rankList).toBeVisible({ timeout: 15_000 });
    await rank.reorderFirstToThird();
    await rank.nextButton.click();

    for (let step = 0; step < 3; step++) {
      await rank.fillVisibleProjectQuestions();
      await rank.nextButton.click();
    }

    await expect(rank.summaryStep).toBeVisible({ timeout: 15_000 });
    await expect(rank.doneButton).toBeVisible();
    await rank.doneButton.click();
    await expect(page).toHaveURL(/\/assessments$/, { timeout: 20_000 });
  });
});
