import type { Page, Request, TestInfo } from '@playwright/test';
import { env } from './env';

/**
 * Budgets are deliberately lenient (staging is slow and shared). Measured on
 * v0.27.1 from the box: pages show their main content in ~3-7 s, LCP ~1-3 s,
 * API calls 0.3-2.1 s. Override with E2E_BUDGET_* env vars.
 */
export const BUDGET = {
  contentMs: Number(process.env.E2E_BUDGET_CONTENT_MS || 30_000),
  lcpMs: Number(process.env.E2E_BUDGET_LCP_MS || 8_000),
  apiMaxMs: Number(process.env.E2E_BUDGET_API_MAX_MS || 15_000),
  apiMedianMs: Number(process.env.E2E_BUDGET_API_MEDIAN_MS || 4_000),
};

export class ApiTimer {
  readonly samples: { url: string; ms: number; status: number }[] = [];
  private onDone = async (r: Request) => {
    if (!r.url().startsWith(env.apiUrl)) return;
    const t = r.timing();
    const resp = await r.response().catch(() => null);
    if (t.responseEnd > 0) this.samples.push({ url: `${r.method()} ${r.url().split('?')[0]}`, ms: Math.round(t.responseEnd), status: resp?.status() ?? 0 });
  };
  constructor(private readonly page: Page) {
    page.on('requestfinished', this.onDone);
  }
  stop() {
    this.page.off('requestfinished', this.onDone);
  }
  get median(): number {
    const s = this.samples.map((x) => x.ms).sort((a, b) => a - b);
    return s.length ? s[Math.floor(s.length / 2)] : 0;
  }
  get slowest(): { url: string; ms: number } | undefined {
    return [...this.samples].sort((a, b) => b.ms - a.ms)[0];
  }
}

/** Largest Contentful Paint in ms (Chromium only), read after the page settles. */
export async function lcp(page: Page): Promise<number> {
  return page.evaluate(
    () =>
      new Promise<number>((resolve) => {
        let value = 0;
        new PerformanceObserver((list) => {
          for (const e of list.getEntries()) value = Math.max(value, e.startTime);
        }).observe({ type: 'largest-contentful-paint', buffered: true });
        setTimeout(() => resolve(Math.round(value)), 1_500);
      }),
  );
}

export async function recordPerf(testInfo: TestInfo, data: Record<string, unknown>) {
  testInfo.annotations.push({ type: 'perf', description: JSON.stringify(data) });
  await testInfo.attach('perf.json', { body: JSON.stringify(data, null, 2), contentType: 'application/json' });
}
