import { test, expect } from '../../fixtures/test';
import { regression, smoke } from '../../utils/tags';

const EVENT_ID = '44444444-4444-4444-8444-444444444444';

const MOCK_PUBLIC_EVENT = {
  id: EVENT_ID,
  title: 'InSync Campus Career Summit',
  description: 'Meet hiring engineers and explore live problem statements.',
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
  keywords: ['Careers'],
};

test.describe('Public Platform Event Details', () => {
  test('unauthenticated visitor can view a public event and trigger AuthEntryDialog on Register', smoke, async ({ page }) => {
    await page.route(new RegExp(`/recruit/v1/public/platform-events/${EVENT_ID}`), (r) =>
      r.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ status: 'success', data: { event: MOCK_PUBLIC_EVENT } }),
      }),
    );
    await page.goto(`/events/${EVENT_ID}`, { waitUntil: 'domcontentloaded' });
    await expect(page).toHaveURL(new RegExp(`/events/${EVENT_ID}`));
    await expect(page.getByText(MOCK_PUBLIC_EVENT.title).first()).toBeVisible({ timeout: 30_000 });

    const registerBtn = page.getByRole('button', { name: /register/i }).first();
    await expect(registerBtn).toBeVisible();
    await registerBtn.click();
    const dlg = page.getByRole('dialog');
    await expect(dlg).toBeVisible();
    await expect(dlg.getByText(/register for this event/i)).toBeVisible();
  });

  test('unknown public event id displays "No event found"', regression, async ({ page }) => {
    const missingId = '55555555-5555-4555-8555-555555555555';
    await page.route(new RegExp(`/recruit/v1/public/platform-events/${missingId}`), (r) =>
      r.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ success: false, message: 'Not found' }) }),
    );
    await page.goto(`/events/${missingId}`, { waitUntil: 'domcontentloaded' });
    await expect(page.getByText('No event found')).toBeVisible({ timeout: 30_000 });
  });
});
