import { test, expect, requireRole } from '../../fixtures/test';
import { HrJobsPage, JobCreationPage, JobDraft } from '../../pages/hr/HrPages';
import { e2eName } from '../../utils/data';
import { env } from '../../utils/env';
import { knownBug, smoke, regression } from '../../utils/tags';

const draft = (): JobDraft => ({
  title: e2eName('Backend Engineer'),
  department: 'QA',
  location: 'Bengaluru',
  minSalary: '600000',
  maxSalary: '900000',
  description: 'Automated E2E job. Safe to ignore.',
});

test.describe('HR - job creation form', () => {
  requireRole('hr');

  test('form renders every field, step and choice', smoke, async ({ page }) => {
    const jc = new JobCreationPage(page);
    await jc.goto();
    await expect(page.getByRole('heading', { level: 1, name: 'Job Creation' })).toBeVisible();
    for (const n of [1, 2, 3] as const) await expect(jc.step(n)).toBeVisible();
    for (const l of [jc.title, jc.department, jc.salaryNote, jc.minSalary, jc.maxSalary, jc.location, jc.deadline, jc.addSkill, jc.editor]) {
      await expect(l).toBeVisible();
    }
    await expect(page.getByRole('combobox', { name: 'Inunity' })).toBeDisabled();
    for (const c of ['Full Time', 'Part Time', 'Contract', 'Internship', 'Freelance', 'Remote', 'On-site', 'Hybrid',
      'high', 'medium', 'normal', 'low', '0-1 Years', '1-3 Years', '3-5 Years', '5-10 Years', '10+ Years']) {
      await expect(jc.choice(c)).toBeVisible();
    }
    await expect(jc.next).toBeDisabled();
    await expect(page.getByRole('link', { name: 'Back to Dashboard' })).toBeVisible();
  });

  test('deadline defaults to a future date and opens a calendar', regression, async ({ page }) => {
    const jc = new JobCreationPage(page);
    await jc.goto();
    const shown = (await jc.deadline.innerText()).replace(/(\d+)(st|nd|rd|th)/, '$1');
    expect(new Date(shown).getTime()).toBeGreaterThan(Date.now() - 86_400_000);
    await jc.deadline.click();
    await expect(page.getByRole('grid').first()).toBeVisible();
    await page.keyboard.press('Escape');
  });

  test('Next stays disabled until details are saved', regression, async ({ page }) => {
    const jc = new JobCreationPage(page);
    await jc.goto();
    await jc.fillDetails(draft());
    await expect(jc.next).toBeDisabled();
    await jc.step(2).click();
    await expect(page.getByText('Please complete and save job details before continuing')).toBeVisible();
  });

  test('Save shows an error toast when the API is unreachable (nothing created)', regression, async ({ page, writeGuard }) => {
    const jc = new JobCreationPage(page);
    await jc.goto();
    await jc.fillDetails(draft());
    const dlg = await jc.searchSkill('Java');
    await jc.skillOptions(dlg).first().click();
    await dlg.getByRole('button', { name: 'Close' }).click().catch(() => page.keyboard.press('Escape'));
    await jc.save.click();
    await expect(page.locator('[data-sonner-toast]').filter({ hasText: /network error|failed|error/i }).first()).toBeVisible();
    expect(writeGuard.blocked.some((b) => /POST .*\/recruit\/v1\/jobs$/.test(b))).toBe(true);
    await expect(jc.next).toBeDisabled();
  });

  test('minimum salary greater than maximum shows an inline error', regression, async ({ page }) => {
    const jc = new JobCreationPage(page);
    await jc.goto();
    await jc.maxSalary.fill('100000');
    await jc.minSalary.fill('200000');
    await jc.minSalary.press('Tab');
    await expect(jc.salaryAlert).toHaveText('Minimum salary cannot be higher than the maximum salary');
  });

  test.fail(
    'salary error clears once the maximum is raised above the minimum',
    knownBug('N-SALSTALE', 'After "Minimum salary cannot be higher than the maximum" appears, raising Maximum does not clear it (only re-checked when Minimum changes)'),
    async ({ page }) => {
      const jc = new JobCreationPage(page);
      await jc.goto();
      await jc.minSalary.fill('950000'); // max is 0 -> error
      await jc.minSalary.press('Tab');
      await expect(jc.salaryAlert).toBeVisible();
      await jc.maxSalary.fill('1000000');
      await jc.maxSalary.press('Tab');
      await expect(jc.salaryAlert).toBeHidden({ timeout: 5_000 });
    },
  );

  test(
    'negative salary is rejected with a specific message',
    regression,
    async ({ page }) => {
      const jc = new JobCreationPage(page);
      await jc.goto();
      await jc.maxSalary.fill('100000');
      await jc.minSalary.fill('-500');
      await jc.minSalary.press('Tab');
      await expect(page.getByRole('alert').filter({ hasText: /negative|positive|greater than (or equal to )?0|at least 0/i }).first()).toBeVisible({ timeout: 5_000 });
    },
  );

  test.fail(
    'preview never shows a negative CTC',
    knownBug('N-CTC', 'Preview renders a negative CTC (e.g. -500 to 100) while the form is invalid'),
    async ({ page }) => {
      const jc = new JobCreationPage(page);
      await jc.goto();
      await jc.title.fill(e2eName('ctc'));
      await jc.maxSalary.fill('100');
      await jc.minSalary.fill('-500');
      const dlg = await jc.openPreview();
      const ctc = await dlg.getByRole('heading', { name: 'CTC', exact: true }).locator('xpath=following-sibling::*[1]').innerText();
      expect(ctc).not.toMatch(/-\s*\d/);
    },
  );

  test.fail(
    '0-0 salary without a note asks for a salary or a note (not "not both")',
    knownBug('H-SAL', 'Saving with 0-0 salary and no note shows an error saying "not both" even though neither was entered'),
    async ({ page }) => {
      const jc = new JobCreationPage(page);
      await jc.goto();
      await jc.fillDetails({ ...draft(), minSalary: '0', maxSalary: '0' });
      await jc.save.click(); // any request is aborted by the write guard
      const msg = page.getByRole('alert').or(page.locator('[data-sonner-toast]')).filter({ hasText: /salary|note/i }).first();
      await expect(msg).toBeVisible({ timeout: 10_000 });
      await expect(msg).not.toHaveText(/not both/i);
    },
  );

  test('preview shows the entered details and formatted CTC', regression, async ({ page }) => {
    const jc = new JobCreationPage(page);
    await jc.goto();
    const d = draft();
    await jc.fillDetails(d);
    const dlg = await jc.openPreview();
    await expect(dlg.getByRole('heading', { level: 1, name: d.title })).toBeVisible();
    await expect(dlg.getByText(d.location)).toBeVisible();
    await expect(dlg.getByText(d.description)).toBeVisible();
    await expect(dlg.getByText('Full Time')).toBeVisible();
    await expect(dlg.getByText('6L - 9L INR')).toBeVisible();
    await expect(dlg.getByRole('heading', { name: 'About Company:' })).toBeVisible();
    await page.keyboard.press('Escape');
  });

  test(
    'preview lists the selected skills',
    regression,
    async ({ page }) => {
      const jc = new JobCreationPage(page);
      await jc.goto();
      await jc.fillDetails(draft());
      const dlg = await jc.searchSkill('Java');
      const skill = (await jc.skillOptions(dlg).filter({ hasText: 'Java (Spring Boot)' }).first().innerText()).trim();
      await jc.skillOptions(dlg).filter({ hasText: 'Java (Spring Boot)' }).first().click();
      await dlg.getByRole('button', { name: 'Close' }).click();
      const prev = await jc.openPreview();
      await expect(prev.getByRole('listitem').filter({ hasText: skill })).toBeVisible({ timeout: 5_000 });
    },
  );

  test('skill picker searches, selects and shows a counter', regression, async ({ page }) => {
    const jc = new JobCreationPage(page);
    await jc.goto();
    const dlg = await jc.searchSkill('Java');
    await expect(dlg.getByText('0 skills selected')).toBeVisible();
    await jc.skillOptions(dlg).filter({ hasText: 'Java (Spring Boot)' }).first().click();
    await expect(dlg.getByText('1 skills selected')).toBeVisible();
    await expect(page.locator('[data-sonner-toast]').filter({ hasText: 'Skill added successfully' })).toBeVisible();
  });

  test.fail(
    'skill search for "React" only returns React skills',
    knownBug('H6', 'Skill search returns unrelated skills (e.g. "React" also lists Jest, Redis)'),
    async ({ page }) => {
      const jc = new JobCreationPage(page);
      await jc.goto();
      const dlg = await jc.searchSkill('React');
      const names = (await jc.skillOptions(dlg).allInnerTexts()).map((n) => n.trim()).filter(Boolean);
      expect(names.filter((n) => !/react/i.test(n))).toEqual([]);
    },
  );

  test.fail(
    'skill names are not split at commas/semicolons',
    knownBug('Bug 15', 'Skill picker lists fragments like "Java (JavaFX", "Swing)" and "yarn; Python: pip; Java: Maven"'),
    async ({ page }) => {
      const jc = new JobCreationPage(page);
      await jc.goto();
      const dlg = await jc.searchSkill('Java');
      const names = (await jc.skillOptions(dlg).allInnerTexts()).map((n) => n.trim());
      const broken = names.filter((n) => (n.match(/\(/g) || []).length !== (n.match(/\)/g) || []).length || /;/.test(n));
      expect(broken).toEqual([]);
    },
  );

  test.fail(
    'skill picker has no duplicate entries',
    knownBug('N-SKILLDUP', 'Searching "Java" lists "Java" twice in the skill picker'),
    async ({ page }) => {
      const jc = new JobCreationPage(page);
      await jc.goto();
      const dlg = await jc.searchSkill('Java');
      const names = (await jc.skillOptions(dlg).allInnerTexts()).map((n) => n.trim()).filter(Boolean);
      expect(names.filter((n, i) => names.indexOf(n) !== i)).toEqual([]);
    },
  );

  test('editing an existing job shows its saved values (nothing saved)', regression, async ({ page }) => {
    const jobs = new HrJobsPage(page);
    await jobs.goto();
    const title = (await jobs.titles())[0];
    await jobs.action(jobs.rows.first(), 'edit').click();
    const jc = new JobCreationPage(page);
    await expect(jc.title).toHaveValue(title, { timeout: 60_000 });
    await expect(jc.department).not.toHaveValue('');
    await expect(jc.location).not.toHaveValue('');
  });

  test('Back to Dashboard leaves the form', regression, async ({ page }) => {
    const jc = new JobCreationPage(page);
    await jc.goto();
    await page.getByRole('link', { name: 'Back to Dashboard' }).click();
    await expect(page).not.toHaveURL(/job-creation/);
  });

  test('full flow: save, skill metrics, screening questions, publish (E2E_ALLOW_UNDELETABLE=1 only)', regression, async ({ page, writeGuard }) => {
    test.skip(!env.allowUndeletable, 'saving creates a job that cannot be deleted - set E2E_ALLOW_UNDELETABLE=1 to run');
    writeGuard.allow.push('/recruit/v1/jobs');
    const jc = new JobCreationPage(page);
    await jc.goto();
    const d = draft();
    await jc.fillDetails(d);
    const dlg = await jc.searchSkill('Java');
    await jc.skillOptions(dlg).filter({ hasText: 'Java (Spring Boot)' }).first().click();
    await dlg.getByRole('button', { name: 'Close' }).click();
    await jc.save.click();
    await expect(jc.next).toBeEnabled({ timeout: 60_000 });
    await jc.next.click();
    await expect(page.getByText(/Toolset|Skillset|Mindset/).first()).toBeVisible();
    await jc.next.click();
    await expect(page.getByText(/screening question/i).first()).toBeVisible();
    const publish = page.getByRole('button', { name: /^(Publish|Post)( Job)?$/i });
    await publish.click();
    const jobs = new HrJobsPage(page);
    await jobs.goto();
    await jobs.search.fill(d.title);
    await expect(jobs.row(d.title)).toBeVisible();
  });
});
