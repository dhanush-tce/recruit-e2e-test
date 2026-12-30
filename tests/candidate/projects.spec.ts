import { test, expect } from '../../fixtures/test';
import { OnboardingPage, ProjectsSection } from '../../pages/candidate/OnboardingPage';
import { e2eName, testFiles } from '../../utils/data';
import { env } from '../../utils/env';
import { knownBug, regression } from '../../utils/tags';

/**
 * Projects cannot be deleted in the UI, so by default every project write is
 * intercepted and aborted: the tests check what the client WOULD send.
 * Set E2E_ALLOW_UNDELETABLE=1 to run the real-publish test.
 */
const PROJECT_WRITE = /\/projects(\?|\/|$)/;

async function blockProjectWrites(page: import('@playwright/test').Page) {
  const calls: string[] = [];
  await page.route(`${env.apiUrl}/**`, (route) => {
    const req = route.request();
    if (req.method() !== 'GET' && PROJECT_WRITE.test(req.url())) {
      calls.push(`${req.method()} ${req.url()}`);
      return route.abort();
    }
    return route.continue();
  });
  return calls;
}

test.describe('Projects', () => {
  test('create form validates sectors and domains', regression, async ({ page }) => {
    const calls = await blockProjectWrites(page);
    const ob = new OnboardingPage(page);
    const pr = new ProjectsSection(ob);
    await ob.goto('projects');
    await pr.openCreate();
    await pr.uploadCover(testFiles.image);
    await ob.main.getByRole('textbox', { name: 'Enter your project title...' }).fill(e2eName('project'));
    await pr.publish.click();
    await expect(ob.main.getByText('At least one sector is required')).toBeVisible();
    await expect(ob.main.getByText('At least one domain is required')).toBeVisible();
    expect(calls).toHaveLength(0);
  });

  test.fail(
    'publishing with empty step Content is blocked by validation',
    knownBug('Bug 10', 'Project publishes with empty Introduction/Tools Content'),
    async ({ page }) => {
      const calls = await blockProjectWrites(page);
      const ob = new OnboardingPage(page);
      const pr = new ProjectsSection(ob);
      await ob.goto('projects');
      await pr.openCreate();
      await pr.fillMinimum(e2eName('empty content'), testFiles.image);
      await pr.publish.click();
      await page.waitForTimeout(4_000);
      expect(calls, 'publish request was sent with empty Content').toHaveLength(0);
      await expect(ob.main.getByText(/content.*required|add content/i).first()).toBeVisible({ timeout: 5_000 });
    },
  );

  test.fail(
    'one Publish click creates exactly one project',
    knownBug('N-DUP', 'One Publish click created two identical projects (and projects cannot be deleted)'),
    async ({ page }) => {
      test.skip(!env.allowUndeletable, 'creates an undeletable project - set E2E_ALLOW_UNDELETABLE=1 to run');
      const ob = new OnboardingPage(page);
      const pr = new ProjectsSection(ob);
      const title = e2eName('publish once');
      await ob.goto('projects');
      await pr.openCreate();
      await pr.fillMinimum(title, testFiles.image);
      for (const editor of await ob.main.locator('[contenteditable="true"]').all()) {
        await editor.click();
        await page.keyboard.type('E2E content');
      }
      await pr.publish.click();
      await ob.goto('projects');
      await expect(ob.main.getByRole('heading', { level: 3, name: title })).toHaveCount(1);
    },
  );

  test('project list and search are shown', regression, async ({ page }) => {
    const ob = new OnboardingPage(page);
    await ob.goto('projects');
    await expect(ob.main.getByRole('textbox', { name: 'Search projects...' })).toBeVisible();
    await expect(ob.main.getByRole('button', { name: 'Add New Project' })).toBeVisible();
  });
});
