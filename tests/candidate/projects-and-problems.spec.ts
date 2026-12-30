import { test, expect } from '../../fixtures/test';
import { regression } from '../../utils/tags';

test.describe('Candidate - Project details and Problem statements', () => {
  test('unknown project id shows "Project not available" with Back home link', regression, async ({ page }) => {
    const missingId = '88888888-8888-4888-8888-888888888888';
    await page.route(new RegExp(missingId), (r) =>
      r.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ success: false, message: 'Not found' }) }),
    );
    await page.goto(`/projects/${missingId}`, { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: 'Project not available' })).toBeVisible({ timeout: 30_000 });
    const backHome = page.getByRole('link', { name: 'Back home' });
    await expect(backHome).toHaveAttribute('href', '/');
  });

  test('unknown problem statement id shows "Problem statement not available" with Back home link', regression, async ({ page }) => {
    const missingId = '99999999-9999-4999-8999-999999999999';
    await page.route(new RegExp(missingId), (r) =>
      r.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ success: false, message: 'Not found' }) }),
    );
    await page.goto(`/problem-statements/${missingId}`, { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: 'Problem statement not available' })).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole('link', { name: 'Back home' })).toHaveAttribute('href', '/');
  });

  test('/projects/add renders the solution submission form (writes blocked)', regression, async ({ page }) => {
    await page.route(/\/projects/, (r) => {
      if (r.request().method() !== 'GET') return r.abort();
      return r.continue();
    });
    await page.goto('/projects/add', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('main')).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText(/Something went wrong/i)).toHaveCount(0);
  });
});
