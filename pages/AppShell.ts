import { expect, Locator, Page } from '@playwright/test';

/** Header + side navigation shared by candidate and HR UIs. */
export class AppShell {
  readonly banner: Locator;
  readonly userMenuButton: Locator;
  readonly footerVersion: Locator;

  constructor(private readonly page: Page) {
    this.banner = page.getByRole('banner');
    // The avatar button is the last button in the banner ("Q qa.test..." for candidates).
    this.userMenuButton = this.banner.getByRole('button').last();
    this.footerVersion = page.getByText(/v\d+\.\d+\.\d+/).first();
  }

  async openUserMenu(): Promise<Locator> {
    await this.userMenuButton.click();
    const menu = this.page.getByRole('menu');
    await expect(menu).toBeVisible();
    return menu;
  }

  /** True on phone-sized viewports, where the header collapses into a drawer. */
  isMobile(): boolean {
    return (this.page.viewportSize()?.width ?? 1440) < 768;
  }

  async logout() {
    if (this.isMobile()) {
      // Mobile header: the drawer has a plain "Logout" button instead of a menu.
      const direct = this.page.getByRole('button', { name: /^log ?out$/i }).filter({ visible: true }).first();
      await expect(async () => {
        if (!(await direct.isVisible())) {
          // The hamburger is the last visible button in the mobile header.
          await this.banner.getByRole('button').filter({ visible: true }).last().click();
        }
        await expect(direct).toBeVisible({ timeout: 2_000 });
      }).toPass({ timeout: 30_000 });
      await direct.click();
    } else {
      const menu = await this.openUserMenu();
      await menu.getByRole('menuitem', { name: /log ?out/i }).click();
    }
    // HR asks for confirmation; candidates may not.
    const confirm = this.page
      .getByRole('alertdialog')
      .or(this.page.getByRole('dialog'))
      .getByRole('button', { name: /log ?out|confirm|yes/i });
    if (await confirm.first().isVisible({ timeout: 5_000 }).catch(() => false)) {
      await confirm.first().click();
    }
    await this.page.waitForURL(/\/signin/, { timeout: 60_000 });
  }

  /** Wait for the SPA to finish its initial auth bootstrap. */
  async waitForApp() {
    await expect(this.banner).toBeVisible({ timeout: 60_000 });
  }
}
