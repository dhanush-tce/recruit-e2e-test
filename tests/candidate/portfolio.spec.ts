import { test, expect } from '../../fixtures/test';
import { OnboardingPage, PortfolioSection } from '../../pages/candidate/OnboardingPage';
import { e2eName, uniqueUrl } from '../../utils/data';
import { regression } from '../../utils/tags';

test.describe('Portfolio CRUD', () => {
  test('add a portfolio link, then delete it', regression, async ({ page }) => {
    const ob = new OnboardingPage(page);
    const pf = new PortfolioSection(ob);
    await ob.goto('portfolio');
    await pf.deleteLeftovers();
    const username = e2eName('portfolio');
    const url = uniqueUrl();

    await pf.add('Other', username, url);
    const link = pf.link(username);
    await expect(link).toBeVisible();
    await expect(link).toHaveAttribute('href', url);

    // Survives a reload
    await ob.goto('portfolio');
    await expect(pf.link(username)).toBeVisible();

    await pf.delete(username);
    await expect(pf.link(username)).toHaveCount(0);
    await ob.goto('portfolio');
    await expect(pf.link(username)).toHaveCount(0);
  });

  test('Add Portfolio dialog lists the supported platforms', regression, async ({ page }) => {
    const ob = new OnboardingPage(page);
    await ob.goto('portfolio');
    await ob.main.getByRole('button', { name: 'Add Portfolio' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('combobox').click();
    for (const p of ['LeetCode', 'LinkedIn', 'Other', 'Portfolio']) {
      await expect(page.getByRole('option', { name: p, exact: true })).toBeVisible();
    }
    await page.keyboard.press('Escape');
    await dialog.getByRole('button', { name: 'Cancel' }).click();
  });
});
