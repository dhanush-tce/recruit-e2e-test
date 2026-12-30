/** Every record the suite creates is prefixed so it can be found and cleaned up. */
const stamp = new Date()
  .toISOString()
  .replace(/[-:]/g, '')
  .replace('T', '-')
  .slice(0, 13); // e.g. 20261116-1742

export const E2E_PREFIX = 'E2E';

export function e2eName(label: string): string {
  return `${E2E_PREFIX} ${stamp} ${label}`;
}

export function uniqueUrl(path = ''): string {
  return `https://e2e.example.com/${stamp}-${Math.random().toString(36).slice(2, 8)}${path}`;
}

export const testFiles = {
  image: 'test-data/cover.png',
  pdf: 'test-data/resume.pdf',
};

export function todayISO(): string {
  const d = new Date();
  const tz = d.getTimezoneOffset() * 60_000;
  return new Date(d.getTime() - tz).toISOString().slice(0, 10);
}

export function futureISO(days = 365): string {
  const d = new Date(Date.now() + days * 86_400_000);
  return d.toISOString().slice(0, 10);
}
