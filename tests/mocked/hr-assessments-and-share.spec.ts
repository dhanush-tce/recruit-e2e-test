import { test, expect } from '../../fixtures/test';
import { installMockSession } from '../../utils/mock-session';
import { regression, smoke } from '../../utils/tags';

const ASSESSMENT_LABEL = 'frontend-coding-test';
const PROFILE_ID = '80808080-8080-4080-8080-808080808080';

const MOCK_ASSESSMENT = {
  id: 42,
  label: ASSESSMENT_LABEL,
  status: 'active',
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
  job_role: { title: 'Frontend Coding Assessment' },
  skills_tests: { tests: [{ id: 1, title: 'React & TypeScript' }] },
  email_invite_settings: { link_expiry_in_days: 7 },
};

const MOCK_PROFILE = {
  id: PROFILE_ID,
  name: 'Rohan Shetty',
  email: 'rohan@example.com',
  branch: 'CS',
  semester: 7,
  cgpa: 8.8,
  college: { id: 'c1', name: 'Sahyadri College of Engineering' },
  skills: [{ id: 's1', name: 'TypeScript', domain: 'toolset', score: 85 }],
};

test.describe('HR - Assessment Details, Shared Profiles, and Profile Feedback', () => {
  test('/assessments/:label renders tabs and Invite dialog validates emails before sending', smoke, async ({ page }) => {
    await installMockSession(page, 'hr');
    let invitedRecipients: string[] = [];

    await page.route(new RegExp(`/recruitment/equip/assessments/${ASSESSMENT_LABEL}$`), (r) =>
      r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ status: 'success', data: { data: MOCK_ASSESSMENT } }) }),
    );
    await page.route(/\/recruitment\/equip\/assessments\/42\/email-status/, (r) =>
      r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ status: 'success', data: { data: [] } }) }),
    );
    await page.route(new RegExp(`/recruitment/equip/assessments/${ASSESSMENT_LABEL}/invite`), async (r) => {
      invitedRecipients = (r.request().postDataJSON() as { recipients?: string[] })?.recipients ?? [];
      return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ status: 'success', data: { sent: true } }) });
    });

    await page.goto(`/assessments/${ASSESSMENT_LABEL}`, { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { level: 1, name: 'Frontend Coding Assessment' })).toBeVisible({ timeout: 30_000 });
    for (const tab of ['Overview', 'Results', 'Tests', 'Invite', 'Settings']) {
      await expect(page.getByRole('tab', { name: tab })).toBeVisible();
    }

    await page.getByRole('tab', { name: 'Invite' }).click();
    await page.getByRole('button', { name: 'Invite Candidates' }).click();
    const dlg = page.getByRole('dialog');
    await expect(dlg).toBeVisible();

    // Empty and invalid emails show inline errors.
    await dlg.getByRole('button', { name: 'Add Emails' }).click();
    await expect(dlg.getByText('Email cannot be empty')).toBeVisible();

    await dlg.locator('#email-input').fill('not-an-email');
    await dlg.getByRole('button', { name: 'Add Emails' }).click();
    await expect(dlg.getByText(/Invalid emails: not-an-email/)).toBeVisible();

    // Add valid emails and send invitations.
    await dlg.locator('#email-input').fill('cand1@example.com, cand2@example.com');
    await dlg.getByRole('button', { name: 'Add Emails' }).click();
    await expect(dlg.getByText('Recipients (2)')).toBeVisible();

    await dlg.getByRole('button', { name: 'Send Invitations' }).click();
    await expect.poll(() => invitedRecipients).toEqual(['cand1@example.com', 'cand2@example.com']);
    await expect(page.locator('[data-sonner-toast]').filter({ hasText: 'Invitations sent to 2 candidate(s)' })).toBeVisible();
  });

  test('unknown HR assessment label redirects to /assessments with error toast', regression, async ({ page }) => {
    await installMockSession(page, 'hr');
    await page.route(/\/recruitment\/equip\/assessments\/no-such-label$/, (r) =>
      r.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ status: 'error', message: 'Not found' }) }),
    );
    await page.goto('/assessments/no-such-label', { waitUntil: 'domcontentloaded' });
    await expect(page).toHaveURL(/\/assessments$/, { timeout: 30_000 });
    await expect(page.locator('[data-sonner-toast]').filter({ hasText: 'Assessment not found' }).first()).toBeVisible();
  });

  test('/share/:shareableLinkId loads shared candidate profiles safely', regression, async ({ page }) => {
    await installMockSession(page, 'hr');
    await page.route(/\/recruit\/v1\/profiles\/share\/share-e2e-1/, (r) =>
      r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ status: 'success', data: [MOCK_PROFILE] }) }),
    );
    await page.goto('/share/share-e2e-1', { waitUntil: 'domcontentloaded' });
    await expect(page.getByText('Rohan Shetty').first()).toBeVisible({ timeout: 30_000 });
  });

  test('HR Profile Feedback sheet lists notes and saves a new team feedback note', regression, async ({ page }) => {
    await installMockSession(page, 'hr');
    const savedNotes: Array<Record<string, unknown>> = [];
    let savedBody = '';

    await page.route(new RegExp(`/recruit/v1/profiles/${PROFILE_ID}$`), (r) =>
      r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ status: 'success', data: MOCK_PROFILE }) }),
    );
    await page.route(new RegExp(`/recruit/v1/hr/users/${PROFILE_ID}/feedback`), async (r) => {
      if (r.request().method() === 'POST') {
        savedBody = (r.request().postDataJSON() as { body?: string })?.body ?? '';
        const note = {
          id: 'fb-1',
          body: savedBody,
          created_by: 'user-hr-e2e',
          created_by_name: 'E2E HR User',
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        };
        savedNotes.push(note);
        return r.fulfill({
          status: 201,
          contentType: 'application/json',
          body: JSON.stringify({ status: 'success', data: note }),
        });
      }
      return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ status: 'success', data: savedNotes }) });
    });

    await page.goto(`/profile/${PROFILE_ID}`, { waitUntil: 'domcontentloaded' });
    const feedbackBtn = page.getByRole('button', { name: /Leave your feedback/i });
    await expect(feedbackBtn).toBeVisible({ timeout: 30_000 });
    await feedbackBtn.click();

    const sheet = page.getByRole('dialog');
    await expect(sheet).toBeVisible();
    await expect(sheet.getByText('No feedback yet')).toBeVisible();

    await sheet.getByPlaceholder('Share your thoughts on this candidate...').fill('Strong systems fundamentals and clear communication.');
    await sheet.getByRole('button', { name: 'Add feedback' }).click();
    await expect.poll(() => savedBody).toBe('Strong systems fundamentals and clear communication.');
    await expect(sheet.getByText('Strong systems fundamentals and clear communication.')).toBeVisible();
  });
});
