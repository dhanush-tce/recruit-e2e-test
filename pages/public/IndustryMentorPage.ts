import { expect, Locator, Page } from '@playwright/test';

export class IndustryMentorPage {
  readonly coverHeading: Locator;
  readonly getStarted: Locator;
  readonly formHeading: Locator;
  readonly name: Locator;
  readonly designation: Locator;
  readonly otherSector: Locator;
  readonly company: Locator;
  readonly yearsExperience: Locator;
  readonly email: Locator;
  readonly phone: Locator;
  readonly linkedin: Locator;
  readonly mentoringYes: Locator;
  readonly mentoringNo: Locator;
  readonly expertise: Locator;
  readonly photoInput: Locator;
  readonly submit: Locator;

  constructor(readonly page: Page) {
    this.coverHeading = page.getByRole('heading', { level: 1, name: /Become an\s+Industry Mentor/i });
    this.getStarted = page.getByRole('button', { name: /Get Started/i });
    this.formHeading = page.getByRole('heading', { level: 2, name: 'Mentor Details' });
    this.name = page.locator('#mentor-name');
    this.designation = page.locator('#mentor-designation');
    this.otherSector = page.locator('#mentor-other-sector');
    this.company = page.locator('#mentor-company');
    this.yearsExperience = page.locator('#mentor-years');
    this.email = page.locator('#mentor-email');
    this.phone = page.locator('#mentor-phone');
    this.linkedin = page.locator('#mentor-linkedin');
    this.mentoringYes = page.locator('#mentoring-interest-yes');
    this.mentoringNo = page.locator('#mentoring-interest-no');
    this.expertise = page.locator('#mentor-expertise');
    this.photoInput = page.locator('#mentor-thumbnail');
    this.submit = page.getByRole('button', { name: /Submit Mentor Profile/i });
  }

  async goto(path = '/industry-mentors') {
    await this.page.goto(path, { waitUntil: 'domcontentloaded' });
    await expect(this.coverHeading).toBeVisible({ timeout: 60_000 });
  }

  async openForm() {
    await this.getStarted.click();
    await expect(this.formHeading).toBeVisible({ timeout: 30_000 });
  }

  async selectSector(sector: string) {
    const trigger = this.page.getByRole('combobox').first();
    await trigger.click();
    const search = this.page.getByPlaceholder(/search/i).last();
    if (await search.isVisible().catch(() => false)) {
      await search.fill(sector);
    }
    await this.page.getByRole('option', { name: sector, exact: true }).first().click();
  }
}
