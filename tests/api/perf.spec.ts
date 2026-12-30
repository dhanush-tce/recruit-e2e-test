import { test, expect, request as pwRequest } from '@playwright/test';
import { env, hasCreds, requireCreds } from '../../utils/env';
import { BUDGET } from '../../utils/perf';
import { regression } from '../../utils/tags';

test.describe('API response times', () => {
  test('sign-in responds within budget', regression, async () => {
    test.skip(!hasCreds('candidate'), 'candidate credentials not set');
    const { email, password } = requireCreds('candidate');
    const ctx = await pwRequest.newContext({ extraHTTPHeaders: { Origin: env.baseUrl } });
    const t0 = Date.now();
    const res = await ctx.post(`${env.apiUrl}/v1/auth/signin?target_app=${env.targetApp}`, { data: { email, password, target_app: env.targetApp } });
    const ms = Date.now() - t0;
    test.info().annotations.push({ type: 'perf', description: `signin ${ms} ms` });
    expect(res.status()).toBe(200);
    expect(ms).toBeLessThan(BUDGET.apiMaxMs);
    // Read-only endpoints with the fresh token.
    const token = (await res.json()).data.token;
    for (const path of ['/v1/users/details', '/recruit/v1/jobs/board/counts', '/recruit/v1/profile-completion', '/events']) {
      const t1 = Date.now();
      const r = await ctx.get(`${env.apiUrl}${path}`, { headers: { Authorization: `Bearer ${token}` } });
      const d = Date.now() - t1;
      test.info().annotations.push({ type: 'perf', description: `${path} ${r.status()} ${d} ms` });
      expect(r.status(), path).toBeLessThan(500);
      expect(d, path).toBeLessThan(BUDGET.apiMaxMs);
    }
    await ctx.dispose();
  });

  test('static app shell (index.html) loads quickly', regression, async ({ request }) => {
    const t0 = Date.now();
    const res = await request.get(`${env.baseUrl}/`);
    const ms = Date.now() - t0;
    test.info().annotations.push({ type: 'perf', description: `index.html ${ms} ms` });
    expect(res.status()).toBe(200);
    expect(ms).toBeLessThan(5_000);
  });
});
