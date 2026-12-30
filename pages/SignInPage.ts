import { expect, Locator, Page } from '@playwright/test';

export class SignInPage {
  readonly email: Locator;
  readonly password: Locator;
  readonly terms: Locator;
  readonly submit: Locator;
  readonly signUpLink: Locator;
  readonly forgotPassword: Locator;
  readonly version: Locator;

  constructor(private readonly page: Page) {
    this.email = page.getByTestId('signin-email');
    this.password = page.getByTestId('signin-password');
    this.terms = page.locator('#signin-legal-acceptance');
    this.submit = page.getByTestId('signin-submit');
    this.signUpLink = page.getByTestId('signin-link-signup');
    this.forgotPassword = page.getByTestId('signin-link-forgot-password');
    this.version = page.getByText(/v\d+\.\d+\.\d+/).first();
  }

  async goto() {
    // 'load' waits for every carousel image; the form is usable long before that.
    await this.page.goto('/signin', { waitUntil: 'domcontentloaded' });
    await expect(this.email).toBeVisible({ timeout: 60_000 });
  }

  async fill(email: string, password: string) {
    await this.email.fill(email);
    await this.password.fill(password);
    if (!(await this.terms.isChecked())) await this.terms.check();
  }

  /** Signs in and waits until the app leaves /signin. */
  async signIn(email: string, password: string) {
    await this.fill(email, password);
    await this.submit.click();
    await this.page.waitForURL((u) => !u.pathname.startsWith('/signin'), { timeout: 90_000 });
  }

  toast(text: string | RegExp): Locator {
    return this.page.locator('[data-sonner-toast]').filter({ hasText: text });
  }
}
