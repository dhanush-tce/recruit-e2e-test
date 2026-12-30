import { test, expect } from '../../fixtures/test';
import { EventsPage } from '../../pages/candidate/EventsPage';
import { smoke, regression } from '../../utils/tags';

test.describe('Events page', () => {
  test('lists platform events with filters and search', smoke, async ({ page }) => {
    const ev = new EventsPage(page);
    await ev.goto();
    for (const f of ['All', 'Upcoming', 'Completed'] as const) await expect(ev.filter(f)).toBeVisible();
    await expect(ev.search).toBeVisible();
    await expect(ev.detailsButtons.first()).toBeVisible({ timeout: 90_000 }); // events API is slow under parallel load
  });

  test('Completed filter only shows completed events', regression, async ({ page }) => {
    const ev = new EventsPage(page);
    await ev.goto();
    await ev.filter('Completed').click();
    const cards = page.getByRole('main').getByRole('button', { name: /(Completed|Upcoming|Live)\s+\w+$/ });
    await expect(cards.first()).toBeVisible();
    for (const name of await cards.allInnerTexts()) expect(name).toMatch(/Completed/);
  });

  test('search with no match shows no event cards', regression, async ({ page }) => {
    const ev = new EventsPage(page);
    await ev.goto();
    await expect(ev.detailsButtons.first()).toBeVisible({ timeout: 90_000 }); // events API is slow under parallel load
    await ev.search.fill('zzzz-e2e-no-such-event');
    await expect(ev.detailsButtons).toHaveCount(0, { timeout: 15_000 });
  });
});
