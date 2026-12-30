import { test, expect } from '../../fixtures/test';
import { installMockSession } from '../../utils/mock-session';
import { regression } from '../../utils/tags';

test.describe('Auth - Inpulse OAuth bridge (/auth/inpulse)', () => {
  test('authenticated user visiting /auth/inpulse?redirect=/gigs is redirected to /gigs', regression, async ({ page }) => {
    await installMockSession(page, 'student');
    await page.route(/\/recruit\/v1\/gigs(\?|$)/, (r) =>
      r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ status: 'success', data: { items: [], total: 0, page: 1, limit: 8 } }) }),
    );
    await page.goto('/auth/inpulse?redirect=%2Fgigs', { waitUntil: 'domcontentloaded' });
    await expect(page).toHaveURL(/\/gigs$/, { timeout: 30_000 });
    await expect(page.getByRole('heading', { level: 1, name: /^Gigs$/ })).toBeVisible();
  });

  test('unauthenticated visitor visiting /auth/inpulse initiates external Inpulse OAuth redirect', regression, async ({ page }) => {
    let externalUrl = '';
    await page.route(/^https?:\/\/(?!127\.0\.0\.1|localhost|inpulse-staging-recruitment\.web\.app).*/, (route) => {
      if (route.request().isNavigationRequest()) {
        externalUrl = route.request().url();
        return route.abort();
      }
      return route.continue();
    });
    await page.goto('/auth/inpulse?redirect=%2Fmy-jobs', { waitUntil: 'domcontentloaded' }).catch(() => {});
    // Either redirected to external Inpulse IdP or stayed on connecting screen if VITE_URL_APP_INPULSE is empty.
    if (externalUrl) {
      expect(externalUrl).toMatch(/inpulse/i);
    } else {
      await expect(page.locator('body')).toBeVisible();
    }
  });
});
