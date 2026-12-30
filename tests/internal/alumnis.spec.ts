import { test, expect, requireRole } from '../../fixtures/test';
import { regression, smoke } from '../../utils/tags';

const MOCK_ALUMNI = [
  {
    id: 'alum-1',
    name: 'Meera Nair',
    college_id: 'col-1',
    college_name: 'Sahyadri College of Engineering',
    branch: 'Computer Science',
    graduation_year: 2022,
    email: 'meera.nair@example.com',
    careers: [
      { company: 'Stripe', role: 'Software Engineer', start_date: '2022-07-01', end_date: null, is_current: true },
    ],
  },
];

test.describe('Internal - Alumni Directory', () => {
  requireRole('internal');

  test('displays Alumni directory with count badge, search, filters and Reset', smoke, async ({ page }) => {
    await page.route(/\/recruit\/v1\/admin\/alumni\/filter-options/, (r) =>
      r.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          status: 'success',
          data: {
            colleges: [{ id: 'col-1', name: 'Sahyadri College of Engineering' }],
            roles: ['Software Engineer'],
            companies: ['Stripe'],
            created_by: [{ user_id: 'u1', name: 'Admin' }],
          },
        }),
      }),
    );
    await page.route(/\/recruit\/v1\/admin\/alumni(\?|$)/, (r) =>
      r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ status: 'success', data: MOCK_ALUMNI }) }),
    );

    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { level: 1, name: 'Alumnis' })).toBeVisible({ timeout: 60_000 });
    await expect(page.getByText('Meera Nair')).toBeVisible();
    await expect(page.getByPlaceholder(/Search alumnis/i)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Reset' })).toBeVisible();
    await expect(page.getByRole('button', { name: /Add Alumni/i })).toBeVisible();
  });

  test('shows empty state when no alumni match filters and opens Add Alumni form safely', regression, async ({ page }) => {
    await page.route(/\/recruit\/v1\/admin\/alumni\/filter-options/, (r) =>
      r.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ status: 'success', data: { colleges: [], roles: [], companies: [], created_by: [] } }),
      }),
    );
    await page.route(/\/recruit\/v1\/admin\/alumni(\?|$)/, (r) =>
      r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ status: 'success', data: [] }) }),
    );

    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await expect(page.getByText('No alumni match your filters.')).toBeVisible({ timeout: 30_000 });

    await page.getByRole('button', { name: /Add Alumni/i }).click();
    await expect(page.getByRole('button', { name: /Cancel/i }).first()).toBeVisible({ timeout: 15_000 });
    await page.getByRole('button', { name: /Cancel/i }).first().click();
    await expect(page.getByRole('heading', { level: 1, name: 'Alumnis' })).toBeVisible();
  });
});
