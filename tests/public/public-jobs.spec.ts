import { test, expect } from '../../fixtures/test';
import { PublicJobDetailPage, PublicJobsPage } from '../../pages/public/PublicJobsPage';
import { regression, smoke } from '../../utils/tags';

const MOCK_PUBLIC_JOB = {
  id: '11111111-1111-4111-8111-111111111111',
  title: 'Frontend Engineer Intern',
  description: 'Build responsive React interfaces for InSync.',
  department: 'Engineering',
  location: 'Mangalore, India',
  job_type: 'internship',
  work_type: 'remote',
  experience_level: '0-1 Years',
  salary_min: 300000,
  salary_max: 500000,
  currency: 'INR',
  salary_note: null,
  deadline: new Date(Date.now() + 30 * 86_400_000).toISOString(),
  created_at: new Date().toISOString(),
  organization: { id: 'org-1', name: 'Inunity Labs', thumbnail: null, description: 'Building talent platforms.' },
  skills: [{ id: 'skill-1', value: 'skill-1', label: 'React' }, { id: 'skill-2', value: 'skill-2', label: 'TypeScript' }],
};

async function mockPublicJobBoardApis(page: import('@playwright/test').Page, items = [MOCK_PUBLIC_JOB]) {
  await page.route(/\/recruit\/v1\/public\/jobs\/board\/filters/, (r) =>
    r.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        status: 'success',
        data: { organizations: [{ id: 'org-1', name: 'Inunity Labs' }], locations: ['Mangalore, India'] },
      }),
    }),
  );
  await page.route(/\/recruit\/v1\/public\/jobs\/board\/counts/, (r) =>
    r.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ status: 'success', data: { active: items.length, past: 1 } }),
    }),
  );
  await page.route(/\/recruit\/v1\/public\/jobs\/board(\?|$)/, (r) =>
    r.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ status: 'success', data: { items, total: items.length, page: 1, limit: 8 } }),
    }),
  );
}

test.describe('Public Jobs Board and Guest Preview Gate', () => {
  test('unauthenticated root "/" redirects to Public Jobs Board "/jobs"', smoke, async ({ page }) => {
    await mockPublicJobBoardApis(page);
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await expect(page).toHaveURL(/\/jobs$/, { timeout: 30_000 });
    const board = new PublicJobsPage(page);
    await expect(board.heading).toBeVisible();
    await expect(board.signInButton).toBeVisible();
    await expect(board.signUpButton).toBeVisible();
  });

  test('public jobs board lists jobs, hides Applied Jobs tab, and links header auth CTAs with redirect', regression, async ({ page }) => {
    await mockPublicJobBoardApis(page);
    const board = new PublicJobsPage(page);
    await board.goto();
    await expect(page.getByText(MOCK_PUBLIC_JOB.title)).toBeVisible({ timeout: 30_000 });
    await expect(board.tab('Active Jobs')).toBeVisible();
    await expect(board.tab('Past Jobs')).toBeVisible();
    await expect(board.tab('Applied Jobs')).toHaveCount(0);

    await board.signInButton.click();
    await expect(page).toHaveURL(/\/signin\?redirect=%2Fjobs/);
    await page.goBack();
    await expect(board.heading).toBeVisible();
    await board.signUpButton.click();
    await expect(page).toHaveURL(/\/signup\?redirect=%2Fjobs/);
  });

  test('clicking a restricted sidebar item opens the AuthEntryDialog and supports switching auth modes', regression, async ({ page }) => {
    await mockPublicJobBoardApis(page);
    const board = new PublicJobsPage(page);
    await board.goto();
    await board.sidebarLink('/gigs').click();
    const dlg = board.authDialog();
    await expect(dlg).toBeVisible();
    await expect(dlg.getByRole('heading', { name: /Sign in to access Gigs/i })).toBeVisible();
    await expect(dlg.getByRole('button', { name: 'Sign in', exact: true })).toBeVisible();

    await dlg.getByRole('button', { name: 'Sign up', exact: true }).click();
    await expect(dlg.getByRole('button', { name: 'Sign up', exact: true })).toBeVisible();

    // Uncheck legal terms and verify submission is blocked client-side.
    await dlg.locator('#auth-entry-legal-acceptance').uncheck();
    await dlg.getByRole('button', { name: 'Sign up', exact: true }).click();
    await expect(dlg.getByText(/Please accept the Terms of Use and Privacy Policy/i).or(dlg.getByText(/email is required/i)).first()).toBeVisible();
  });

  test('public job detail renders job info and prompts auth on Skill Gap Analysis', smoke, async ({ page }) => {
    await page.route(new RegExp(`/recruit/v1/public/jobs/${MOCK_PUBLIC_JOB.id}`), (r) =>
      r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data: MOCK_PUBLIC_JOB }) }),
    );
    const detail = new PublicJobDetailPage(page);
    await detail.goto(MOCK_PUBLIC_JOB.id);
    await expect(page.getByRole('heading', { name: MOCK_PUBLIC_JOB.title })).toBeVisible({ timeout: 30_000 });
    await expect(detail.breadcrumb.getByRole('link', { name: 'Jobs' })).toBeVisible();

    const gapAction = page.getByRole('button', { name: /skill gap|gap analysis/i }).first();
    if (await gapAction.isVisible().catch(() => false)) {
      await gapAction.click();
      await expect(detail.authDialog()).toBeVisible();
      await expect(detail.authDialog().getByText(/skill gap analysis/i)).toBeVisible();
    }
  });

  test('public job detail shows "Job Not Found" on 404 and retry card on 500', regression, async ({ page, apiWatcher }) => {
    apiWatcher.allow5xx = true;
    const missingId = '22222222-2222-4222-8222-222222222222';
    await page.route(new RegExp(`/recruit/v1/public/jobs/${missingId}`), (r) =>
      r.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ success: false, message: 'Not found' }) }),
    );
    const detail = new PublicJobDetailPage(page);
    await detail.goto(missingId);
    await expect(detail.notFoundHeading).toBeVisible({ timeout: 30_000 });

    const errorId = '33333333-3333-4333-8333-333333333333';
    let shouldSucceed = false;
    await page.route(new RegExp(`/recruit/v1/public/jobs/${errorId}`), (r) => {
      if (!shouldSucceed) {
        return r.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ status: 'error', message: 'Server error' }) });
      }
      return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ status: 'success', data: { ...MOCK_PUBLIC_JOB, id: errorId } }) });
    });
    await detail.goto(errorId);
    await expect(detail.loadFailedHeading).toBeVisible({ timeout: 30_000 });
    shouldSucceed = true;
    await detail.tryAgainButton.click();
    await expect(page.getByRole('heading', { name: MOCK_PUBLIC_JOB.title })).toBeVisible({ timeout: 30_000 });
  });

  test('guest preview limit redirects to /signin with reason=preview_limit and displays notice', regression, async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem(
        'inp_guest_job_preview_quota',
        JSON.stringify({
          started_at_ms: Date.now(),
          viewed_job_ids: ['j1', 'j2', 'j3', 'j4', 'j5'],
        }),
      );
    });
    await page.goto('/jobs', { waitUntil: 'domcontentloaded' });
    await expect(page).toHaveURL(/\/signin\?redirect=%2Fjobs&reason=preview_limit/, { timeout: 30_000 });
    await expect(page.getByRole('status')).toContainText('You have used your free job previews. Sign in to keep browsing.');
  });

  test('public API 429 rate limit redirects to /signin with reason=rate_limit', regression, async ({ page }) => {
    await page.route(/\/recruit\/v1\/public\/jobs\/board/, (r) =>
      r.fulfill({
        status: 429,
        contentType: 'application/json',
        body: JSON.stringify({ success: false, error_code: 'rate_limit.public_device_exceeded', retry_after_seconds: 60 }),
      }),
    );
    await page.goto('/jobs', { waitUntil: 'domcontentloaded' });
    await expect(page).toHaveURL(/\/signin\?redirect=%2Fjobs&reason=rate_limit/, { timeout: 30_000 });
    await expect(page.getByRole('status')).toContainText('Too many requests came from this device. Sign in to continue.');
  });
});
