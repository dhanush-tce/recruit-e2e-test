import { test, expect } from '../../fixtures/test';
import { ProfilePage } from '../../pages/candidate/ProfilePage';
import { knownBug, regression } from '../../utils/tags';

// GitHub itself is never loaded: the navigation to github.com is intercepted.
test.describe('GitHub connect', () => {
  test('authorize URL asks only for read scopes (no "repo")', regression, async ({ page }) => {
    const profile = new ProfilePage(page);
    await profile.goto();
    const url = await profile.captureGithubAuthorizeUrl();
    expect(url.hostname).toBe('github.com');
    expect(url.pathname).toBe('/login/oauth/authorize');
    const scopes = (url.searchParams.get('scope') || '').split(/[ ,]+/).filter(Boolean);
    expect(scopes).not.toContain('repo');
    expect(url.searchParams.get('state')).toBeTruthy();
  });

  test.fail(
    'redirect_uri points at the deployed app, not localhost',
    knownBug('Bug 2', 'GitHub OAuth redirect_uri is http://localhost:5173/github/auth/callback'),
    async ({ page, baseURL }) => {
      const profile = new ProfilePage(page);
      await profile.goto();
      const url = await profile.captureGithubAuthorizeUrl();
      const redirect = new URL(url.searchParams.get('redirect_uri') || 'about:blank');
      expect(redirect.hostname).not.toMatch(/localhost|127\.0\.0\.1/);
      expect(redirect.origin).toBe(new URL(baseURL!).origin);
    },
  );

  test('profile tabs are present', regression, async ({ page }) => {
    const profile = new ProfilePage(page);
    await profile.goto();
    for (const t of ['Toolset', 'Skillset', 'Mindset', 'Projects', 'Experience', 'Awards', 'Events', 'Resume']) {
      await expect(profile.tab(t)).toBeVisible();
    }
  });
});
