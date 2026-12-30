import { test, expect } from '../../fixtures/test';
import { apiSignInToFile, EMPTY_STATE } from '../../utils/auth';
import { env } from '../../utils/env';
import { regression } from '../../utils/tags';

/**
 * Session behaviour. Each test uses its own browser context so it cannot
 * break the shared candidate session used by the rest of the suite.
 */
test.describe('Candidate - session expiry and refresh', () => {
  test('no session: protected route redirects to /signin with a redirect param', regression, async ({ browser }) => {
    const ctx = await browser.newContext({ storageState: EMPTY_STATE as any });
    const page = await ctx.newPage();
    await page.goto('/my-jobs');
    await expect(page).toHaveURL(/\/signin\?redirect=%2Fmy-jobs/, { timeout: 60_000 });
    await ctx.close();
  });

  test('invalid access token and no refresh cookie: sent to /signin (no blank page)', regression, async ({ browser }) => {
    const ctx = await browser.newContext({
      storageState: {
        cookies: [],
        origins: [{ origin: env.baseUrl, localStorage: [{ name: 'access_token', value: 'e2e.invalid.token' }, { name: 'user_role', value: 'student' }] }],
      } as any,
    });
    const page = await ctx.newPage();
    await page.goto('/profile');
    await expect(page).toHaveURL(/\/signin/, { timeout: 60_000 });
    await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible();
    await ctx.close();
  });

  test('expired/invalid access token with a valid refresh cookie: the app refreshes and stays signed in', regression, async ({ browser }, testInfo) => {
    // Staging keeps one session per account: a parallel sign-in can supersede ours. Retry a few times.
    const outcomes: string[] = [];
    for (let attempt = 0; attempt < 3; attempt++) {
      const file = testInfo.outputPath(`session-${attempt}.json`);
      await apiSignInToFile('candidate', 'auth/candidate.json', file);
      const ctx = await browser.newContext({ storageState: file });
      const page = await ctx.newPage();
      await page.addInitScript(() => {
        if (!sessionStorage.getItem('e2e-corrupted')) {
          localStorage.setItem('access_token', 'e2e.invalid.token');
          sessionStorage.setItem('e2e-corrupted', '1');
        }
      });
      const refresh = page.waitForResponse(/\/v1\/auth\/refresh/, { timeout: 60_000 }).catch(() => null);
      await page.goto('/profile');
      const r = await refresh;
      outcomes.push(String(r?.status() ?? 'none'));
      if (r?.status() === 200) {
        await expect(page.getByRole('tablist')).toBeVisible({ timeout: 60_000 });
        await expect(page).toHaveURL(/\/profile/);
        expect(await page.evaluate(() => localStorage.getItem('access_token'))).not.toBe('e2e.invalid.token');
        await ctx.close();
        testInfo.annotations.push({ type: 'refresh-statuses', description: outcomes.join(',') });
        return;
      }
      await ctx.close();
      await new Promise((res) => setTimeout(res, 3_000));
    }
    testInfo.annotations.push({ type: 'refresh-statuses', description: outcomes.join(',') });
    throw new Error(`refresh never succeeded: ${outcomes.join(',')}`);
  });
});
