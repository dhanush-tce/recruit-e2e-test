import { expect, Locator, Page } from '@playwright/test';

/**
 * HR (recruiter) page objects. Verified against the live HR UI on v0.27.1.
 * The HR UI has no <h1> on the dashboard and many icon-only buttons without
 * accessible names, so a few selectors fall back to lucide icon classes.
 */

/* ------------------------------- Shell / nav ------------------------------ */
export class HrShell {
  readonly banner: Locator;
  readonly bell: Locator;
  readonly postJob: Locator;
  readonly userMenu: Locator;

  constructor(private readonly page: Page) {
    this.banner = page.getByRole('banner');
    this.bell = this.banner.getByRole('button').first();
    this.postJob = this.banner.getByRole('button', { name: /Post Job( \/ Gig)?/i });
    this.userMenu = this.banner.getByRole('button').last();
  }

  /** "Post Job / Gig" opens the Post a Job / Gig dialog (PDF upload, Job Builder, AI Gig Builder or Gig Builder). */
  async openCreateJob(): Promise<Locator> {
    await this.postJob.click();
    const dlg = this.page.getByRole('dialog', { name: /Post a Job( \/ Gig)?|Create Job/i });
    await expect(dlg).toBeVisible();
    return dlg;
  }

  /** Visible side-nav link (a hidden mobile copy also exists). */
  navLink(href: '/' | '/search' | '/dashboard' | '/jobs' | '/gigs' | '/messages'): Locator {
    return this.page.locator(`a[href="${href}"]:visible`).first();
  }
}

/* ---------------------------------- Home ---------------------------------- */
export class HrHomePage {
  readonly welcome: Locator;
  readonly query: Locator;
  readonly reset: Locator;
  readonly recommendedHeading: Locator;
  readonly refreshRecommendations: Locator;

  constructor(private readonly page: Page) {
    this.welcome = page.getByRole('heading', { level: 1, name: /^Welcome, / });
    this.query = page.getByRole('textbox', { name: 'What are you looking for?' });
    this.reset = page.getByRole('button', { name: 'Reset' });
    this.recommendedHeading = page.getByRole('heading', { level: 2, name: /Recommended profiles/ });
    this.refreshRecommendations = page.getByRole('button', { name: 'Refresh recommendations' });
  }

  async goto() {
    await this.page.goto('/');
    await expect(this.welcome).toBeVisible({ timeout: 60_000 });
  }

  filter(name: 'College' | 'Branch' | 'Semester' | 'CGPA' | 'Availability'): Locator {
    return this.page.getByRole('main').getByRole('combobox').filter({ hasText: name }).first();
  }
}

/* -------------------------------- Dashboard ------------------------------- */
export const DASHBOARD_STATS = [
  'Openings this month',
  'Applicants this month',
  'Shortlisted Candidates',
  'Hired Candidates',
] as const;

export class HrDashboardPage {
  readonly analyticsTable: Locator;
  readonly statusTable: Locator;

  constructor(private readonly page: Page) {
    this.analyticsTable = page.getByRole('table').filter({ has: page.getByRole('columnheader', { name: 'No. of views' }) });
    this.statusTable = page.getByRole('table').filter({ has: page.getByRole('columnheader', { name: 'Shortlisted' }) });
  }

  async goto() {
    await this.page.goto('/dashboard');
    await expect(this.page.getByText(DASHBOARD_STATS[0])).toBeVisible({ timeout: 60_000 });
  }

  /** Job title -> "Application" count from the Recruitment Status table. */
  async applicationCounts(): Promise<Map<string, number>> {
    // The table first renders a single empty "loading" row.
    await expect.poll(() => this.statusTable.getByRole('row').count(), { timeout: 60_000 }).toBeGreaterThan(2);
    const out = new Map<string, number>();
    const rows = this.statusTable.getByRole('row');
    for (let i = 1; i < (await rows.count()); i++) {
      const cells = (await rows.nth(i).getByRole('cell').allInnerTexts()).map((c) => c.trim());
      if (cells.length >= 3 && !Number.isNaN(Number(cells[2]))) out.set(cells[1], Number(cells[2]));
    }
    return out;
  }
}

/* ---------------------------------- Jobs ---------------------------------- */
export type JobAction = 'recommended' | 'rank' | 'preview' | 'share' | 'edit';
const ACTION_ICON: Record<JobAction, string> = {
  recommended: 'lucide-sparkles',
  rank: 'lucide-list-ordered',
  preview: 'lucide-eye',
  share: 'lucide-share2',
  edit: 'lucide-square-pen',
};

export class HrJobsPage {
  readonly search: Locator;
  readonly table: Locator;
  readonly rows: Locator;

  constructor(private readonly page: Page) {
    this.search = page.getByRole('textbox', { name: 'Search jobs...' });
    this.table = page.getByRole('main').getByRole('table');
    this.rows = this.table.locator('tbody tr');
  }

  async goto() {
    await this.page.goto('/jobs');
    await expect(this.rows.first()).toBeVisible({ timeout: 90_000 });
  }

  filter(name: 'All Departments' | 'All Priority' | 'All Status' | 'Posted By'): Locator {
    return this.page.getByRole('main').getByRole('combobox').filter({ hasText: name }).first();
  }

  row(title: string): Locator {
    return this.rows.filter({ has: this.page.getByRole('cell', { name: title, exact: true }) }).first();
  }

  action(row: Locator, action: JobAction): Locator {
    return row.locator(`button:has(svg.${ACTION_ICON[action]})`).first();
  }

  async titles(): Promise<string[]> {
    return (await this.rows.locator('td:nth-child(2)').allInnerTexts()).map((t) => t.trim());
  }

  /** First job title (on the current page) that has at least one applicant on the dashboard. */
  async openApplicants(title: string) {
    await this.goto();
    await this.row(title).locator('td').nth(1).click();
    await expect(this.page).toHaveURL(/\/jobs\/[0-9a-f-]{36}$/);
  }
}

export class ApplicantsPage {
  readonly total: Locator;
  readonly table: Locator;
  readonly rows: Locator;
  readonly invitedOnly: Locator;

  constructor(private readonly page: Page) {
    this.total = page.getByText(/^Total Applicants : \d+$/);
    this.table = page.getByRole('main').getByRole('table');
    this.rows = this.table.locator('tbody tr');
    this.invitedOnly = page.getByRole('switch');
  }

  /** Real applicant rows (the loading placeholder row has no checkbox). */
  get dataRows(): Locator {
    return this.rows.filter({ has: this.page.getByRole('checkbox') });
  }

  /** Waits for the list to load ("Total Applicants : 0" is shown while loading). */
  async waitLoaded() {
    await expect(this.dataRows.first().or(this.table.getByText(/no .*found/i)).first()).toBeVisible({ timeout: 90_000 });
  }

  async totalCount(): Promise<number> {
    await this.waitLoaded();
    await expect(this.total).toBeVisible({ timeout: 90_000 });
    return Number((await this.total.innerText()).match(/(\d+)/)![1]);
  }

  async rowKeys(): Promise<string[]> {
    await this.waitLoaded();
    // Drop the rank column ("#3") so the same applicant listed twice is detected.
    return (await this.dataRows.evaluateAll((trs) =>
      trs.map((tr) => Array.from(tr.querySelectorAll('td')).slice(2).map((td) => (td.textContent || '').trim()).join(' | ')),
    ));
  }

  filter(name: 'All Categories' | 'All Skills' | 'All Status'): Locator {
    return this.page.getByRole('main').getByRole('combobox').filter({ hasText: name }).first();
  }
}

/* ------------------------------ Job creation ------------------------------ */
export type JobDraft = {
  title: string;
  department: string;
  location: string;
  minSalary: string;
  maxSalary: string;
  description: string;
};

export class JobCreationPage {
  readonly title: Locator;
  readonly department: Locator;
  readonly salaryNote: Locator;
  readonly minSalary: Locator;
  readonly maxSalary: Locator;
  readonly location: Locator;
  readonly deadline: Locator;
  readonly editor: Locator;
  readonly addSkill: Locator;
  readonly preview: Locator;
  readonly save: Locator;
  readonly next: Locator;

  constructor(readonly page: Page) {
    this.title = page.getByRole('textbox', { name: 'ie. Software Engineer' });
    this.department = page.getByRole('textbox', { name: 'ie. Engineering' });
    this.salaryNote = page.getByRole('textbox', { name: 'ie.negotiable' });
    this.minSalary = page.getByRole('spinbutton', { name: 'ie. 100000' });
    this.maxSalary = page.getByRole('spinbutton', { name: 'ie. 150000' });
    this.location = page.getByRole('textbox', { name: 'ie. Mangalore, India' });
    this.deadline = page.getByRole('button', { name: 'Deadline' });
    this.editor = page.locator('[contenteditable="true"]').first();
    this.addSkill = page.getByRole('button', { name: /^(Add Skill|Add or search skills)$/ });
    this.preview = page.getByRole('button', { name: 'Preview', exact: true });
    this.save = page.getByRole('button', { name: 'Save', exact: true });
    this.next = page.getByRole('button', { name: 'Next', exact: true });
  }

  async goto(jobId?: string) {
    await this.page.goto(jobId ? `/job-creation/${jobId}` : '/job-creation');
    await expect(this.title).toBeVisible({ timeout: 60_000 });
  }

  step(n: 1 | 2 | 3): Locator {
    const names = { 1: '1 Job details', 2: '2 Skill metrics', 3: '3 Screening Questions' };
    return this.page.getByRole('button', { name: names[n] });
  }

  choice(name: string): Locator {
    return this.page.getByRole('button', { name, exact: true });
  }

  get salaryAlert(): Locator {
    return this.page.getByRole('alert').filter({ hasText: /salary/i }).first();
  }

  async fillDetails(d: JobDraft) {
    await this.title.fill(d.title);
    await this.department.fill(d.department);
    // Max first: the min>max check only re-runs when Minimum changes (see N-SALSTALE).
    await this.maxSalary.fill(d.maxSalary);
    await this.minSalary.fill(d.minSalary);
    await this.location.fill(d.location);
    for (const c of ['Full Time', 'Remote', 'normal', '0-1 Years']) await this.choice(c).click();
    await this.editor.click();
    await this.page.keyboard.type(d.description);
  }

  /** Opens "Select Your Skills", types the query and returns the dialog. */
  async searchSkill(query: string): Promise<Locator> {
    await this.addSkill.click();
    const dialog = this.page.getByRole('dialog', { name: 'Select Your Skills' });
    await expect(dialog).toBeVisible();
    await dialog.getByRole('combobox').pressSequentially(query, { delay: 60 });
    await expect(this.skillOptions(dialog).first()).toBeVisible({ timeout: 60_000 });
    return dialog;
  }

  skillOptions(dialog: Locator): Locator {
    return dialog.getByRole('button').filter({ hasNotText: /^(Cancel|Confirm Selection|Close)$/ });
  }

  async openPreview(): Promise<Locator> {
    await this.preview.click();
    const dlg = this.page.getByRole('dialog', { name: 'Job preview' });
    await expect(dlg).toBeVisible();
    return dlg;
  }
}

/* ------------------------------ Search history ---------------------------- */
export class HrHistoryPage {
  readonly heading: Locator;
  readonly filter: Locator;
  readonly count: Locator;
  readonly pagination: Locator;

  constructor(private readonly page: Page) {
    this.heading = page.getByRole('heading', { level: 1, name: 'Histories' });
    this.filter = page.getByRole('textbox', { name: 'Search queries' });
    this.count = page.getByRole('heading', { level: 2, name: /^Previous Searches \(\d+\)$/ });
    this.pagination = page.getByRole('navigation', { name: 'pagination' });
  }

  async goto() {
    await this.page.goto('/search');
    await expect(this.heading).toBeVisible({ timeout: 60_000 });
  }

  tab(name: 'Previous Searches' | 'Viewed Profiles'): Locator {
    return this.page.getByRole('tab', { name });
  }

  /** Date stamps of the history entries on the current page ("Oct 30, 2026, 06:11 AM"). */
  get dates(): Locator {
    return this.page.getByRole('tabpanel').getByText(/^[A-Z][a-z]{2} \d{1,2}, \d{4}, \d{2}:\d{2} (AM|PM)$/);
  }

  /** Query text of the i-th history entry on the current page. */
  async itemQuery(i: number): Promise<string> {
    return this.dates.nth(i).evaluate((el) => {
      let e: HTMLElement | null = el as HTMLElement;
      while (e && !e.querySelector('p')) e = e.parentElement;
      return (e?.querySelector('p')?.textContent || '').trim();
    });
  }

  async openTab(name: 'Previous Searches' | 'Viewed Profiles') {
    await expect(async () => {
      await this.tab(name).click();
      await expect(this.tab(name)).toHaveAttribute('aria-selected', 'true', { timeout: 2_000 });
    }).toPass({ timeout: 30_000 });
  }
}

/* -------------------------------- Settings -------------------------------- */
export class HrSettingsPage {
  readonly heading: Locator;
  readonly name: Locator;
  readonly email: Locator;
  readonly changePassword: Locator;
  readonly orgName: Locator;
  readonly orgDescription: Locator;
  readonly orgWebsite: Locator;

  constructor(private readonly page: Page) {
    this.heading = page.getByRole('heading', { level: 1, name: 'Settings' });
    this.name = page.getByRole('textbox', { name: 'Enter name...' });
    this.email = page.getByRole('textbox', { name: 'Enter email...' });
    this.changePassword = page.getByRole('button', { name: 'Change Password' });
    this.orgName = page.getByRole('textbox', { name: 'Enter organization name...' });
    this.orgDescription = page.getByRole('textbox', { name: 'Enter company description...' });
    this.orgWebsite = page.getByRole('textbox', { name: 'Enter company website...' });
  }

  async goto(tab?: 'personal') {
    await this.page.goto(tab ? `/settings?tab=${tab}` : '/settings');
    await expect(this.heading).toBeVisible({ timeout: 60_000 });
  }

  tab(name: 'Personal Details' | 'About Organization'): Locator {
    return this.page.getByRole('tab', { name });
  }
}
