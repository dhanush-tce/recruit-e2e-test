import { test as base, expect, Page, Response } from '@playwright/test';
import { env, hasCreds, Role } from '../utils/env';
import { freshStorageState } from '../utils/auth';

export type ApiEvent = { status: number; method: string; url: string };

export class ApiWatcher {
  readonly serverErrors: ApiEvent[] = [];
  readonly unauthorized: ApiEvent[] = [];
  readonly consoleErrors: string[] = [];
  /** URL substrings for which a 401 is expected (e.g. a wrong-password test). */
  readonly allow401: string[] = ['/v1/auth/signin', '/v1/auth/refresh'];
  /** Set to true in a test that intentionally provokes 5xx. */
  allow5xx = false;

  onResponse = (r: Response) => {
    const url = r.url();
    if (!url.startsWith(env.apiUrl)) return;
    const ev = { status: r.status(), method: r.request().method(), url: url.split('?')[0] };
    if (ev.status >= 500) this.serverErrors.push(ev);
    if (ev.status === 401 && !this.allow401.some((p) => url.includes(p))) this.unauthorized.push(ev);
  };
}

export class WriteGuard {
  /** Non-GET API calls that were aborted by the guard. */
  readonly blocked: string[] = [];
  /** URL substrings a test explicitly allows (e.g. a gated publish). */
  readonly allow: string[] = [];
}

type Fixtures = {
  apiWatcher: ApiWatcher;
  writeGuard: WriteGuard;
};

/**
 * HR safety net: every non-GET call to the API is aborted unless it is on this
 * list or a test adds it to writeGuard.allow. This guarantees HR tests never
 * change an applicant's stage, send invites/emails, record profile views,
 * change the password, save settings or add search-history entries (the
 * search itself is a GET with a side effect) - even if a selector goes wrong.
 */
const HR_WRITE_ALLOWLIST = [
  '/v1/auth/signin',
  '/v1/auth/refresh',
  '/v1/auth/logout',
  '/v1/auth/signout',
  '/recruit/v1/jobs/profile-relevance', // read-only relevance scoring used by the review page
];

/** Project names are "<role>" or "<role>-<browser/device>", e.g. "candidate-firefox". */
export function roleOf(projectName: string): Role | undefined {
  if (projectName === 'candidate' || projectName.startsWith('candidate-')) return 'candidate';
  if (projectName === 'hr' || projectName.startsWith('hr-')) return 'hr';
  if (projectName === 'tpo' || projectName.startsWith('tpo-')) return 'tpo';
  if (projectName === 'internal' || projectName.startsWith('internal-')) return 'internal';
  return undefined;
}

export const test = base.extend<Fixtures>({
  // Keep the stored session fresh: staging access tokens live 15 min and the
  // refresh token is invalidated whenever the account signs in elsewhere.
  storageState: async ({ storageState }, use, testInfo) => {
    const role = roleOf(testInfo.project.name);
    if (!role || typeof storageState !== 'string' || !hasCreds(role)) return use(storageState);
    await use(await freshStorageState(role, testInfo.parallelIndex));
  },

  writeGuard: [
    async ({ context }, use, testInfo) => {
      const g = new WriteGuard();
      const role = roleOf(testInfo.project.name);
      if (role === 'hr' || role === 'tpo') {
        await context.route(
          (url) => url.href.startsWith(env.apiUrl),
          (route) => {
            const req = route.request();
            const url = req.url();
            // GET /recruit/v1/search?query=... runs a search AND stores it in the (undeletable) history.
            const sideEffectGet = req.method() === 'GET' && /\/recruit\/v1\/search\?/.test(url);
            if (['GET', 'HEAD', 'OPTIONS'].includes(req.method()) && !sideEffectGet) return route.fallback();
            if ([...HR_WRITE_ALLOWLIST, ...g.allow].some((p) => url.includes(p))) return route.fallback();
            g.blocked.push(`${req.method()} ${url.split('?')[0]}`);
            return route.abort('blockedbyclient');
          },
        );
      }
      await use(g);
      if (g.blocked.length) {
        testInfo.annotations.push({ type: 'write-blocked', description: [...new Set(g.blocked)].join(' | ') });
      }
    },
    { auto: true },
  ],

  apiWatcher: [
    async ({ context }, use, testInfo) => {
      const w = new ApiWatcher();
      context.on('response', w.onResponse);
      context.on('page', (p: Page) =>
        p.on('console', (m) => {
          if (m.type() === 'error') w.consoleErrors.push(m.text().slice(0, 300));
        }),
      );
      await use(w);
      context.off('response', w.onResponse);

      if (w.unauthorized.length) {
        const list = dedupe(w.unauthorized);
        testInfo.annotations.push({ type: 'unexpected-401', description: list.join(' | ') });
        await testInfo.attach('unexpected-401.txt', { body: list.join('\n') });
      }
      if (w.consoleErrors.length) {
        await testInfo.attach('console-errors.txt', { body: [...new Set(w.consoleErrors)].join('\n') });
      }
      if (w.serverErrors.length) {
        const list = dedupe(w.serverErrors);
        testInfo.annotations.push({ type: 'api-5xx', description: list.join(' | ') });
        await testInfo.attach('api-5xx.txt', { body: list.join('\n') });
        if (!w.allow5xx && testInfo.expectedStatus === 'passed') {
          throw new Error(`Staging API returned 5xx during the test:\n${list.join('\n')}`);
        }
      }
    },
    { auto: true },
  ],
});

function dedupe(events: ApiEvent[]): string[] {
  return [...new Set(events.map((e) => `${e.status} ${e.method} ${e.url}`))];
}

/** Skip the current test/describe cleanly when a role's credentials are missing. */
export function requireRole(role: Role) {
  const label =
    role === 'hr'
      ? 'HR_EMAIL/HR_PASSWORD'
      : role === 'tpo'
        ? 'TPO_EMAIL/TPO_PASSWORD'
        : role === 'internal'
          ? 'INTERNAL_EMAIL/INTERNAL_PASSWORD'
          : 'CANDIDATE_EMAIL/CANDIDATE_PASSWORD';
  test.skip(!hasCreds(role), `${label} not set - skipping ${role} tests`);
}

export { expect };
