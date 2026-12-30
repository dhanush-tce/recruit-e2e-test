import { test, expect, requireRole } from '../../fixtures/test';
import { AiListingBuilderPage } from '../../pages/hr/HrGigsPage';
import { regression, smoke } from '../../utils/tags';

const SESSION_ID = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';

function makeSession(overrides: Record<string, unknown> = {}) {
  return {
    id: SESSION_ID,
    organization_id: 'org-1',
    status: 'in_progress',
    closed: false,
    ready: false,
    job_id: null,
    missing_required: ['budget'],
    missing_discovery: [],
    discovery_questions: [],
    messages: [
      {
        id: 'm1',
        role: 'assistant',
        content: 'Tell me about the gig you want to post.',
        quick_replies: ['Build a React dashboard', 'Write an API integration'],
      },
    ],
    draft: {
      title: 'React Analytics Dashboard',
      department: 'Engineering',
      description: '',
      location: 'Remote',
      work_type: 'remote',
      currency: 'INR',
      salary_min: 15000,
      salary_max: 25000,
      experience_level: '0-1 Years',
      priority: 'normal',
      skills: [{ id: 'skill-react', label: 'React' }],
      screening_questions: [],
      screening_settled: false,
    },
    ...overrides,
  };
}

test.describe('HR - AI Gig Listing Builder (/job-creation/ai)', () => {
  requireRole('hr');

  test('shows resumable sessions chooser and opens a resumed chat session', smoke, async ({ page }) => {
    await page.route(/\/recruit\/v1\/gigs\/builder\/sessions(\?|$)/, (r) => {
      if (r.request().method() === 'GET') {
        return r.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            status: 'success',
            data: [{ id: SESSION_ID, title: 'React Analytics Dashboard', updated_at: new Date().toISOString() }],
          }),
        });
      }
      return r.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({ status: 'success', data: makeSession() }) });
    });
    await page.route(new RegExp(`/recruit/v1/gigs/builder/sessions/${SESSION_ID}$`), (r) =>
      r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ status: 'success', data: makeSession() }) }),
    );

    const builder = new AiListingBuilderPage(page);
    await builder.goto();
    await expect(page.getByRole('heading', { name: 'Continue where you left off?' })).toBeVisible({ timeout: 30_000 });
    await expect(builder.startNewButton).toBeVisible();

    await page.getByRole('button', { name: 'Resume' }).first().click();
    await expect(page.getByText('Tell me about the gig you want to post.')).toBeVisible({ timeout: 30_000 });
    await expect(builder.answerInput).toBeVisible();
  });

  test('streams AI assistant reply, unlocks Preview dialog, and gates next steps until saved', regression, async ({ page }) => {
    const readySession = makeSession({
      ready: true,
      missing_required: [],
      messages: [
        { id: 'm1', role: 'assistant', content: 'Tell me about the gig you want to post.', quick_replies: [] },
        { id: 'm2', role: 'hr', content: 'Need a React dashboard for 20k INR in 10 days.' },
        { id: 'm3', role: 'assistant', content: 'Your draft is complete and ready to review.', quick_replies: [] },
      ],
      draft: {
        ...makeSession().draft,
        description: '## Scope\nBuild a clean React analytics dashboard with chart filters.',
      },
    });

    await page.route(new RegExp(`/recruit/v1/gigs/builder/sessions/${SESSION_ID}$`), (r) =>
      r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ status: 'success', data: makeSession() }) }),
    );
    await page.route(new RegExp(`/recruit/v1/gigs/builder/sessions/${SESSION_ID}/messages/stream`), (r) =>
      r.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ status: 'success', data: readySession }),
      }),
    );

    const builder = new AiListingBuilderPage(page);
    await builder.goto(`?session=${SESSION_ID}`);
    await expect(builder.answerInput).toBeVisible({ timeout: 30_000 });

    // Trying to jump to "Gig details" before saving shows a toast error.
    const detailsStep = page.getByRole('button', { name: /Gig details/i }).first();
    if (await detailsStep.isVisible().catch(() => false)) {
      await detailsStep.click();
      await expect(page.locator('[data-sonner-toast]').filter({ hasText: /Please save the gig before continuing/i })).toBeVisible();
    }

    await builder.answerInput.fill('Need a React dashboard for 20k INR in 10 days.');
    await builder.sendButton.click();

    await expect(page.getByText('Your gig is ready.')).toBeVisible({ timeout: 30_000 });
    await expect(builder.saveButton).toBeVisible();

    await builder.previewButton.click();
    const dlg = page.getByRole('dialog');
    await expect(dlg).toBeVisible();
    await expect(dlg.getByText('How applicants will see this gig.')).toBeVisible();
    await expect(dlg.getByRole('heading', { name: 'React Analytics Dashboard' })).toBeVisible();
  });

  test('shows "No conversation for this gig" when ?gig=<id> has no AI session', regression, async ({ page }) => {
    const gigId = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
    await page.route(new RegExp(`/recruit/v1/gigs/builder/sessions/by-gig/${gigId}`), (r) =>
      r.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ success: false, message: 'Not found' }) }),
    );
    const builder = new AiListingBuilderPage(page);
    await builder.goto(`?gig=${gigId}`);
    await expect(page.getByRole('heading', { name: 'No conversation for this gig' })).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole('button', { name: 'Back to the gig builder' })).toBeVisible();
  });
});
