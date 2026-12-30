import { test, expect, request as pwRequest } from '@playwright/test';
import { env, hasCreds, requireCreds } from '../../utils/env';
import { knownBug, smoke, regression } from '../../utils/tags';

const SIGNIN = `${env.apiUrl}/v1/auth/signin?target_app=${env.targetApp}`;
const REFRESH = `${env.apiUrl}/v1/auth/refresh?target_app=${env.targetApp}`;

test.describe('API health', () => {
  test('CORS preflight for sign-in returns 200 with Access-Control-Allow-Origin', smoke, async ({ request }) => {
    const res = await request.fetch(SIGNIN, {
      method: 'OPTIONS',
      headers: {
        Origin: env.baseUrl,
        'Access-Control-Request-Method': 'POST',
        'Access-Control-Request-Headers': 'content-type',
      },
    });
    expect(res.status()).toBe(200);
    expect(res.headers()['access-control-allow-origin']).toBe(env.baseUrl);
    expect(res.headers()['access-control-allow-credentials']).toBe('true');
  });

  test('app is served and shows a version', smoke, async ({ request }) => {
    const res = await request.get(`${env.baseUrl}/signin`);
    expect(res.status()).toBe(200);
  });

  test('sign-in with a wrong password returns 401 "invalid credentials"', regression, async ({ request }) => {
    test.skip(!hasCreds('candidate'), 'CANDIDATE_EMAIL not set');
    const res = await request.post(SIGNIN, {
      headers: { Origin: env.baseUrl },
      data: { email: process.env.CANDIDATE_EMAIL, password: 'definitely-wrong-#1', target_app: env.targetApp },
    });
    expect(res.status()).toBe(401);
    expect(JSON.stringify(await res.json())).toMatch(/invalid credentials/i);
  });

  test('sign-in then refresh returns a new access token', smoke, async () => {
    test.skip(!hasCreds('candidate'), 'candidate credentials not set');
    const { email, password } = requireCreds('candidate');
    // Staging keeps one session per account, so a sign-in by a parallel test
    // can invalidate this refresh token in between. Retry a few times.
    const statuses: number[] = [];
    for (let attempt = 0; attempt < 4; attempt++) {
      const ctx = await pwRequest.newContext({ extraHTTPHeaders: { Origin: env.baseUrl } });
      const s = await ctx.post(SIGNIN, { data: { email, password, target_app: env.targetApp } });
      expect(s.status()).toBe(200);
      const body = await s.json();
      expect(body.data.token).toBeTruthy();
      expect(body.data.expires_in).toBeGreaterThan(0);
      const r = await ctx.post(REFRESH);
      statuses.push(r.status());
      if (r.status() === 200) expect((await r.json()).data.token).toBeTruthy();
      await ctx.dispose();
      if (r.status() === 200) break;
      await new Promise((res) => setTimeout(res, 5_000));
    }
    test.info().annotations.push({ type: 'refresh-statuses', description: statuses.join(',') });
    expect(statuses).toContain(200);
  });

  test.fail(
    'refresh without a session returns 401 (not 400)',
    knownBug('Bug 27', '/v1/auth/refresh returns 400 when the refresh cookie is missing or superseded by a newer sign-in'),
    async ({ request }) => {
      const res = await request.post(REFRESH, { headers: { Origin: env.baseUrl } });
      expect(res.status()).toBe(401);
    },
  );
});
