import { test, expect } from '../../fixtures/test';
import { openActor, snap } from '../../fixtures/journey';
import { regression } from '../../utils/tags';

/**
 * Candidate profile edit round-trip journey (reversible: always restores original CGPA in finally).
 */
test('Journey: candidate edits CGPA, persists across reload, and restores original value', regression, async ({ browser }, testInfo) => {
  const candidate = await openActor(browser, testInfo, 'candidate');
  const page = candidate.page;
  const panel = page.getByRole('tabpanel', { name: 'Personal Info' });
  const cgpaValue = panel.getByText('CGPA', { exact: true }).locator('xpath=following::p[1]');
  const cgpaInput = panel.getByRole('spinbutton', { name: 'Enter CGPA' });

  const open = async () => {
    await page.goto('/profile?tab=personal-info', { waitUntil: 'domcontentloaded' });
    await expect(panel.getByRole('heading', { name: 'Profile Information' })).toBeVisible({ timeout: 90_000 });
    await expect(cgpaValue).toHaveText(/^\d+(\.\d+)?$/, { timeout: 30_000 });
  };

  const setCgpa = async (value: string) => {
    await panel.getByRole('button', { name: 'Edit Profile' }).click();
    await cgpaInput.fill(value);
    const saved = page.waitForResponse(
      (r) => r.url().includes('/recruit/v1/profiles') && r.request().method() === 'POST',
    );
    await panel.getByRole('button', { name: 'Save', exact: true }).click();
    expect((await saved).status(), 'POST /recruit/v1/profiles').toBe(200);
    await expect(panel.getByRole('button', { name: 'Edit Profile' })).toBeVisible();
  };

  let original = '';
  let changed = false;
  try {
    await open();
    original = (await cgpaValue.innerText()).trim();
    const updated = original === '8.3' ? '8.4' : '8.3';

    await setCgpa(updated);
    changed = true;
    await expect(cgpaValue).toHaveText(updated);

    await open();
    await expect(cgpaValue).toHaveText(updated);
    await snap(page, testInfo, 'journey-profile-cgpa-updated');

    await setCgpa(original);
    changed = false;
    await open();
    await expect(cgpaValue).toHaveText(original);
  } finally {
    if (changed && original) await setCgpa(original).catch(() => {});
    await candidate.close();
  }
});
