import { test, expect } from '../../fixtures/test';
import { EventsSection, OnboardingPage } from '../../pages/candidate/OnboardingPage';
import { todayISO } from '../../utils/data';
import { knownBug, regression } from '../../utils/tags';

test.describe('Onboarding events (self-added)', () => {
  test('Add Event form has the required fields and Add disabled when empty', regression, async ({ page }) => {
    const ob = new OnboardingPage(page);
    const ev = new EventsSection(ob);
    await ob.goto('events');
    await ev.openAdd();
    await expect(ob.main.getByRole('textbox', { name: 'e.g., Google Developer Group' })).toBeVisible();
    await expect(ob.main.getByRole('combobox').filter({ hasText: 'Select category' })).toBeVisible();
    await expect(ev.attendedOn).toHaveValue(todayISO());
    await expect(ob.main.getByRole('button', { name: 'Add Event' })).toBeDisabled();
    await ob.main.getByRole('button', { name: 'Cancel' }).click();
  });

  test.fail(
    'attended-on date cannot be in the future',
    knownBug('Bug 6', 'Self-added events accept future dates'),
    async ({ page }) => {
      const ob = new OnboardingPage(page);
      const ev = new EventsSection(ob);
      await ob.goto('events');
      await ev.openAdd();
      const max = await ev.attendedOn.getAttribute('max');
      expect(max, 'date input should have max=today').toBeTruthy();
      expect(max! <= todayISO()).toBe(true);
    },
  );

  test.fail(
    'future-dated self-added events are not shown as VERIFIED',
    knownBug('Bug 6', 'Self-added event dated in the future shows a VERIFIED badge'),
    async ({ page }) => {
      const ob = new OnboardingPage(page);
      await ob.goto('events');
      const cards = await new EventsSection(ob).cards();
      const future = cards.filter((c) => new Date(c.attendedOn).getTime() > Date.now());
      test.skip(future.length === 0, 'account has no future-dated self-added event to check');
      expect(future.filter((c) => c.verified).map((c) => `${c.title} (${c.attendedOn})`)).toEqual([]);
    },
  );
});
