import * as fs from 'fs';
import * as path from 'path';
import { Browser, BrowserContext, Page, TestInfo } from '@playwright/test';
import { freshStorageState, tokenSecondsLeft } from '../utils/auth';
import { env, hasCreds, Role, storagePath } from '../utils/env';

export type Actor = {
  context: BrowserContext;
  page: Page;
  close: () => Promise<void>;
};

/**
 * Multi-actor helper for cross-role E2E journeys (e.g., HR + Candidate + Visitor).
 * Each actor receives an isolated BrowserContext with fresh storageState.
 */
export async function openActor(browser: Browser, testInfo: TestInfo, role?: Role): Promise<Actor> {
  if (role && !hasCreds(role)) {
    testInfo.skip(true, `${role.toUpperCase()} credentials are not set`);
  }
  const use = testInfo.project.use;
  const storageState = role ? await freshStorageState(role, testInfo.parallelIndex) : undefined;
  const context = await browser.newContext({
    baseURL: use.baseURL ?? env.baseUrl,
    viewport: use.viewport ?? { width: 1440, height: 900 },
    storageState,
  });
  const page = await context.newPage();
  let closed = false;

  return {
    context,
    page,
    close: async () => {
      if (closed) return;
      closed = true;
      const shot = await page.screenshot().catch(() => undefined);
      if (shot) {
        await testInfo.attach(`last-view-${role ?? 'visitor'}`, { body: shot, contentType: 'image/png' });
      }
      if (role) {
        await persistRotatedSession(context, role).catch(() => {});
      }
      await context.close();
    },
  };
}

export async function snap(page: Page, testInfo: TestInfo, name: string) {
  const dir = path.join('test-results', 'journey-screenshots');
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `${name}.png`);
  const body = await page.screenshot({ path: file });
  await testInfo.attach(name, { body, contentType: 'image/png' });
}

async function persistRotatedSession(context: BrowserContext, role: Role) {
  const file = storagePath(role);
  const tmp = `${file}.tmp`;
  await context.storageState({ path: tmp });
  if (tokenSecondsLeft(tmp) > 60) fs.renameSync(tmp, file);
  else fs.rmSync(tmp, { force: true });
}
