import { test, expect } from '../../fixtures/test';
import { installMockSession, mockApi } from '../../utils/mock-session';
import { testFiles } from '../../utils/data';
import { regression, smoke } from '../../utils/tags';

const GIG_ID = '10101010-1010-4010-8010-101010101010';

function mockGig(requiresProposal: boolean) {
  return {
    id: GIG_ID,
    title: 'Design System Audit Gig',
    description: {
      type: 'doc',
      content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Audit UI components for consistency.' }] }],
    },
    department: 'Design',
    location: 'Remote',
    job_type: 'gig',
    work_type: 'remote',
    experience_level: '0-1 Years',
    priority: 'normal',
    salary_min: 12000,
    salary_max: 18000,
    currency: 'INR',
    salary_note: null,
    published: true,
    deadline: new Date(Date.now() + 14 * 86_400_000).toISOString(),
    created_at: new Date().toISOString(),
    organization: { id: 'org-e2e-1', name: 'Inunity Labs', thumbnail: null },
    skills: [{ id: 's1', label: 'React' }],
    gig: { gig_status: 'open', requires_proposal: requiresProposal, max_applicants: 2 },
  };
}

async function mockGapAnalysisApis(page: import('@playwright/test').Page, requiresProposal: boolean, questions: unknown[] = []) {
  await installMockSession(page, 'student');
  await mockApi(page, new RegExp(`/recruit/v1/gigs/${GIG_ID}$`), (r) =>
    r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ status: 'success', data: mockGig(requiresProposal) }) }),
  );
  await mockApi(page, new RegExp(`/recruit/v1/gigs/${GIG_ID}/application$`), (r) =>
    r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ status: 'success', data: null }) }),
  );
  await mockApi(page, new RegExp(`/recruit/v1/jobs/${GIG_ID}/gap-analysis`), (r) =>
    r.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        status: 'success',
        data: {
          job_with_skills: {
            id: GIG_ID,
            title: 'Design System Audit Gig',
            deadline: new Date(Date.now() + 14 * 86_400_000).toISOString(),
            organization: { id: 'org-e2e-1', name: 'Inunity Labs' },
            skills: [{ id: 's1', label: 'React' }],
          },
          gap_analysis: [],
          matched_percentage: 80,
          profile_only_skills: [],
        },
      }),
    }),
  );
  await mockApi(page, /screening-questions|\/questions(\?|$)/, (r) =>
    r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ status: 'success', data: questions }) }),
  );
}

test.describe('Candidate - Gig Gap Analysis and ApplyToGigDialog', () => {
  test('proposal dialog validates screening step, proposal length, days, links, file attach, and submits', smoke, async ({ page }) => {
    const questions = [
      { id: 'sq-1', question: 'Have you audited a React design system before?', type: 'descriptive', options: [] },
    ];
    await mockGapAnalysisApis(page, true, questions);

    let uploadedFile = false;
    let submittedPayload: Record<string, unknown> | null = null;
    await page.route(new RegExp(`/recruit/v1/gigs/${GIG_ID}/proposal-files`), (r) => {
      uploadedFile = true;
      return r.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ status: 'success', data: { file_key: 'k1', file_name: 'resume.pdf', content_type: 'application/pdf', size: 1024 } }),
      });
    });
    await page.route(new RegExp(`/recruit/v1/gigs/${GIG_ID}/apply`), async (r) => {
      submittedPayload = r.request().postDataJSON();
      return r.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({
          status: 'success',
          data: {
            id: 'app-gig-1',
            gig_id: GIG_ID,
            applicant_id: 'user-student-e2e',
            status: 'pending',
            applied_at: new Date().toISOString(),
            proposal_text: submittedPayload?.proposal_text,
            proposed_days: 5,
            attachments: ['https://github.com/example/design-system'],
            files: [{ file_key: 'k1', file_name: 'resume.pdf' }],
          },
        }),
      });
    });

    await page.goto(`/gigs/${GIG_ID}/gap-analysis`, { waitUntil: 'domcontentloaded' });
    const applyBtn = page.getByRole('button', { name: 'Apply with a proposal' });
    await expect(applyBtn).toBeVisible({ timeout: 30_000 });
    await applyBtn.click();

    const dlg = page.getByRole('dialog');
    await expect(dlg).toBeVisible();
    await expect(dlg.getByText('Step 1 of 2')).toBeVisible();

    // Screening question validation blocks advancing when empty.
    await dlg.getByRole('button', { name: 'Next' }).click();
    await expect(dlg.getByText('Answer every screening question before continuing.')).toBeVisible();

    await dlg.getByRole('textbox').first().fill('Yes, audited a 40-component Radix + Tailwind system.');
    await dlg.getByRole('button', { name: 'Next' }).click();
    await expect(dlg.getByText('Step 2 of 2')).toBeVisible();

    // Proposal validation catches short text, non-integer days, and invalid link URL.
    await dlg.locator('#gig-proposal').fill('Too short');
    await dlg.locator('#gig-days').fill('2.5');
    await dlg.getByLabel('Link 1', { exact: true }).fill('ftp://invalid-link');
    await dlg.getByRole('button', { name: 'Submit proposal' }).click();
    await expect(dlg.getByText(/Write at least \d+ characters/)).toBeVisible();
    await expect(dlg.getByText('Enter the days you need as a whole number.')).toBeVisible();
    await expect(dlg.getByText('Each link must start with http:// or https://.')).toBeVisible();

    // Fix fields, attach a PDF, and submit.
    await dlg
      .locator('#gig-proposal')
      .fill(
        'I will audit every component for token consistency, keyboard navigation, and responsive spacing, then deliver a prioritized PR plan.',
      );
    await dlg.locator('#gig-days').fill('5');
    await dlg.getByLabel('Link 1', { exact: true }).fill('https://github.com/example/design-system');
    await dlg.getByLabel('Choose files').setInputFiles(testFiles.pdf);
    await expect(dlg.getByText('resume.pdf')).toBeVisible();

    await dlg.getByRole('button', { name: 'Submit proposal' }).click();
    await expect.poll(() => uploadedFile).toBe(true);
    await expect.poll(() => submittedPayload).not.toBeNull();
    await expect(page.locator('[data-sonner-toast]').filter({ hasText: 'Proposal submitted' })).toBeVisible();

    // Applied state now offers "View proposal".
    await expect(page.getByRole('button', { name: 'View proposal' })).toBeVisible();
    await page.getByRole('button', { name: 'View proposal' }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
  });

  test('non-proposal gig uses single-step confirm dialog and submits directly', regression, async ({ page }) => {
    await mockGapAnalysisApis(page, false, []);
    let applied = false;
    await page.route(new RegExp(`/recruit/v1/gigs/${GIG_ID}/apply`), (r) => {
      applied = true;
      return r.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({
          status: 'success',
          data: {
            id: 'app-gig-2',
            gig_id: GIG_ID,
            applicant_id: 'user-student-e2e',
            status: 'pending',
            applied_at: new Date().toISOString(),
            proposal_text: '',
            proposed_days: null,
            attachments: [],
            files: [],
          },
        }),
      });
    });

    await page.goto(`/gigs/${GIG_ID}/gap-analysis`, { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: 'Apply now' }).click();
    const dlg = page.getByRole('dialog');
    await expect(dlg.getByText(/Your profile will be shared with the gig owner/i)).toBeVisible();
    await dlg.getByRole('button', { name: 'Apply now' }).click();
    await expect.poll(() => applied).toBe(true);
    await expect(page.locator('[data-sonner-toast]').filter({ hasText: 'Application submitted' })).toBeVisible();
  });
});
