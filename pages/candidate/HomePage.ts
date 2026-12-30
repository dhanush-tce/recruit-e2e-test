import { expect, Locator, Page } from '@playwright/test';

export class HomePage {
  readonly welcome: Locator;
  readonly stats: Locator;
  readonly recommendedJobs: Locator;

  constructor(private readonly page: Page) {
    this.welcome = page.getByRole('heading', { level: 1, name: /^Welcome back/ });
    this.stats = page.getByRole('main').getByText(/^(HR Profile Views|Job Matches|Applications|Upcoming Interviews)$/);
    this.recommendedJobs = page.getByRole('heading', { name: 'Recommended Jobs for You' });
  }

  async goto() {
    await this.page.goto('/');
    await expect(this.welcome).toBeVisible({ timeout: 60_000 });
  }

  /** The name the page greets the user with, e.g. "QA Tester". */
  async greetedName(): Promise<string> {
    const text = (await this.welcome.innerText()).trim();
    return text.replace(/^Welcome back,\s*/, '').replace(/!$/, '').trim();
  }
}
