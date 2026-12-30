import type { Page, TestInfo } from '@playwright/test';

export type AxeIssue = { id: string; impact: string; nodes: number; help: string };

type AxeViolationNode = { target: string[] };
type AxeViolation = { id: string; impact?: string | null; help: string; nodes: AxeViolationNode[] };
type AxeResults = { violations: AxeViolation[] };
type AxeBuilderCtor = new (opts: { page: Page }) => {
  withTags(tags: string[]): { analyze(): Promise<AxeResults> };
};

/**
 * Serious/critical WCAG 2.1 A/AA rule ids seen on staging, per area.
 * Used by the "no NEW violations" tests: anything outside this list fails.
 * Remove ids here as the team fixes them.
 */
export const KNOWN_A11Y: Record<'public' | 'candidate' | 'hr', string[]> = {
  public: ['button-name', 'scrollable-region-focusable', 'color-contrast'],
  candidate: ['button-name', 'color-contrast', 'link-name', 'scrollable-region-focusable', 'aria-progressbar-name'],
  hr: ['button-name', 'color-contrast', 'link-name', 'image-alt', 'list', 'listitem', 'scrollable-region-focusable'],
};

function loadAxeBuilder(): AxeBuilderCtor {
  try {
    // Loaded dynamically so non-a11y projects still work even if @axe-core/playwright isn't installed yet.
    const mod = require('@axe-core/playwright') as { default?: AxeBuilderCtor; AxeBuilder?: AxeBuilderCtor };
    const ctor = mod.default ?? mod.AxeBuilder;
    if (!ctor) throw new Error('AxeBuilder export not found');
    return ctor;
  } catch {
    throw new Error('Install @axe-core/playwright (npm ci) to run accessibility specs.');
  }
}

/** Runs axe (WCAG 2.1 A/AA) and returns serious + critical violations; attaches the full list. */
export async function seriousViolations(page: Page, testInfo: TestInfo): Promise<AxeIssue[]> {
  const AxeBuilder = loadAxeBuilder();
  const res = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  const issues: AxeIssue[] = res.violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map((v) => ({ id: v.id, impact: v.impact!, nodes: v.nodes.length, help: v.help }));
  await testInfo.attach('axe-serious-critical.json', {
    body: JSON.stringify(
      res.violations
        .filter((v) => v.impact === 'serious' || v.impact === 'critical')
        .map((v) => ({
          id: v.id,
          impact: v.impact,
          help: v.help,
          targets: v.nodes.slice(0, 10).map((n) => n.target.join(' ')),
        })),
      null,
      2,
    ),
    contentType: 'application/json',
  });
  testInfo.annotations.push({
    type: 'a11y',
    description: issues.length
      ? issues.map((i) => `${i.id}(${i.impact} x${i.nodes})`).join(', ')
      : 'no serious/critical violations',
  });
  return issues;
}
