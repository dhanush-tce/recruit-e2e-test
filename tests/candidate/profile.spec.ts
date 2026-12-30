import { test, expect } from '../../fixtures/test';
import { ProfilePage } from '../../pages/candidate/ProfilePage';
import { regression, smoke } from '../../utils/tags';

const TABS = ['Toolset', 'Skillset', 'Mindset', 'Projects', 'Experience', 'Awards', 'Events', 'Marks Card', 'Timeline'];

test.describe('Candidate - profile page', () => {
  test('header shows name, availability, GitHub connect and interests', smoke, async ({ page }) => {
    const p = new ProfilePage(page);
    await p.goto();
    await expect(page.getByRole('combobox').filter({ hasText: /^(Open to|Not Available|Available)/i })).toBeVisible();
    await expect(p.githubButton).toBeVisible();
    await expect(page.getByText('My Interests')).toBeVisible();
  });

  for (const t of TABS) {
    test(`tab "${t}" opens its panel`, regression, async ({ page }) => {
      const p = new ProfilePage(page);
      await p.goto();
      await p.tab(t).click();
      await expect(p.tab(t)).toHaveAttribute('aria-selected', 'true');
      await expect(page.getByRole('tabpanel', { name: t })).toBeVisible();
    });
  }

  for (const [q, tab] of [['experience', 'Experience'], ['awards', 'Awards'], ['events', 'Events'], ['marks-card', 'Marks Card'], ['projects', 'Projects'], ['resume', 'Resume']] as const) {
    test(`deep link ?tab=${q} selects "${tab}"`, regression, async ({ page }) => {
      await page.goto(`/profile?tab=${q}`);
      await expect(page.getByRole('tab', { name: tab, exact: true })).toHaveAttribute('aria-selected', 'true', { timeout: 60_000 });
    });
  }

  test('resume tab shows View Resume and Replace', regression, async ({ page }) => {
    await page.goto('/profile?tab=resume');
    const panel = page.getByRole('tabpanel', { name: 'Resume' });
    await expect(panel.getByRole('button', { name: 'View Resume' })).toBeVisible({ timeout: 60_000 });
    await expect(panel.getByRole('button', { name: 'Replace' })).toBeVisible();
  });

  test('availability dropdown lists all options (not changed)', regression, async ({ page }) => {
    await new ProfilePage(page).goto();
    const combo = page.getByRole('combobox').filter({ hasText: /^(Open to|Not Available|Available)/i });
    await expect(combo).toBeVisible({ timeout: 60_000 });
    await expect(async () => {
      if (!(await page.getByRole('option').count())) await combo.click();
      await expect(page.getByRole('option')).toHaveText([/^Open to full time$/i, /^Open to internship$/i, /^Not available$/i, /^Available$/i], { timeout: 3_000 });
    }).toPass({ timeout: 30_000 });
    await page.keyboard.press('Escape');
  });
});
