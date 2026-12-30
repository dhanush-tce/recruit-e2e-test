import { expect, Locator, Page } from '@playwright/test';

export class CandidateGigsPage {
  readonly heading: Locator;
  readonly openTab: Locator;
  readonly pastTab: Locator;
  readonly appliedTab: Locator;

  constructor(readonly page: Page) {
    this.heading = page.getByRole('heading', { level: 1, name: /^Gigs$/ });
    this.openTab = page.getByRole('button', { name: 'Open Gigs', exact: true });
    this.pastTab = page.getByRole('button', { name: 'Past Gigs', exact: true });
    this.appliedTab = page.getByRole('button', { name: 'Applied Gigs', exact: true });
  }

  async goto() {
    await this.page.goto('/gigs', { waitUntil: 'domcontentloaded' });
    await expect(this.heading).toBeVisible({ timeout: 60_000 });
  }

  card(title: string): Locator {
    return this.page.getByRole('main').getByText(title, { exact: false }).first();
  }
}

export class CandidateGigDetailPage {
  readonly title: Locator;
  readonly notFoundHeading: Locator;
  readonly gapAnalysisLink: Locator;

  constructor(readonly page: Page) {
    this.title = page.getByRole('heading', { level: 1 });
    this.notFoundHeading = page.getByRole('heading', { name: 'Gig Not Found' });
    this.gapAnalysisLink = page.getByRole('link', { name: /Check skill gap analysis/i });
  }

  async goto(gigId: string) {
    await this.page.goto(`/gigs/${gigId}`, { waitUntil: 'domcontentloaded' });
  }

  dialog(): Locator {
    return this.page.getByRole('dialog');
  }
}
