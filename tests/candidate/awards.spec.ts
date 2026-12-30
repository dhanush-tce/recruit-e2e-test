import { test, expect } from '../../fixtures/test';
import { AwardsSection, OnboardingPage } from '../../pages/candidate/OnboardingPage';
import { e2eName, testFiles } from '../../utils/data';
import { regression } from '../../utils/tags';

test.describe('Awards', () => {
  test('Add Award is disabled until a certificate is uploaded, with a hint', regression, async ({ page }) => {
    const ob = new OnboardingPage(page);
    await ob.goto('awards');
    const dialog = await new AwardsSection(ob).openAdd();
    const add = dialog.getByRole('button', { name: 'Add Award' });
    await expect(add).toBeDisabled();
    await expect(dialog.getByText('Upload a certificate or award file to enable Add Award.')).toBeVisible();

    await dialog.getByRole('textbox', { name: /Best Student Award/ }).fill(e2eName('award'));
    await dialog.getByRole('textbox', { name: /Describe the award/ }).fill('E2E award - not saved');
    await page.locator('input[type="file"]').last().setInputFiles(testFiles.image);
    await expect(add).toBeEnabled({ timeout: 15_000 });
    await dialog.getByRole('button', { name: 'Cancel' }).click(); // never saved
    await expect(dialog).toBeHidden();
  });
});
