import { expect, Locator, Page } from '@playwright/test';

export type JobCardInfo = { title: string; ctc: string; text: string };

export class MyJobsPage {
  readonly heading: Locator;
  readonly search: Locator;
  readonly cards: Locator;

  constructor(private readonly page: Page) {
    this.heading = page.getByRole('heading', { level: 1, name: 'Jobs' });
    this.search = page.getByRole('textbox', { name: /Search by job title/ });
    this.cards = page.getByRole('main').getByRole('heading', { level: 3 });
  }

  tab(name: 'Active Jobs' | 'Past Jobs' | 'Applied Jobs'): Locator {
    return this.page.getByRole('button', { name: new RegExp(`^${name} \\d+$`) });
  }

  async tabCount(name: 'Active Jobs' | 'Past Jobs' | 'Applied Jobs'): Promise<number> {
    const t = (await this.tab(name).innerText()).replace(/\s+/g, ' ');
    return Number(t.match(/(\d+)\s*$/)?.[1] ?? NaN);
  }

  async goto() {
    await this.page.goto('/my-jobs');
    await expect(this.heading).toBeVisible({ timeout: 60_000 });
  }

  /** Waits for the first job card; returns elapsed ms since `startedAt`. */
  async waitForCards(startedAt = Date.now(), timeout = 60_000): Promise<number> {
    await expect(this.cards.first()).toBeVisible({ timeout });
    return Date.now() - startedAt;
  }

  /** Card text for a job title, including "CTC ... INR". */
  async cardInfo(index = 0): Promise<JobCardInfo> {
    const heading = this.cards.nth(index);
    const title = (await heading.innerText()).trim();
    const text = await heading.evaluate((h) => {
      let el: HTMLElement | null = h as HTMLElement;
      while (el && !/CTC/.test(el.textContent || '')) el = el.parentElement;
      return (el?.textContent || '').replace(/\s+/g, ' ');
    });
    const ctc = text.match(/CTC\s*(.+?)\s*Experience Level/)?.[1]?.trim() ?? '';
    return { title, ctc, text };
  }
}

export class JobDetailPage {
  readonly title: Locator;
  readonly gapAnalysisLink: Locator;
  readonly applyButton: Locator;

  constructor(private readonly page: Page) {
    this.title = page.getByRole('heading', { level: 1 });
    this.gapAnalysisLink = page.getByRole('link', { name: /Check Your Skill Gap/ });
    this.applyButton = page.getByRole('button', { name: /^(Easy )?Apply( Now)?$/i });
  }

  /** Value paragraph following a level-2 heading such as "CTC" or "Job Type". */
  async field(name: 'CTC' | 'Job Type' | 'Deadline'): Promise<string> {
    const h = this.page.getByRole('heading', { level: 2, name, exact: true });
    await expect(h).toBeVisible();
    return (await h.locator('xpath=following-sibling::*[1]').innerText()).trim();
  }
}

export class GapAnalysisPage {
  readonly heading: Locator;
  readonly easyApply: Locator;

  constructor(private readonly page: Page) {
    this.heading = page.getByRole('heading', { level: 1, name: 'Understanding Gap Analysis' });
    this.easyApply = page.getByRole('button', { name: 'Easy Apply' });
  }

  async goto(jobId: string) {
    await this.page.goto(`/jobs/${jobId}/gap-analysis`);
    await expect(this.heading).toBeVisible({ timeout: 90_000 });
  }

  tab(name: 'Toolset' | 'Skillset' | 'Mindset'): Locator {
    return this.page.getByRole('tab', { name });
  }
}
