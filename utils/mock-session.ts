import type { Page, Route } from '@playwright/test';

export type MockRole = 'student' | 'hr' | 'tpo' | 'internal';

export const MOCK_ORG = {
  id: 'org-e2e-1',
  name: 'Inunity Labs',
  description: 'Engineering talent studio',
  website: 'https://inunity.in',
  thumbnail: '',
};

const ROLE_VALUE: Record<MockRole, string> = {
  student: 'student',
  hr: 'recruitment-hr',
  tpo: 'recruitment-tpo',
  internal: 'insync-internal',
};

function makeFakeJwt(userId: string): string {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const payload = Buffer.from(
    JSON.stringify({ sub: userId, exp: Math.floor(Date.now() / 1000) + 3600 }),
  ).toString('base64url');
  return `${header}.${payload}.e2e-sig`;
}

/** True when a request targets the Recruit backend API (staging or local), never the SPA document/assets. */
export function isBackendApiRequest(route: Route): boolean {
  const req = route.request();
  const type = req.resourceType();
  if (type === 'document' || type === 'script' || type === 'stylesheet' || type === 'image' || type === 'font') {
    return false;
  }
  const u = new URL(req.url());
  return (
    u.hostname.includes('api.inpulse.education') ||
    (u.hostname === 'localhost' && u.port !== '4173' && u.port !== '5173') ||
    (u.hostname === '127.0.0.1' && u.port !== '4173' && u.port !== '5173')
  );
}

/** Registers a route handler that only intercepts backend XHR/fetch requests matching `pattern`. */
export async function mockApi(
  page: Page,
  pattern: RegExp,
  handler: (route: Route) => Promise<void> | void,
): Promise<void> {
  await page.route(pattern, (route) => {
    if (!isBackendApiRequest(route)) return route.fallback();
    return handler(route);
  });
}

/**
 * Installs a deterministic authenticated session for any Recruit role without requiring
 * staging credentials or network access. Register test-specific mockApi() handlers AFTER
 * calling installMockSession() so they take priority over these defaults.
 */
export async function installMockSession(page: Page, role: MockRole = 'student') {
  const userId = `user-${role}-e2e`;
  const token = makeFakeJwt(userId);
  const roleStr = ROLE_VALUE[role];

  await page.addInitScript(
    ({ t, r, orgId }) => {
      localStorage.setItem('access_token', t);
      localStorage.setItem('session_id', 'e2e-session-id');
      localStorage.setItem('user_role', r);
      if (r === 'recruitment-hr' || r === 'recruitment-tpo') {
        localStorage.setItem('selected_organization_id', orgId);
      }
    },
    { t: token, r: roleStr, orgId: MOCK_ORG.id },
  );

  // Catch-all fallback for background API calls so tests never hang on offline/external hosts.
  await page.route('**/*', (route) => {
    if (!isBackendApiRequest(route)) return route.fallback();

    const path = new URL(route.request().url()).pathname;

    if (path.endsWith('/v1/users/details')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          status: 'success',
          data: {
            id: userId,
            name: `E2E ${role.toUpperCase()} User`,
            email: `${role}.e2e@example.com`,
            is_email_verified: true,
            email_verified: true,
            thumbnail: '',
          },
        }),
      });
    }

    if (path.endsWith('/super-admins')) {
      const roles = role === 'student' ? [] : [{ role_title: roleStr }];
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ status: 'success', data: roles }),
      });
    }

    if (path.endsWith('/organizations/user')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ status: 'success', data: role === 'hr' || role === 'tpo' ? [MOCK_ORG] : [] }),
      });
    }

    if (path === '/organizations') {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ status: 'success', data: { items: [MOCK_ORG], total: 1 } }),
      });
    }

    if (path.endsWith('/recruit/v1/legal-policies/acceptance')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ status: 'success', data: { accepted: true, requires_acceptance: false } }),
      });
    }

    if (path.endsWith('/recruit/v1/profile-completion')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          status: 'success',
          data: {
            name: 'E2E Student',
            email: 'student.e2e@example.com',
            phone: '9876543210',
            branch: 'CS',
            degree: 'B.E',
            semester: '7',
            college: 'Sahyadri College of Engineering',
            cgpa: '8.5',
            admission_year: '2023',
            expected_graduation_year: '2027',
            progress: 90,
            career_aspiration_complete: true,
            projects: 3,
            portfolios: 1,
            experience: 1,
            awards: 1,
            events: 1,
            markscard: 1,
            resume: 1,
            ss_ms: 1,
            rank_projects: 1,
          },
        }),
      });
    }

    if (path.endsWith('/recruit/v1/messages/rooms')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ status: 'success', data: [] }),
      });
    }

    if (path.includes('/tokens/fcm') || path.includes('/notifications')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ status: 'success', data: [] }),
      });
    }

    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ status: 'success', data: [] }),
    });
  });
}
