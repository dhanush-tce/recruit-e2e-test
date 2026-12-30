import { test, expect } from '../../fixtures/test';
import { IndustryMentorPage } from '../../pages/public/IndustryMentorPage';
import { testFiles } from '../../utils/data';
import { regression, smoke } from '../../utils/tags';

const MOCK_SECTORS = ['Software & IT', 'Embedded Systems', 'FinTech', 'Other'];

async function mockMentorFilterOptions(page: import('@playwright/test').Page) {
  await page.route(/\/recruit\/v1\/public\/industry-mentors\/filter-options/, (r) =>
    r.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        status: 'success',
        data: { sectors: MOCK_SECTORS, companies: ['Acme'], designations: ['Principal Engineer'] },
      }),
    }),
  );
}

test.describe('Industry Mentor Registration (/industry-mentors)', () => {
  test('cover page renders on /industry-mentors and trailing slash /industry-mentors/ without auth redirect', smoke, async ({ page }) => {
    await mockMentorFilterOptions(page);
    const mentor = new IndustryMentorPage(page);
    await mentor.goto('/industry-mentors');
    await expect(mentor.getStarted).toBeVisible();
    await expect(page).toHaveURL(/\/industry-mentors$/);

    await mentor.goto('/industry-mentors/');
    await expect(mentor.getStarted).toBeVisible();
    await expect(page).toHaveURL(/\/industry-mentors\/?$/);
  });

  test('form validates required fields, email/LinkedIn format, custom Other sector, and mentoring interest toggle', regression, async ({ page }) => {
    await mockMentorFilterOptions(page);
    const calls: string[] = [];
    await page.route(/\/recruit\/v1\/public\/industry-mentors$/, (r) => {
      calls.push(r.request().method());
      return r.abort();
    });

    const mentor = new IndustryMentorPage(page);
    await mentor.goto();
    await mentor.openForm();

    // Empty submission triggers inline validation and never hits the API.
    await mentor.submit.click();
    await expect(page.getByText(/full name|name is required/i).first()).toBeVisible();
    await expect(page.getByText(/designation/i).filter({ hasText: /required/i }).first()).toBeVisible();
    expect(calls).toEqual([]);

    // Choosing "Other" reveals custom sector input; choosing another sector hides it.
    await mentor.selectSector('Other');
    await expect(mentor.otherSector).toBeVisible();
    await mentor.submit.click();
    await expect(page.getByText(/specify your sector|sector/i).last()).toBeVisible();

    await mentor.selectSector('Software & IT');
    await expect(mentor.otherSector).toBeHidden();

    // Toggling mentoring interest to "Yes" reveals expertise; toggling to "Not right now" hides it.
    await mentor.mentoringYes.click();
    await expect(mentor.expertise).toBeVisible();
    await mentor.mentoringNo.click();
    await expect(mentor.expertise).toBeHidden();
    await mentor.mentoringYes.click();
    await expect(mentor.expertise).toBeVisible();

    // Numeric-only years of experience strips letters.
    await mentor.yearsExperience.fill('12abc');
    await expect(mentor.yearsExperience).toHaveValue('12');

    // Invalid email & LinkedIn URL are rejected client-side.
    await mentor.name.fill('Priya Sharma');
    await mentor.designation.fill('Staff Engineer');
    await mentor.email.fill('bad-email');
    await mentor.linkedin.fill('not-a-url');
    await mentor.expertise.fill('Cloud Architecture');
    await mentor.submit.click();
    await expect(page.getByText(/valid email/i)).toBeVisible();
    await expect(page.getByText(/linkedin|valid url/i).first()).toBeVisible();
    expect(calls).toEqual([]);
  });

  test('submitting a complete mentor profile (with Other sector and photo) shows confirmation and supports reset', regression, async ({ page }) => {
    await mockMentorFilterOptions(page);
    let submitted = false;
    await page.route(/\/recruit\/v1\/public\/industry-mentors$/, (r) => {
      submitted = true;
      return r.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({
          status: 'success',
          data: {
            id: 'mentor-e2e-1',
            name: 'Priya Sharma',
            designation: 'Principal Engineer',
            sector: 'Marine Robotics',
          },
        }),
      });
    });

    const mentor = new IndustryMentorPage(page);
    await mentor.goto();
    await mentor.openForm();

    // Upload and verify photo preview + Remove action, then re-upload.
    await mentor.photoInput.setInputFiles(testFiles.image);
    await expect(page.getByText('cover.png')).toBeVisible();
    await page.getByRole('button', { name: /Remove/i }).click();
    await expect(page.getByText('cover.png')).toBeHidden();
    await mentor.photoInput.setInputFiles(testFiles.image);

    await mentor.name.fill('Priya Sharma');
    await mentor.designation.fill('Principal Engineer');
    await mentor.selectSector('Other');
    await mentor.otherSector.fill('Marine Robotics');
    await mentor.company.fill('OceanTech Systems');
    await mentor.yearsExperience.fill('10');
    await mentor.email.fill('priya.sharma@example.com');
    await mentor.phone.fill('+91 9876543210');
    await mentor.linkedin.fill('https://www.linkedin.com/in/priya-sharma');
    await mentor.mentoringYes.click();
    await mentor.expertise.fill('Autonomous Systems, Product Strategy');

    await mentor.submit.click();
    await expect.poll(() => submitted).toBe(true);
    await expect(page.getByRole('heading', { name: 'Welcome aboard, Priya Sharma!' })).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText('Marine Robotics')).toBeVisible();

    // "Submit Another Mentor" returns to a fresh empty form.
    await page.getByRole('button', { name: 'Submit Another Mentor' }).click();
    await expect(mentor.formHeading).toBeVisible();
    await expect(mentor.name).toHaveValue('');
  });

  test('server error during mentor submission shows toast and preserves user input', regression, async ({ page, apiWatcher }) => {
    apiWatcher.allow5xx = true;
    await mockMentorFilterOptions(page);
    await page.route(/\/recruit\/v1\/public\/industry-mentors$/, (r) =>
      r.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ success: false, message: 'Server unavailable' }) }),
    );

    const mentor = new IndustryMentorPage(page);
    await mentor.goto();
    await mentor.openForm();
    await mentor.name.fill('Arjun Rao');
    await mentor.designation.fill('Engineering Manager');
    await mentor.selectSector('FinTech');
    await mentor.mentoringNo.click();
    await mentor.submit.click();

    await expect(page.locator('[data-sonner-toast]').first()).toBeVisible({ timeout: 15_000 });
    await expect(mentor.name).toHaveValue('Arjun Rao');
  });
});
