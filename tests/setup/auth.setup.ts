import * as fs from 'fs';
import { test as setup, expect } from '@playwright/test';
import { SignInPage } from '../../pages/SignInPage';
import { AppShell } from '../../pages/AppShell';
import { EMPTY_STATE } from '../../utils/auth';
import { creds, hasCreds, Role, storagePath } from '../../utils/env';

/** Signs in once through the real /signin page and saves storageState for the role. */
async function authenticate(role: Role, page: import('@playwright/test').Page) {
  const { email, password } = creds(role);
  const signIn = new SignInPage(page);
  await signIn.goto();
  await signIn.signIn(email!, password!);
  await new AppShell(page).waitForApp();
  // Wait until the SPA has stored its token.
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem('access_token')), { timeout: 60_000 })
    .toBeTruthy();
  await page.context().storageState({ path: storagePath(role) });
}

for (const role of ['candidate', 'hr', 'tpo', 'internal'] as Role[]) {
  setup(`authenticate ${role}`, async ({ page }) => {
    // Always leave a valid (possibly empty) file so dependent projects can start.
    if (!fs.existsSync(storagePath(role))) fs.writeFileSync(storagePath(role), JSON.stringify(EMPTY_STATE));
    setup.skip(!hasCreds(role), `${role.toUpperCase()} credentials not set - ${role} tests will be skipped`);
    await authenticate(role, page);
  });
}
