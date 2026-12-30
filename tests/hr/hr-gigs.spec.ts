import { test, expect, requireRole } from '../../fixtures/test';
import { HrGigProposalsPage, HrGigsPage } from '../../pages/hr/HrGigsPage';
import { regression, smoke } from '../../utils/tags';

const GIG_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

const MOCK_HR_GIG = {
  id: GIG_ID,
  title: 'Build Analytics Export Script',
  description: {
    type: 'doc',
    content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Write a Node.js CSV export script.' }] }],
  },
  department: 'Data',
  location: 'Remote',
  job_type: 'gig',
  work_type: 'remote',
  experience_level: '0-1 Years',
  priority: 'normal',
  salary_min: 10000,
  salary_max: 15000,
  currency: 'INR',
  salary_note: null,
  published: true,
  proposal_count: 2,
  new_proposal_count: 1,
  deadline: new Date(Date.now() + 10 * 86_400_000).toISOString(),
  created_at: new Date().toISOString(),
  organization: { id: 'org-1', name: 'Inunity', thumbnail: null },
  skills: [{ id: 's1', label: 'Node.js' }],
  gig: { gig_status: 'open', requires_proposal: true, max_applicants: 1 },
};

const MOCK_PROPOSAL = {
  id: 'prop-1',
  gig_id: GIG_ID,
  applicant_id: 'student-1',
  applicant_name: 'Aarav Kulkarni',
  applicant_email: 'aarav@example.com',
  status: 'pending',
  proposal_text: 'I have built similar Node.js ETL pipelines with streaming CSV exports.',
  proposed_days: 4,
  attachments: ['https://github.com/aarav/csv-tools'],
  files: [],
  created_at: new Date().toISOString(),
};

test.describe('HR - Gigs and Proposals', () => {
  requireRole('hr');

  test('HR Gigs page shows tabs, search, sort, new proposals banner, and Post a gig navigation', smoke, async ({ page }) => {
    await page.route(/\/recruit\/v1\/gigs\/hr(\?|$)/, (r) =>
      r.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          status: 'success',
          data: {
            items: [MOCK_HR_GIG],
            total: 1,
            page: 1,
            limit: 10,
            counts: { all: 1, open: 1, drafts: 0, in_progress: 0, delivered: 0 },
          },
        }),
      }),
    );

    const gigs = new HrGigsPage(page);
    await gigs.goto();
    for (const label of ['All', 'Open', 'Drafts', 'In progress', 'Delivered'] as const) {
      await expect(gigs.tab(label)).toBeVisible();
    }
    await expect(gigs.searchInput).toBeVisible();
    await expect(gigs.sortSelect).toBeVisible();
    await expect(page.getByText('1 new proposal')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Review proposals' })).toHaveAttribute('href', `/gigs/${GIG_ID}/proposals`);
    await expect(page.getByText(MOCK_HR_GIG.title)).toBeVisible();

    await gigs.postGigButton.click();
    await expect(page).toHaveURL(/\/job-creation\?type=gig/);
  });

  test('HR Gigs shows empty state when no gigs exist', regression, async ({ page }) => {
    await page.route(/\/recruit\/v1\/gigs\/hr(\?|$)/, (r) =>
      r.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          status: 'success',
          data: { items: [], total: 0, page: 1, limit: 10, counts: { all: 0, open: 0, drafts: 0, in_progress: 0, delivered: 0 } },
        }),
      }),
    );
    const gigs = new HrGigsPage(page);
    await gigs.goto();
    await expect(page.getByText('You have not posted any gigs yet.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Post your first gig' })).toBeVisible();
  });

  test('HR Gig Proposals page supports status tabs, search, select-all, and Review navigation', regression, async ({ page }) => {
    await page.route(new RegExp(`/recruit/v1/gigs/${GIG_ID}/hr$`), (r) =>
      r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ status: 'success', data: MOCK_HR_GIG }) }),
    );
    await page.route(new RegExp(`/recruit/v1/gigs/${GIG_ID}/proposals(\\?|$)`), (r) =>
      r.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          status: 'success',
          data: { items: [MOCK_PROPOSAL], total: 1, page: 1, limit: 10, counts: { all: 1, pending: 1, accepted: 0, rejected: 0 } },
        }),
      }),
    );

    const proposals = new HrGigProposalsPage(page);
    await proposals.goto(GIG_ID);
    for (const label of ['All', 'New', 'Accepted', 'Rejected'] as const) {
      await expect(proposals.tab(label)).toBeVisible({ timeout: 30_000 });
    }
    await expect(proposals.searchInput).toBeVisible();
    await expect(page.getByText(MOCK_PROPOSAL.applicant_name)).toBeVisible();

    await proposals.selectAllCheckbox.click();
    const reviewSelected = page.getByRole('button', { name: 'Review 1 selected' });
    await expect(reviewSelected).toBeVisible();
    await reviewSelected.click();
    await expect(page).toHaveURL(new RegExp(`/gigs/${GIG_ID}/review$`));
  });

  test('HR Gig Proposals shows "Gig Not Found" for an unknown gig id', regression, async ({ page }) => {
    const missingId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
    await page.route(new RegExp(`/recruit/v1/gigs/${missingId}`), (r) =>
      r.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ success: false, message: 'Not found' }) }),
    );
    const proposals = new HrGigProposalsPage(page);
    await proposals.goto(missingId);
    await expect(proposals.notFoundHeading).toBeVisible({ timeout: 30_000 });
  });
});
