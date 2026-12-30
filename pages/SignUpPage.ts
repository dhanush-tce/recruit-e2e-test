import { expect, Locator, Page } from '@playwright/test';

export class SignUpPage {
  readonly email: Locator;
  readonly password: Locator;
  readonly confirmPassword: Locator;
  readonly terms: Locator;
  readonly submit: Locator;

  constructor(private readonly page: Page) {
    this.email = page.getByTestId('signup-email');
    // Labels are not attached to the inputs (bug N-LABEL), so use test ids.
    this.password = page.getByTestId('signup-password');
    this.confirmPassword = page.getByTestId('signup-confirm-password');
    this.terms = page.locator('#signup-legal-acceptance');
    this.submit = page.getByTestId('signup-submit');
  }

  async goto() {
    await this.page.goto('/signup');
    await expect(this.email).toBeVisible({ timeout: 60_000 });
  }

  message(text: string | RegExp): Locator {
    return this.page.getByText(text).first();
  }
}
