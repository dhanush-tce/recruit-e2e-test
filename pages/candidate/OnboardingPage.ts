import { expect, Locator, Page } from '@playwright/test';

export type OnboardingTab =
  | 'personal-info'
  | 'career-aspiration'
  | 'portfolio'
  | 'projects'
  | 'awards'
  | 'experience'
  | 'events'
  | 'marks-card';

export const ONBOARDING_STEPS: Array<{ tab: OnboardingTab; title: string }> = [
  { tab: 'personal-info', title: 'Personal Info' },
  { tab: 'career-aspiration', title: 'Career Aspiration' },
  { tab: 'portfolio', title: 'Portfolio' },
  { tab: 'projects', title: 'Projects' },
  { tab: 'awards', title: 'Awards' },
  { tab: 'experience', title: 'Experience' },
  { tab: 'events', title: 'Events' },
  { tab: 'marks-card', title: 'Marks Card' },
];

export class OnboardingPage {
  readonly main: Locator;
  readonly stepLabel: Locator;
  readonly next: Locator;
  readonly previous: Locator;

  constructor(readonly page: Page) {
    this.main = page.getByRole('main');
    this.stepLabel = page.getByText(/^Step \d+ of \d+$/);
    this.next = this.main.getByRole('button', { name: 'Next', exact: true });
    this.previous = this.main.getByRole('button', { name: 'Previous', exact: true });
  }

  async goto(tab: OnboardingTab) {
    await this.page.goto(`/onboarding?tab=${tab}`);
    await expect(this.stepLabel).toBeVisible({ timeout: 60_000 });
  }

  stepHeading(title: string): Locator {
    return this.main.getByRole('heading', { level: 2, name: title, exact: true });
  }

  /** Step buttons carry a count prefix, e.g. "2 Portfolio". */
  stepButton(title: string): Locator {
    return this.main.getByRole('button', { name: new RegExp(`^(\\d+ )?${title}$`) });
  }

  /**
   * Deepest element inside main that contains `inner` and an icon button of the
   * given lucide class. `inner` must be page-relative (not chained off main).
   */
  cardWith(inner: Locator, iconClass: string): Locator {
    return this.main
      .locator('div')
      .filter({ has: inner })
      .filter({ has: this.page.locator(`svg.${iconClass}`) })
      .last();
  }
}

/* ---------------------------- Personal info ----------------------------- */
export class PersonalInfoSection {
  readonly editProfile: Locator;
  readonly cancel: Locator;
  readonly name: Locator;
  readonly phone: Locator;
  readonly admissionYear: Locator;
  readonly graduationYear: Locator;

  constructor(private readonly ob: OnboardingPage) {
    const m = ob.main;
    this.editProfile = m.getByRole('button', { name: 'Edit Profile' });
    this.cancel = m.getByRole('button', { name: 'Cancel' });
    this.name = m.getByRole('textbox', { name: 'Enter name' });
    this.phone = m.getByRole('textbox', { name: 'Enter phone number' });
    this.admissionYear = m.getByRole('spinbutton', { name: 'Enter admission year' });
    this.graduationYear = m.getByRole('spinbutton', { name: 'Enter expected graduation year' });
  }
}

/* ------------------------------- Portfolio ------------------------------ */
export class PortfolioSection {
  constructor(private readonly ob: OnboardingPage) {}

  link(text: string | RegExp): Locator {
    return this.ob.main.getByRole('link', { name: text });
  }

  /** Remove links left behind by earlier (failed) runs. */
  async deleteLeftovers(prefix = /^Other\s+E2E \d{8}-\d{4} /) {
    for (let i = 0; i < 10 && (await this.link(prefix).count()) > 0; i++) {
      const name = (await this.link(prefix).first().innerText()).split('\n').map((s) => s.trim()).filter(Boolean).pop()!;
      await this.delete(name);
    }
  }

  async add(platform: string, username: string, url: string) {
    const page = this.ob.page;
    await this.ob.main.getByRole('button', { name: 'Add Portfolio' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('combobox').click();
    await page.getByRole('option', { name: platform, exact: true }).click();
    await dialog.getByRole('textbox', { name: /your_username/ }).fill(username);
    await dialog.getByRole('textbox', { name: 'https://your_portfolio_url' }).fill(url);
    await dialog.getByRole('button', { name: 'Add Portfolio' }).click();
    await expect(dialog).toBeHidden();
  }

  async delete(username: string | RegExp) {
    const page = this.ob.page;
    const card = this.ob.cardWith(page.getByRole('link', { name: username }), 'lucide-square-pen');
    await card.locator('button:has(svg.lucide-square-pen)').first().click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: 'Delete portfolio' }).click();
    await dialog.getByRole('button', { name: 'Are you sure?' }).click();
    await expect(dialog).toBeHidden();
  }
}

/* ------------------------------- Experience ----------------------------- */
export type ExperienceInput = {
  title: string;
  company: string;
  type: string;
  start: string; // yyyy-mm-dd
  end: string;
  description: string;
  skill: string;
};

export class ExperienceSection {
  constructor(private readonly ob: OnboardingPage) {}

  heading(title: string): Locator {
    return this.ob.main.getByRole('heading', { level: 3, name: title });
  }

  card(title: string): Locator {
    return this.ob.cardWith(this.ob.page.getByRole('heading', { level: 3, name: title }), 'lucide-trash-2');
  }

  /** Remove experience entries left behind by earlier (failed) runs. */
  async deleteLeftovers(prefix = /^E2E \d{8}-\d{4} /) {
    const h = this.ob.main.getByRole('heading', { level: 3, name: prefix });
    for (let i = 0; i < 10 && (await h.count()) > 0; i++) {
      await this.delete((await h.first().innerText()).trim());
      await this.ob.goto('experience');
    }
  }

  async openAddForm() {
    await this.ob.main.getByRole('button', { name: 'Add Experience' }).click();
    await expect(this.ob.main.getByRole('heading', { name: 'Add Work Experience' })).toBeVisible();
  }

  /** Opens the skill picker, types a query and returns the dialog. */
  async searchSkill(query: string): Promise<Locator> {
    const page = this.ob.page;
    await this.ob.main.getByRole('button', { name: 'Add Skill' }).click();
    const dialog = page.getByRole('dialog', { name: 'Select Your Skills' });
    await dialog.getByRole('combobox').pressSequentially(query, { delay: 50 });
    return dialog;
  }

  async add(e: ExperienceInput) {
    const m = this.ob.main;
    const page = this.ob.page;
    await this.openAddForm();
    await m.getByRole('textbox', { name: 'e.g. Software Engineer' }).fill(e.title);
    await m.getByRole('textbox', { name: 'e.g. Google' }).fill(e.company);
    await m.getByRole('combobox').filter({ hasText: 'Select type' }).click();
    await page.getByRole('option', { name: e.type, exact: true }).click();
    await m.locator('input[name="start_date"]').fill(e.start);
    await m.locator('input[name="end_date"]').fill(e.end);
    await m.getByRole('textbox', { name: /Describe your responsibilities/ }).fill(e.description);
    const dialog = await this.searchSkill(e.skill);
    await dialog.getByRole('button', { name: e.skill, exact: true }).first().click();
    await dialog.getByRole('button', { name: 'Confirm Selection' }).click();
    await m.getByRole('button', { name: 'Save Experience' }).click();
    await expect(this.heading(e.title)).toBeVisible();
  }

  async delete(title: string) {
    const page = this.ob.page;
    await this.card(title).locator('button:has(svg.lucide-trash-2)').first().click();
    const dialog = page.getByRole('dialog', { name: 'Delete Experience' });
    await dialog.getByRole('button', { name: 'Delete Experience' }).click();
    await expect(this.heading(title)).toHaveCount(0);
  }
}

/* -------------------------------- Projects ------------------------------ */
export class ProjectsSection {
  constructor(private readonly ob: OnboardingPage) {}

  async openCreate() {
    await this.ob.main.getByRole('button', { name: 'Add New Project' }).click();
    await expect(this.ob.main.getByRole('heading', { name: 'Create Project' })).toBeVisible();
  }

  async uploadCover(file: string) {
    const page = this.ob.page;
    await page.locator('input[type="file"][accept="image/*"]').first().setInputFiles(file);
    await page.getByRole('button', { name: 'Save Changes' }).click();
  }

  /** Sectors/Domains are multi-select popovers made of checkboxes. */
  async pickFirst(comboText: 'Sectors' | 'Domains') {
    const page = this.ob.page;
    await this.ob.main.getByRole('combobox').filter({ hasText: comboText }).click();
    await page.getByRole('dialog').last().getByRole('checkbox').first().click();
    await page.keyboard.press('Escape');
  }

  async fillMinimum(title: string, cover: string) {
    await this.uploadCover(cover);
    await this.ob.main.getByRole('textbox', { name: 'Enter your project title...' }).fill(title);
    await this.pickFirst('Sectors');
    await this.pickFirst('Domains');
  }

  get publish(): Locator {
    return this.ob.main.getByRole('button', { name: 'Publish Project' });
  }
}

/* --------------------------------- Awards ------------------------------- */
export class AwardsSection {
  constructor(private readonly ob: OnboardingPage) {}

  async openAdd(): Promise<Locator> {
    await this.ob.main.getByRole('button', { name: /^Add (Your First )?Award$|^Add Award/ }).first().click();
    const dialog = this.ob.page.getByRole('dialog').filter({ hasText: 'Add New Award' });
    await expect(dialog).toBeVisible();
    return dialog;
  }
}

/* --------------------------------- Events ------------------------------- */
export type EventCardInfo = { title: string; attendedOn: string; verified: boolean };

export class EventsSection {
  constructor(private readonly ob: OnboardingPage) {}

  async cards(): Promise<EventCardInfo[]> {
    await expect(this.ob.main.getByRole('button', { name: 'Add Event' })).toBeVisible();
    // Cards load after the button; an account may legitimately have none.
    await this.ob.main.getByText(/^Attended on /).first().waitFor({ timeout: 20_000 }).catch(() => {});
    return this.ob.main.evaluate((main) => {
      const out: { title: string; attendedOn: string; verified: boolean }[] = [];
      const ps = Array.from(main.querySelectorAll('p')).filter((p) => /^Attended on /.test(p.textContent || ''));
      for (const p of ps) {
        // Climb to the largest ancestor that still contains only this card
        // (the VERIFIED badge sits in the image header, outside the text block).
        const count = (el: Element) =>
          Array.from(el.querySelectorAll('p')).filter((x) => /^Attended on /.test(x.textContent || '')).length;
        let card: HTMLElement = p.parentElement!;
        while (card.parentElement && card.parentElement !== main && count(card.parentElement) === 1) {
          card = card.parentElement;
        }
        const h3 = card?.querySelector('h3');
        out.push({
          title: h3?.textContent?.trim() || '',
          attendedOn: (p.textContent || '').replace('Attended on ', '').trim(),
          verified: /VERIFIED/.test(card?.textContent || ''),
        });
      }
      return out;
    });
  }

  async openAdd() {
    await this.ob.main.getByRole('button', { name: 'Add Event' }).click();
    await expect(this.ob.main.getByRole('heading', { name: 'Add New Event' })).toBeVisible();
  }

  get attendedOn(): Locator {
    return this.ob.main.locator('input[name="attended_on"]');
  }
}
