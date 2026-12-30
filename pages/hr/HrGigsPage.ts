import { expect, Locator, Page } from '@playwright/test';

export class HrGigsPage {
  readonly heading: Locator;
  readonly postGigButton: Locator;
  readonly searchInput: Locator;
  readonly sortSelect: Locator;

  constructor(readonly page: Page) {
    this.heading = page.getByRole('heading', { level: 1, name: /^Gigs$/ });
    this.postGigButton = page.getByRole('button', { name: /Post a gig/i });
    this.searchInput = page.getByRole('textbox', { name: 'Search gigs' });
    this.sortSelect = page.getByRole('combobox', { name: 'Sort gigs' });
  }

  async goto() {
    await this.page.goto('/gigs', { waitUntil: 'domcontentloaded' });
    await expect(this.heading).toBeVisible({ timeout: 60_000 });
  }

  tab(name: 'All' | 'Open' | 'Drafts' | 'In progress' | 'Delivered'): Locator {
    return this.page.getByRole('tab', { name: new RegExp(`^${name}\\b`) });
  }
}

export class HrGigProposalsPage {
  readonly searchInput: Locator;
  readonly selectAllCheckbox: Locator;
  readonly notFoundHeading: Locator;

  constructor(readonly page: Page) {
    this.searchInput = page.getByRole('textbox', { name: 'Search proposals' });
    this.selectAllCheckbox = page.getByRole('checkbox', { name: 'Select all proposals on this page' });
    this.notFoundHeading = page.getByRole('heading', { name: 'Gig Not Found' });
  }

  async goto(gigId: string) {
    await this.page.goto(`/gigs/${gigId}/proposals`, { waitUntil: 'domcontentloaded' });
  }

  tab(name: 'All' | 'New' | 'Accepted' | 'Rejected'): Locator {
    return this.page.getByRole('tab', { name: new RegExp(`^${name}\\b`) });
  }
}

export class AiListingBuilderPage {
  readonly heading: Locator;
  readonly answerInput: Locator;
  readonly sendButton: Locator;
  readonly previewButton: Locator;
  readonly saveButton: Locator;
  readonly startNewButton: Locator;

  constructor(readonly page: Page) {
    this.heading = page.getByRole('heading', { level: 1, name: 'Gig Creation' });
    this.answerInput = page.getByRole('textbox', { name: 'Your answer' });
    this.sendButton = page.getByRole('button', { name: 'Send', exact: true });
    this.previewButton = page.getByRole('button', { name: /^Preview$/ }).first();
    this.saveButton = page.getByRole('button', { name: /^(Save|Update) the gig$/ });
    this.startNewButton = page.getByRole('button', { name: /Start a new gig/i });
  }

  async goto(query = '') {
    await this.page.goto(`/job-creation/ai${query}`, { waitUntil: 'domcontentloaded' });
    await expect(this.heading).toBeVisible({ timeout: 60_000 });
  }
}
