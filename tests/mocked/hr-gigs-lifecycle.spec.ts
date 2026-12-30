import { test, expect } from '../../fixtures/test';
import { HrGigsPage } from '../../pages/hr/HrGigsPage';
import { installMockSession, MOCK_ORG } from '../../utils/mock-session';
import { regression, smoke } from '../../utils/tags';

const OPEN_GIG_ID = '60606060-6060-4060-8060-606060606060';
const DRAFT_GIG_ID = '70707070-7070-4070-8070-707070707070';

function makeGig(id: string, title: string, published: boolean, gigStatus: string) {
  return {
    id,
    title,
    description: {
      type: 'doc',
      content: [{ type: 'paragraph', content: [{ type: 'text', text: `Scope for ${title}.` }] }],
    },
    department: 'Engineering',
    location: 'Remote',
    job_type: 'gig',
    work_type: 'remote',
    experience_level: '0-1 Years',
    priority: 'normal',
    salary_min: 10000,
    salary_max: 20000,
    currency: 'INR',
    salary_note: null,
    published,
    proposal_count: published ? 3 : 0,
    new_proposal_count: published ? 1 : 0,
    deadline: new Date(Date.now() + 10 * 86_400_000).toISOString(),
    created_at: new Date().toISOString(),
    organization: MOCK_ORG,
    skills: [{ id: 's1', label: 'TypeScript' }],
    gig: { gig_status: gigStatus, requires_proposal: true, max_applicants: 2 },
  };
}

test.describe('HR - Gigs Lifecycle Actions & Preview Dialog', () => {
  test('preview dialog, publish draft, mark assigned, and cancel gig confirm flows work end-to-end', smoke, async ({ page }) => {
    await installMockSession(page, 'hr');
    const items = [
      makeGig(OPEN_GIG_ID, 'Open API Integration Gig', true, 'open'),
      makeGig(DRAFT_GIG_ID, 'Draft Mobile QA Gig', false, 'open'),
    ];
    let publishedDraft = false;
    let statusUpdatedTo = '';
    let cancelledOpen = false;

    await page.route(/\/recruit\/v1\/gigs\/hr(\?|$)/, (r) =>
      r.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          status: 'success',
          data: {
            items,
            total: items.length,
            page: 1,
            limit: 10,
            counts: { all: 2, open: 1, drafts: 1, in_progress: 0, delivered: 0 },
          },
        }),
      }),
    );
    await page.route(new RegExp(`/recruit/v1/gigs/${DRAFT_GIG_ID}/publish`), (r) => {
      publishedDraft = true;
      return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ status: 'success', data: { published: true } }) });
    });
    await page.route(new RegExp(`/recruit/v1/gigs/${OPEN_GIG_ID}/status`), async (r) => {
      statusUpdatedTo = (r.request().postDataJSON() as { status?: string })?.status ?? '';
      return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ status: 'success', data: { status: statusUpdatedTo } }) });
    });
    await page.route(new RegExp(`/recruit/v1/gigs/${OPEN_GIG_ID}/cancel`), (r) => {
      cancelledOpen = true;
      return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ status: 'success', data: { status: 'cancelled' } }) });
    });

    const gigs = new HrGigsPage(page);
    await gigs.goto();

    // 1. Preview dialog opens and displays applicant view.
    await page.getByRole('button', { name: 'Preview Open API Integration Gig' }).click();
    const previewDlg = page.getByRole('dialog');
    await expect(previewDlg).toBeVisible();
    await expect(previewDlg.getByRole('heading', { name: 'Open API Integration Gig' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(previewDlg).toBeHidden();

    // 2. Publish draft gig through confirmation AlertDialog.
    const draftRow = page.locator('article').filter({ hasText: 'Draft Mobile QA Gig' });
    await draftRow.getByRole('button', { name: 'Publish', exact: true }).click();
    const alertDlg = page.getByRole('alertdialog');
    await expect(alertDlg.getByRole('heading', { name: 'Publish this gig?' })).toBeVisible();
    await alertDlg.getByRole('button', { name: 'Publish gig' }).click();
    await expect.poll(() => publishedDraft).toBe(true);
    await expect(page.locator('[data-sonner-toast]').filter({ hasText: 'Gig published' })).toBeVisible();

    // 3. Mark open gig as assigned via More actions dropdown.
    await page.getByRole('button', { name: 'More actions for Open API Integration Gig' }).click();
    await page.getByRole('menuitem', { name: 'Mark as assigned' }).click();
    await expect(alertDlg.getByRole('heading', { name: 'Mark this gig as assigned?' })).toBeVisible();
    await alertDlg.getByRole('button', { name: 'Mark assigned' }).click();
    await expect.poll(() => statusUpdatedTo).toBe('assigned');
    await expect(page.locator('[data-sonner-toast]').filter({ hasText: 'Gig marked as assigned' })).toBeVisible();

    // 4. Cancel open gig via More actions dropdown -> Cancel confirm.
    await page.getByRole('button', { name: 'More actions for Open API Integration Gig' }).click();
    await page.getByRole('menuitem', { name: 'Cancel gig' }).click();
    await expect(alertDlg.getByRole('heading', { name: 'Cancel this gig?' })).toBeVisible();
    await alertDlg.getByRole('button', { name: 'Cancel gig' }).click();
    await expect.poll(() => cancelledOpen).toBe(true);
    await expect(page.locator('[data-sonner-toast]').filter({ hasText: 'Gig cancelled' })).toBeVisible();
  });

  test('cancelling an AlertDialog ("Keep gig") aborts without calling cancel API', regression, async ({ page }) => {
    await installMockSession(page, 'hr');
    let cancelCalled = false;
    await page.route(/\/recruit\/v1\/gigs\/hr(\?|$)/, (r) =>
      r.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          status: 'success',
          data: {
            items: [makeGig(OPEN_GIG_ID, 'Open API Integration Gig', true, 'open')],
            total: 1,
            page: 1,
            limit: 10,
            counts: { all: 1, open: 1, drafts: 0, in_progress: 0, delivered: 0 },
          },
        }),
      }),
    );
    await page.route(new RegExp(`/recruit/v1/gigs/${OPEN_GIG_ID}/cancel`), (r) => {
      cancelCalled = true;
      return r.abort();
    });

    const gigs = new HrGigsPage(page);
    await gigs.goto();
    await page.getByRole('button', { name: 'More actions for Open API Integration Gig' }).click();
    await page.getByRole('menuitem', { name: 'Cancel gig' }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Keep gig' }).click();
    await expect(page.getByRole('alertdialog')).toBeHidden();
    expect(cancelCalled).toBe(false);
  });
});
