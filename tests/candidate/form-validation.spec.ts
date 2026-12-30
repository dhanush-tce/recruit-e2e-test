import { test, expect } from '../../fixtures/test';
import { OnboardingPage, PersonalInfoSection } from '../../pages/candidate/OnboardingPage';
import { regression } from '../../utils/tags';
import { env } from '../../utils/env';

/** Abort every write to the API in this test so invalid forms can never be saved. */
async function blockWrites(page: import('@playwright/test').Page): Promise<string[]> {
  const blocked: string[] = [];
  await page.route((u) => u.href.startsWith(env.apiUrl), (r) => {
    if (['GET', 'OPTIONS', 'HEAD'].includes(r.request().method()) || /\/auth\/refresh/.test(r.request().url())) return r.fallback();
    blocked.push(`${r.request().method()} ${r.request().url().split('?')[0]}`);
    return r.abort();
  });
  return blocked;
}

test.describe('Candidate - form validation (nothing is saved)', () => {
  test('personal info: name required and year ranges', regression, async ({ page }) => {
    const blocked = await blockWrites(page);
    const ob = new OnboardingPage(page);
    await ob.goto('personal-info');
    const pi = new PersonalInfoSection(ob);
    await pi.editProfile.click();
    await pi.name.fill('');
    await pi.admissionYear.fill('1800');
    await pi.graduationYear.fill('2200');
    await ob.main.getByRole('button', { name: /^(Save|Save Changes|Update)/ }).first().click();
    await expect(page.getByRole('alert').filter({ hasText: 'Name is required' })).toBeVisible();
    await expect(page.getByRole('alert').filter({ hasText: 'Enter an admission year between 1900 and 2100' })).toBeVisible();
    await expect(page.getByRole('alert').filter({ hasText: 'Enter an expected graduation year between 1900 and 2100' })).toBeVisible();
    expect(blocked).toEqual([]);
    await pi.cancel.click();
  });

  test('personal info: phone accepts exactly 10 digits', regression, async ({ page }) => {
    await blockWrites(page);
    const ob = new OnboardingPage(page);
    await ob.goto('personal-info');
    const pi = new PersonalInfoSection(ob);
    await pi.editProfile.click();
    for (const bad of ['12345', '12345678901', 'abcdefghij']) {
      await pi.phone.fill(bad);
      await ob.main.getByRole('button', { name: /^(Save|Save Changes|Update)/ }).first().click();
      await expect(page.getByText('Enter a 10 digit phone number').first()).toBeVisible();
    }
    await pi.cancel.click();
  });

  test('personal info: Cancel discards edits', regression, async ({ page }) => {
    await blockWrites(page);
    const ob = new OnboardingPage(page);
    await ob.goto('personal-info');
    const pi = new PersonalInfoSection(ob);
    const before = (await ob.main.getByRole('heading', { level: 4 }).first().innerText()).trim();
    await pi.editProfile.click();
    await pi.name.fill('E2E temporary name');
    await pi.cancel.click();
    await expect(ob.main.getByRole('heading', { level: 4 }).first()).toHaveText(before);
  });

  test('portfolio: platform and URL are required, URL must be valid', regression, async ({ page }) => {
    const blocked = await blockWrites(page);
    const ob = new OnboardingPage(page);
    await ob.goto('portfolio');
    await ob.main.getByRole('button', { name: 'Add Portfolio' }).click();
    const d = page.getByRole('dialog');
    await d.getByRole('button', { name: 'Add Portfolio' }).click();
    await expect(d.getByRole('alert').filter({ hasText: 'Platform is required' })).toBeVisible();
    await expect(d.getByRole('alert').filter({ hasText: 'URL is required' })).toBeVisible();
    await d.getByRole('textbox', { name: 'https://your_portfolio_url' }).fill('not a url');
    await d.getByRole('button', { name: 'Add Portfolio' }).click();
    await expect(d.getByRole('alert').filter({ hasText: 'Please enter a valid URL (e.g. https://example.com)' })).toBeVisible();
    expect(blocked).toEqual([]);
    await d.getByRole('button', { name: 'Cancel' }).click();
    await expect(d).toBeHidden();
  });

  test('experience: every required field is reported', regression, async ({ page }) => {
    const blocked = await blockWrites(page);
    const ob = new OnboardingPage(page);
    await ob.goto('experience');
    await ob.main.getByRole('button', { name: 'Add Experience' }).click();
    await ob.main.getByRole('button', { name: 'Save Experience' }).click();
    for (const msg of ['Job title is required', 'Company name is required', 'Employment type is required', 'Start date is required', 'End date is required if not current']) {
      await expect(page.getByRole('alert').filter({ hasText: msg })).toBeVisible();
    }
    await expect(page.getByText('Skills are required')).toBeVisible();
    expect(blocked).toEqual([]);
  });

  test('experience: "Currently work here" removes the end-date requirement', regression, async ({ page }) => {
    await blockWrites(page);
    const ob = new OnboardingPage(page);
    await ob.goto('experience');
    await ob.main.getByRole('button', { name: 'Add Experience' }).click();
    await ob.main.getByRole('checkbox', { name: 'Currently work here' }).check();
    await ob.main.getByRole('button', { name: 'Save Experience' }).click();
    await expect(page.getByRole('alert').filter({ hasText: 'Job title is required' })).toBeVisible();
    await expect(page.getByRole('alert').filter({ hasText: 'End date is required if not current' })).toHaveCount(0);
  });

  test('event: form fields, defaults and disabled Add', regression, async ({ page }) => {
    await blockWrites(page);
    const ob = new OnboardingPage(page);
    await ob.goto('events');
    await ob.main.getByRole('button', { name: 'Add Event' }).click();
    await expect(ob.main.getByText('Name of the event*')).toBeVisible();
    await expect(ob.main.getByRole('textbox', { name: 'e.g., Google Developer Group' })).toBeVisible();
    await expect(ob.main.getByRole('combobox').filter({ hasText: 'Select category' })).toBeVisible();
    await expect(ob.main.getByRole('textbox', { name: 'https://...' })).toBeVisible();
    await expect(ob.main.getByRole('button', { name: 'Upload' }).first()).toBeVisible();
    await expect(ob.main.getByRole('button', { name: 'Add Event' })).toBeDisabled();
  });

  test('marks card: eight semesters, quick add form opens (nothing submitted)', regression, async ({ page }) => {
    const blocked = await blockWrites(page);
    const ob = new OnboardingPage(page);
    await ob.goto('marks-card');
    await expect(ob.main.getByRole('heading', { level: 3, name: /^Semester \d/ })).toHaveCount(8);
    const pending = ob.main.getByRole('button', { name: /^Semester \d+ - (Pending|Active Semester)/ }).first();
    await pending.click();
    await expect(ob.main.getByRole('heading', { name: 'Quick Add Form' })).toBeVisible();
    await expect(ob.main.getByRole('button', { name: 'Save & Submit Marks' })).toBeVisible();
    expect(blocked).toEqual([]);
  });
});
