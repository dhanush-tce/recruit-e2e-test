import { expect, Locator, Page } from '@playwright/test';

export class PublicJobsPage {
  readonly heading: Locator;
  readonly signInButton: Locator;
  readonly signUpButton: Locator;
  readonly searchInput: Locator;

  constructor(readonly page: Page) {
    this.heading = page.getByRole('heading', { level: 1, name: /^Jobs$/ });
    this.signInButton = page.getByRole('banner').getByRole('button', { name: 'Sign in', exact: true });
    this.signUpButton = page.getByRole('banner').getByRole('button', { name: 'Sign up', exact: true });
    this.searchInput = page.getByRole('textbox', { name: /search/i }).first();
  }

  async goto() {
    await this.page.goto('/jobs', { waitUntil: 'domcontentloaded' });
    await expect(this.heading).toBeVisible({ timeout: 60_000 });
  }

  tab(name: 'Active Jobs' | 'Past Jobs' | 'Applied Jobs'): Locator {
    return this.page.getByRole('button', { name: new RegExp(`^${name}`) }).first();
  }

  sidebarLink(href: string): Locator {
    return this.page.locator(`a[href="${href}"]:visible`).first();
  }

  authDialog(): Locator {
    return this.page.getByRole('dialog');
  }
}

export class PublicJobDetailPage {
  readonly breadcrumb: Locator;
  readonly notFoundHeading: Locator;
  readonly loadFailedHeading: Locator;
  readonly tryAgainButton: Locator;

  constructor(readonly page: Page) {
    this.breadcrumb = page.getByRole('navigation', { name: 'breadcrumb' });
    this.notFoundHeading = page.getByRole('heading', { name: 'Job Not Found' });
    this.loadFailedHeading = page.getByRole('heading', { name: 'Could not load this job' });
    this.tryAgainButton = page.getByRole('button', { name: 'Try again' });
  }

  async goto(jobId: string) {
    await this.page.goto(`/jobs/${jobId}`, { waitUntil: 'domcontentloaded' });
  }

  authDialog(): Locator {
    return this.page.getByRole('dialog');
  }
}
