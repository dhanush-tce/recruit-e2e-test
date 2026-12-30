import { test, expect } from '../../fixtures/test';
import { ExperienceSection, OnboardingPage } from '../../pages/candidate/OnboardingPage';
import { e2eName } from '../../utils/data';
import { knownBug, regression } from '../../utils/tags';

test.describe('Experience', () => {
  test('add "Full Time" experience, check display, then delete it', regression, async ({ page }) => {
    const ob = new OnboardingPage(page);
    const ex = new ExperienceSection(ob);
    await ob.goto('experience');
    await ex.deleteLeftovers();
    const title = e2eName('Engineer');
    await ex.add({
      title,
      company: 'E2E Corp',
      type: 'Full Time',
      start: '2023-01-01',
      end: '2023-06-30',
      description: 'Created by the automated E2E suite',
      skill: 'JUnit',
    });
    const card = ex.card(title);
    await expect(card).toContainText('E2E Corp');
    await expect(card).toContainText('Full Time');
    await expect(card).toContainText(/JAN 2023\s*—\s*JUN 2023/);
    await expect(card).toContainText('JUnit');

    await ob.goto('experience');
    await ex.delete(title);
  });

  test('employment type options are title-cased', regression, async ({ page }) => {
    const ob = new OnboardingPage(page);
    const ex = new ExperienceSection(ob);
    await ob.goto('experience');
    await ex.openAddForm();
    await ob.main.getByRole('combobox').filter({ hasText: 'Select type' }).click();
    const options = await page.getByRole('option').allInnerTexts();
    expect(options).toEqual(expect.arrayContaining(['Full Time', 'Part Time', 'Internship']));
    await page.keyboard.press('Escape');
    await ob.main.getByRole('button', { name: 'Cancel' }).click();
  });

  test('experience requires at least one skill', regression, async ({ page }) => {
    const ob = new OnboardingPage(page);
    const ex = new ExperienceSection(ob);
    await ob.goto('experience');
    await ex.openAddForm();
    await ob.main.getByRole('textbox', { name: 'e.g. Software Engineer' }).fill(e2eName('no skill'));
    await ob.main.getByRole('button', { name: 'Save Experience' }).click();
    await expect(ob.main.getByText('Skills are required')).toBeVisible();
    await ob.main.getByRole('button', { name: 'Cancel' }).click();
  });

  test.fail(
    'skill names are not split on commas or semicolons',
    knownBug('Bug 15', 'Skill names are split at commas: "Java (JavaFX" and "Swing)" appear as separate skills'),
    async ({ page }) => {
      const ob = new OnboardingPage(page);
      const ex = new ExperienceSection(ob);
      await ob.goto('experience');
      await ex.openAddForm();
      const dialog = await ex.searchSkill('Java');
      await expect(dialog.getByRole('button', { name: 'Java', exact: true }).first()).toBeVisible();
      const names = (await dialog.getByRole('button').allInnerTexts()).map((s) => s.trim());
      const broken = names.filter(
        (n) => (n.match(/\(/g) || []).length !== (n.match(/\)/g) || []).length || /;/.test(n),
      );
      expect(broken, `fragments: ${broken.join(' | ')}`).toEqual([]);
    },
  );
});
