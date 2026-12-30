import { expect, Locator, Page } from '@playwright/test';

export class ProfilePage {
  readonly githubButton: Locator;
  readonly tabs: Locator;

  constructor(private readonly page: Page) {
    this.githubButton = page.getByRole('button', { name: 'Authenticate with GitHub' });
    this.tabs = page.getByRole('tablist');
  }

  async goto() {
    await this.page.goto('/profile');
    await expect(this.tabs).toBeVisible({ timeout: 60_000 });
  }

  tab(name: string): Locator {
    return this.page.getByRole('tab', { name, exact: true });
  }

  /**
   * Clicks "Authenticate with GitHub" and returns the github.com authorize URL
   * without ever loading GitHub (the navigation is intercepted and aborted).
   */
  async captureGithubAuthorizeUrl(): Promise<URL> {
    let captured: string | undefined;
    await this.page.context().route(/^https:\/\/github\.com\//, (route) => {
      captured ??= route.request().url();
      return route.abort();
    });
    await expect(this.githubButton).toBeVisible();
    await this.githubButton.click();
    await expect.poll(() => captured, { timeout: 30_000 }).toBeTruthy();
    return new URL(captured!);
  }
}
