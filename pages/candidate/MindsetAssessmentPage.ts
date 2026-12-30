import { expect, Locator, Page } from '@playwright/test';

/**
 * Page object for Student Mindset Assessments, SSMS flow, and Rank-Projects flow.
 * Uses canonical data-test-id values from docs/e2e-test-identifiers.md.
 */
export class MindsetAssessmentPage {
  readonly pageRoot: Locator;
  readonly grid: Locator;
  readonly cards: Locator;
  readonly eventsBanner: Locator;

  constructor(readonly page: Page) {
    this.pageRoot = page.getByTestId('mindset-assessments-page');
    this.grid = page.getByTestId('mindset-assessments-grid');
    this.cards = page.locator('[data-test-id^="mindset-assessment-card-"]');
    this.eventsBanner = page.getByTestId('events-assessment-banner');
  }

  async goto() {
    await this.page.goto('/assessments', { waitUntil: 'domcontentloaded' });
    await expect(this.pageRoot).toBeVisible({ timeout: 60_000 });
  }

  card(assessmentId: string): Locator {
    return this.page.getByTestId(`mindset-assessment-card-${assessmentId}`);
  }

  retryNote(assessmentId: string): Locator {
    return this.page.getByTestId(`mindset-assessment-retry-note-${assessmentId}`);
  }

  statusChip(assessmentId: string): Locator {
    return this.page.getByTestId(`mindset-assessment-status-${assessmentId}`);
  }

  actionButton(assessmentId: string): Locator {
    return this.page.getByTestId(`mindset-assessment-action-${assessmentId}`);
  }

  async openFlow(desiredType: 'ssms' | 'rank-projects'): Promise<URL | null> {
    await this.goto();
    const count = await this.cards.count();
    for (let i = 0; i < count; i++) {
      const card = this.cards.nth(i);
      const action = card.locator('[data-test-id^="mindset-assessment-action-"]');
      if (!(await action.isVisible()) || (await action.isDisabled())) continue;
      await action.scrollIntoViewIfNeeded();
      await action.click();
      await this.page.waitForURL(/\/(assessments\/[^/]+\/(ssms|rank-projects)|onboarding)$/, { timeout: 15_000 }).catch(() => {});
      const url = new URL(this.page.url());
      if (url.pathname.endsWith(`/${desiredType}`)) return url;
      await this.goto();
    }
    return null;
  }
}

export class SsmsFlowPage {
  readonly root: Locator;
  readonly fullscreenGate: Locator;
  readonly enterFullscreen: Locator;
  readonly leaveAssessment: Locator;
  readonly emptyState: Locator;
  readonly submittedState: Locator;
  readonly prevButton: Locator;
  readonly nextButton: Locator;
  readonly submitButton: Locator;

  constructor(readonly page: Page) {
    this.root = page.getByTestId('mindset-ssms-flow');
    this.fullscreenGate = page.getByTestId('mindset-ssms-fullscreen-gate');
    this.enterFullscreen = page.getByTestId('mindset-ssms-enter-fullscreen');
    this.leaveAssessment = page.getByTestId('mindset-ssms-leave-assessment');
    this.emptyState = page.getByTestId('mindset-ssms-empty-state');
    this.submittedState = page.getByTestId('mindset-ssms-submitted-state');
    this.prevButton = page.getByTestId('mindset-ssms-prev');
    this.nextButton = page.getByTestId('mindset-ssms-next');
    this.submitButton = page.getByTestId('mindset-ssms-submit');
  }

  async fillVisibleQuestion() {
    const question = this.page
      .locator(
        '[data-test-id^="mindset-ssms-question-"]:not([data-test-id*="title-"]):not([data-test-id*="answer-group-"]):not([data-test-id*="answer-option-"]):not([data-test-id*="evidence-"]):not([data-test-id*="reflection-"])',
      )
      .first();
    await expect(question).toBeVisible({ timeout: 15_000 });

    const option = question.locator('[data-test-id^="mindset-ssms-answer-option-"]').first();
    await expect(option).toBeVisible();
    await option.click();

    const evidenceItems = question.locator(
      '[data-test-id^="mindset-ssms-evidence-"]:not([data-test-id*="thoughts-"])',
    );
    if ((await evidenceItems.count()) > 0) {
      await evidenceItems.first().click();
      const thoughts = question.locator('[data-test-id^="mindset-ssms-evidence-thoughts-"]').first();
      await expect(thoughts).toBeVisible({ timeout: 10_000 });
      await thoughts.fill('This evidence directly supports the selected option.');
    }

    const reflection = question.locator('[data-test-id^="mindset-ssms-reflection-"]').first();
    await expect(reflection).toBeVisible();
    await reflection.fill('Reflection for the selected mindset answer.');
  }
}

export class RankProjectFlowPage {
  readonly root: Locator;
  readonly rankList: Locator;
  readonly assessmentStep: Locator;
  readonly summaryStep: Locator;
  readonly backButton: Locator;
  readonly nextButton: Locator;
  readonly doneButton: Locator;

  constructor(readonly page: Page) {
    this.root = page.getByTestId('mindset-rank-project-flow');
    this.rankList = page.getByTestId('mindset-rank-project-rank-list');
    this.assessmentStep = page.getByTestId('mindset-rank-project-assessment-step');
    this.summaryStep = page.getByTestId('mindset-rank-project-step-summary');
    this.backButton = page.getByTestId('mindset-rank-project-back');
    this.nextButton = page.getByTestId('mindset-rank-project-next');
    this.doneButton = page.getByTestId('mindset-rank-project-done');
  }

  async selectProjects(count = 3) {
    const rows = this.page.locator('[data-test-id^="mindset-rank-project-select-item-"]');
    await expect(rows.first()).toBeVisible({ timeout: 15_000 });
    expect(await rows.count()).toBeGreaterThanOrEqual(count);
    for (let i = 0; i < count; i++) {
      const row = rows.nth(i);
      await row.scrollIntoViewIfNeeded();
      await row.getByRole('checkbox').click();
    }
  }

  async reorderFirstToThird() {
    const items = this.page.locator('[data-test-id^="mindset-rank-project-rank-item-"]');
    await expect(items.first()).toBeVisible({ timeout: 15_000 });
    const firstLabel = await items.nth(0).innerText();
    await items.nth(0).scrollIntoViewIfNeeded();
    await items.nth(2).scrollIntoViewIfNeeded();
    await items.nth(0).dragTo(items.nth(2));
    await expect(items.nth(0)).not.toContainText(firstLabel);
  }

  async fillVisibleProjectQuestions() {
    await expect(this.assessmentStep).toBeVisible({ timeout: 15_000 });
    const questionCards = this.assessmentStep.locator(
      '[data-test-id^="mindset-rank-project-question-"]:not([data-test-id*="input-"]):not([data-test-id*="option-"])',
    );
    const count = await questionCards.count();
    for (let i = 0; i < count; i++) {
      const card = questionCards.nth(i);
      const optionLabels = card.locator('[data-test-id^="mindset-rank-project-question-option-"]');
      if ((await optionLabels.count()) > 0) {
        await optionLabels.first().click();
        continue;
      }
      const inputs = card.locator('[data-test-id^="mindset-rank-project-question-input-"]');
      const inputCount = await inputs.count();
      for (let j = 0; j < inputCount; j++) {
        const input = inputs.nth(j);
        const tag = ((await input.evaluate((el) => el.tagName)) || '').toLowerCase();
        if (tag === 'textarea') {
          await input.fill('Detailed project assessment answer.');
          continue;
        }
        if (tag === 'input') {
          const type = (await input.getAttribute('type')) || 'text';
          const mode = (await input.getAttribute('inputmode')) || '';
          const ph = (await input.getAttribute('placeholder')) || '';
          const numeric = type === 'number' || mode === 'numeric' || mode === 'decimal' || /amount/i.test(ph);
          await input.fill(numeric ? '1' : 'Project answer');
          continue;
        }
        await input.click();
        const options = this.page.getByRole('option');
        if (await options.count()) await options.first().click();
      }
    }
  }
}
