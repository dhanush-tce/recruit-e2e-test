import { test, expect } from '../../fixtures/test';
import { OnboardingPage, PersonalInfoSection } from '../../pages/candidate/OnboardingPage';
import { knownBug, smoke, regression } from '../../utils/tags';

const MANDATORY_STEPS = [
  { tab: 'personal-info' as const, title: 'Personal Info' },
  { tab: 'career-aspiration' as const, title: 'Career Aspiration' },
];

test.describe('Onboarding wizard', () => {
  MANDATORY_STEPS.forEach(({ tab, title }, i) => {
    test(`step ${i + 1} "${title}" renders in the onboarding wizard`, i === 0 ? smoke : regression, async ({ page }) => {
      const ob = new OnboardingPage(page);
      await ob.goto(tab);
      await expect(ob.stepHeading(title)).toBeVisible();
      await expect(ob.stepLabel).toHaveText(new RegExp(`^Step ${i + 1} of (2|8)$`));
      if (i > 0) await expect(ob.previous).toBeVisible();
    });
  });

  test('mandatory steps (Personal Info and Career Aspiration) are listed in the step bar', regression, async ({ page }) => {
    const ob = new OnboardingPage(page);
    await ob.goto('personal-info');
    for (const { title } of MANDATORY_STEPS) await expect(ob.stepButton(title)).toBeVisible();
  });

  test('Career Aspiration step shows interactive questions', regression, async ({ page }) => {
    const ob = new OnboardingPage(page);
    await ob.goto('career-aspiration');
    const inputs = ob.main.locator(
      'input, textarea, [role="radio"], [role="checkbox"], [role="combobox"], [role="option"]',
    );
    await expect(inputs.first()).toBeVisible({ timeout: 30_000 });
  });
});

test.describe('Personal info', () => {
  test('profile card shows contact and academic details', regression, async ({ page }) => {
    const ob = new OnboardingPage(page);
    await ob.goto('personal-info');
    await expect(ob.main.getByRole('heading', { name: 'Profile Information' })).toBeVisible();
    for (const label of ['Primary Institution', 'Branch', 'Degree', 'Semester', 'CGPA']) {
      await expect(ob.main.getByText(label, { exact: true })).toBeVisible();
    }
    await expect(ob.main.getByRole('heading', { name: 'Resume' })).toBeVisible();
  });

  test('phone validation: "Enter a 10 digit phone number"', regression, async ({ page }) => {
    const ob = new OnboardingPage(page);
    const pi = new PersonalInfoSection(ob);
    await ob.goto('personal-info');
    await pi.editProfile.click();
    await pi.phone.fill('12345');
    await pi.phone.blur();
    await expect(ob.main.getByText('Enter a 10 digit phone number')).toBeVisible();
    await pi.cancel.click(); // never save
    await expect(pi.editProfile).toBeVisible();
  });

  test.fail(
    'edit form does not show 0 for unset admission / graduation year',
    knownBug('N-GY', 'Admission and graduation years show as 0 in the edit form'),
    async ({ page }) => {
      const ob = new OnboardingPage(page);
      const pi = new PersonalInfoSection(ob);
      await ob.goto('personal-info');
      await pi.editProfile.click();
      await expect(pi.graduationYear).toBeVisible();
      await expect(pi.graduationYear).not.toHaveValue('0', { timeout: 5_000 });
      await expect(pi.admissionYear).not.toHaveValue('0', { timeout: 5_000 });
      await pi.cancel.click();
    },
  );
});

test.describe('Marks card', () => {
  test('eight semester cards with SGPA summary', regression, async ({ page }) => {
    const ob = new OnboardingPage(page);
    await ob.goto('marks-card');
    await expect(ob.main.getByRole('heading', { name: 'Semester Cards' })).toBeVisible();
    await expect(ob.main.getByRole('heading', { level: 3, name: /^Semester \d+ - / })).toHaveCount(8);
    const completed = ob.main.getByRole('button', { name: /^Semester \d+ - Completed/ });
    if (await completed.count()) {
      await expect(completed.first()).toContainText(/SGPA: \d+(\.\d+)?/);
    }
    await expect(ob.main.getByRole('heading', { name: 'Document Preview' })).toBeVisible();
  });
});
