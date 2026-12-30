import { expect, Locator, Page } from '@playwright/test';

export class EventsPage {
  readonly heading: Locator;
  readonly search: Locator;

  constructor(private readonly page: Page) {
    this.heading = page.getByRole('heading', { level: 1, name: 'Events' });
    this.search = page.getByRole('textbox', { name: /Search by event name/ });
  }

  async goto() {
    await this.page.goto('/events');
    await expect(this.heading).toBeVisible({ timeout: 60_000 });
  }

  filter(name: 'All' | 'Upcoming' | 'Completed'): Locator {
    return this.page.getByRole('button', { name, exact: true });
  }

  get detailsButtons(): Locator {
    return this.page.getByRole('main').getByRole('button', { name: 'Details', exact: true });
  }
}
