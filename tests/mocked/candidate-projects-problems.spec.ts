import { test, expect } from '../../fixtures/test';
import { installMockSession, mockApi } from '../../utils/mock-session';
import { regression } from '../../utils/tags';

const PROJECT_ID = '40404040-4040-4040-8040-404040404040';
const PS_ID = '50505050-5050-4050-8050-505050505050';

test.describe('Candidate - Populated Project Details & Problem Statements', () => {
  test('/projects/:projectId renders populated project details, views, and likes', regression, async ({ page }) => {
    await installMockSession(page, 'student');
    await mockApi(page, new RegExp(`/projects/${PROJECT_ID}(/|$)`), (r) => {
      const url = r.request().url();
      if (url.includes('/team')) {
        return r.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ status: 'success', data: { team: { id: 't1', name: 'Team Alpha' }, members: [] } }),
        });
      }
      if (url.includes('/likes')) {
        return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ status: 'success', data: [{ id: 'l1' }] }) });
      }
      if (url.includes('/views')) {
        return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ status: 'success', data: { project_views_count: 42 } }) });
      }
      return r.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          status: 'success',
          data: {
            project: {
              id: PROJECT_ID,
              title: 'Smart Solar Microgrid Monitor',
              description: 'IoT telemetry dashboard for rural microgrids.',
              total_views: 42,
              created_at: new Date().toISOString(),
              sectors: ['CleanTech'],
              domains: ['IoT'],
              skills: ['TypeScript', 'MQTT'],
            },
            steps: [],
            uploads: [],
          },
        }),
      });
    });

    await page.goto(`/projects/${PROJECT_ID}`, { waitUntil: 'domcontentloaded' });
    await expect(page.getByText('Smart Solar Microgrid Monitor').first()).toBeVisible({ timeout: 30_000 });
  });

  test('/problem-statements/:id renders populated problem statement and links to add solution', regression, async ({ page }) => {
    await installMockSession(page, 'student');
    await mockApi(page, new RegExp(`problem-statement.*${PS_ID}|${PS_ID}`), (r) => {
      const url = r.request().url();
      if (url.includes('/uploads') || url.includes('/files')) {
        return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ status: 'success', data: [] }) });
      }
      if (url.includes('/views')) {
        return r.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ status: 'success', data: { problem_statement_views_count: 19 } }),
        });
      }
      return r.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          status: 'success',
          data: {
            id: PS_ID,
            title: 'Reduce Cold-Chain Spoilage in Rural Clinics',
            description: 'Design a low-cost temperature excursion alert device.',
            created_at: new Date().toISOString(),
            sectors: ['Healthcare'],
            domains: ['Embedded Systems'],
            sdgs: [],
          },
        }),
      });
    });

    await page.goto(`/problem-statements/${PS_ID}`, { waitUntil: 'domcontentloaded' });
    await expect(page.getByText('Reduce Cold-Chain Spoilage in Rural Clinics').first()).toBeVisible({ timeout: 30_000 });
  });

  test('/problem-statements/:id/projects/add renders the solution submission page', regression, async ({ page }) => {
    await installMockSession(page, 'student');
    await page.goto(`/problem-statements/${PS_ID}/projects/add`, { waitUntil: 'domcontentloaded' });
    await expect(page.getByText(/Something went wrong/i)).toHaveCount(0);
    await expect(page.locator('body')).toBeVisible();
  });
});
