import { test, expect } from '../../fixtures/test';
import { installMockSession, mockApi } from '../../utils/mock-session';
import { regression, smoke } from '../../utils/tags';

const EVENT_ID = '20202020-2020-4020-8020-202020202020';

const MOCK_EVENT = {
  id: EVENT_ID,
  title: 'AI Engineering Workshop',
  description: 'Hands-on workshop covering evals and deployment.',
  mode: 'online',
  event_start: new Date(Date.now() + 7 * 86_400_000).toISOString(),
  event_end: new Date(Date.now() + 7 * 86_400_000 + 7_200_000).toISOString(),
  registration_deadline: new Date(Date.now() + 6 * 86_400_000).toISOString(),
  current_year_event_date: new Date(Date.now() + 7 * 86_400_000).toISOString(),
  price_paise: 0,
  location: 'Online',
  organising_body: 'InPulse',
  recurring: false,
  prerequisites: '',
  deliverables: [],
  notes: [],
  keywords: ['AI'],
  join_link: 'https://meet.example.com/ai-workshop',
};

test.describe('Candidate - Platform Event Registration Flows', () => {
  test('free event registration succeeds and updates UI to registered state', smoke, async ({ page }) => {
    await installMockSession(page, 'student');
    let registered = false;

    await mockApi(page, new RegExp(`/events/${EVENT_ID}$`), (r) =>
      r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ status: 'success', data: { event: MOCK_EVENT } }) }),
    );
    await mockApi(page, /\/recruit\/v1\/platform-events\/active/, (r) =>
      r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ status: 'success', data: { can_register: true, event: MOCK_EVENT } }) }),
    );
    await mockApi(page, new RegExp(`/recruit/v1/platform-events/${EVENT_ID}/payments/status`), (r) =>
      r.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ status: 'success', data: { is_registered: registered, join_link: registered ? MOCK_EVENT.join_link : '' } }),
      }),
    );
    await mockApi(page, new RegExp(`/recruit/v1/platform-events/${EVENT_ID}/register`), (r) => {
      registered = true;
      return r.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({ status: 'success', data: { registration: { id: 'reg-1' } } }),
      });
    });

    await page.goto(`/events/${EVENT_ID}`, { waitUntil: 'domcontentloaded' });
    await expect(page.getByText(MOCK_EVENT.title).first()).toBeVisible({ timeout: 30_000 });
    await page.getByRole('button', { name: /register/i }).first().click();

    await expect.poll(() => registered).toBe(true);
    await expect(page.locator('[data-sonner-toast]').filter({ hasText: 'You have been registered for the event' })).toBeVisible();
  });

  test('incomplete profile (can_register=false) opens profile-incomplete dialog instead of registering', regression, async ({ page }) => {
    await installMockSession(page, 'student');
    let calledRegister = false;

    await mockApi(page, new RegExp(`/events/${EVENT_ID}$`), (r) =>
      r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ status: 'success', data: { event: MOCK_EVENT } }) }),
    );
    await mockApi(page, /\/recruit\/v1\/platform-events\/active/, (r) =>
      r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ status: 'success', data: { can_register: false, event: MOCK_EVENT } }) }),
    );
    await mockApi(page, new RegExp(`/recruit/v1/platform-events/${EVENT_ID}/payments/status`), (r) =>
      r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ status: 'success', data: { is_registered: false } }) }),
    );
    await mockApi(page, new RegExp(`/recruit/v1/platform-events/${EVENT_ID}/register`), (r) => {
      calledRegister = true;
      return r.abort();
    });

    await page.goto(`/events/${EVENT_ID}`, { waitUntil: 'domcontentloaded' });
    await expect(page.getByText(MOCK_EVENT.title).first()).toBeVisible({ timeout: 30_000 });
    await page.getByRole('button', { name: /register/i }).first().click();

    await expect(page.getByRole('dialog')).toBeVisible({ timeout: 15_000 });
    expect(calledRegister).toBe(false);
  });

  test('unknown authenticated event id shows toast and redirects to /events', regression, async ({ page }) => {
    await installMockSession(page, 'student');
    const missingId = '30303030-3030-4030-8030-303030303030';
    await mockApi(page, new RegExp(`/events/${missingId}$`), (r) =>
      r.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ status: 'error', message: 'Not found' }) }),
    );
    await mockApi(page, /\/events(\?|$)/, (r) =>
      r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ status: 'success', data: { items: [] } }) }),
    );

    await page.goto(`/events/${missingId}`, { waitUntil: 'domcontentloaded' });
    await expect(page).toHaveURL(/\/events$/, { timeout: 30_000 });
    await expect(page.locator('[data-sonner-toast]').filter({ hasText: 'No event found' }).first()).toBeVisible();
  });
});
