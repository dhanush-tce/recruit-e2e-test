import { test, expect } from '../../fixtures/test';
import { CandidateGigDetailPage, CandidateGigsPage } from '../../pages/candidate/GigsPage';
import { regression, smoke } from '../../utils/tags';

const GIG_ID = '66666666-6666-4666-8666-666666666666';

const MOCK_GIG = {
  id: GIG_ID,
  title: 'Build Marketing Landing Page',
  description: {
    type: 'doc',
    content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Create a responsive landing page in React and Tailwind.' }] }],
  },
  department: 'Engineering',
  location: 'Remote',
  job_type: 'gig',
  work_type: 'remote',
  experience_level: '0-1 Years',
  priority: 'normal',
  salary_min: 15000,
  salary_max: 25000,
  currency: 'INR',
  salary_note: null,
  published: true,
  deadline: new Date(Date.now() + 14 * 86_400_000).toISOString(),
  created_at: new Date().toISOString(),
  organization: { id: 'org-1', name: 'Inunity Labs', thumbnail: null, description: 'Engineering studio.' },
  skills: [{ id: 's1', label: 'React' }, { id: 's2', label: 'Tailwind CSS' }],
  gig: {
    gig_status: 'open',
    requires_proposal: true,
    max_applicants: 2,
  },
};

test.describe('Candidate - Gigs board and details', () => {
  test('Gigs page renders Open / Past / Applied tabs and lists gigs', smoke, async ({ page }) => {
    await page.route(/\/recruit\/v1\/gigs(\?|$)/, (r) => {
      const tab = new URL(r.request().url()).searchParams.get('tab') ?? 'active';
      const items = tab === 'active' ? [MOCK_GIG] : [];
      return r.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ status: 'success', data: { items, total: items.length, page: 1, limit: 8 } }),
      });
    });

    const gigs = new CandidateGigsPage(page);
    await gigs.goto();
    await expect(gigs.openTab).toBeVisible();
    await expect(gigs.pastTab).toBeVisible();
    await expect(gigs.appliedTab).toBeVisible();
    await expect(gigs.card(MOCK_GIG.title)).toBeVisible({ timeout: 30_000 });

    await gigs.pastTab.click();
    await expect(page.getByText('No past gigs match these filters.')).toBeVisible({ timeout: 15_000 });

    await gigs.appliedTab.click();
    await expect(page.getByText('You have not applied to any gigs yet.')).toBeVisible({ timeout: 15_000 });
  });

  test('Gig detail displays description, skills, budget, and Check skill gap analysis link', smoke, async ({ page }) => {
    await page.route(new RegExp(`/recruit/v1/gigs/${GIG_ID}$`), (r) =>
      r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ status: 'success', data: MOCK_GIG }) }),
    );
    await page.route(new RegExp(`/recruit/v1/gigs/${GIG_ID}/application`), (r) =>
      r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ status: 'success', data: null }) }),
    );

    const detail = new CandidateGigDetailPage(page);
    await detail.goto(GIG_ID);
    await expect(detail.title).toHaveText(MOCK_GIG.title, { timeout: 30_000 });
    await expect(page.getByText('Open for proposals')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'What needs to be done' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Skills needed' })).toBeVisible();
    await expect(page.getByText('React', { exact: true }).first()).toBeVisible();
    await expect(detail.gapAnalysisLink).toHaveAttribute('href', `/gigs/${GIG_ID}/gap-analysis`);
  });

  test('unknown gig id renders "Gig Not Found"', regression, async ({ page }) => {
    const missingId = '77777777-7777-4777-8777-777777777777';
    await page.route(new RegExp(`/recruit/v1/gigs/${missingId}`), (r) =>
      r.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ success: false, message: 'Not found' }) }),
    );
    const detail = new CandidateGigDetailPage(page);
    await detail.goto(missingId);
    await expect(detail.notFoundHeading).toBeVisible({ timeout: 30_000 });
  });

  test('applied gig displays existing proposal action without submitting a new application', regression, async ({ page }) => {
    await page.route(new RegExp(`/recruit/v1/gigs/${GIG_ID}$`), (r) =>
      r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ status: 'success', data: MOCK_GIG }) }),
    );
    await page.route(new RegExp(`/recruit/v1/gigs/${GIG_ID}/application`), (r) =>
      r.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          status: 'success',
          data: {
            id: 'app-1',
            gig_id: GIG_ID,
            applicant_id: 'student-1',
            status: 'pending',
            proposal_text: 'I will build the landing page with clean component architecture and Lighthouse > 95.',
            proposed_days: 5,
            attachments: ['https://github.com/example/portfolio'],
            files: [],
            created_at: new Date().toISOString(),
          },
        }),
      }),
    );

    const detail = new CandidateGigDetailPage(page);
    await detail.goto(GIG_ID);
    await expect(detail.title).toHaveText(MOCK_GIG.title, { timeout: 30_000 });
    await expect(page.getByRole('button', { name: /view proposal|applied|proposal/i }).first()).toBeVisible({ timeout: 15_000 });
  });
});
