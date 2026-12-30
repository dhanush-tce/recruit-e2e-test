import * as fs from 'fs';
import { request } from '@playwright/test';
import { env, Role, requireCreds, storagePath } from './env';

type StorageState = {
  cookies: Array<Record<string, any>>;
  origins: Array<{ origin: string; localStorage: Array<{ name: string; value: string }> }>;
};

export const EMPTY_STATE: StorageState = { cookies: [], origins: [] };

/** Seconds until the access token stored in a storageState file expires (-1 if none). */
export function tokenSecondsLeft(file: string): number {
  try {
    const state: StorageState = JSON.parse(fs.readFileSync(file, 'utf8'));
    const ls = state.origins.find((o) => o.origin.startsWith(env.baseUrl))?.localStorage ?? [];
    const token = ls.find((i) => i.name === 'access_token')?.value;
    if (!token) return -1;
    const payload = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString());
    return payload.exp - Date.now() / 1000;
  } catch {
    return -1;
  }
}

/**
 * Signs in through the API and writes a storageState file the SPA accepts
 * (access_token/session_id/user_role in localStorage + refresh cookie).
 *
 * NOTE: staging allows ONE session per account. A new sign-in invalidates the
 * refresh token of every older session (refresh then returns 400). Access
 * tokens stay valid for their 15 minutes, so tests keep working, but we
 * re-sign-in before a stored token gets close to expiry.
 */
export async function apiSignInToFile(role: Role, templateFile: string, outFile: string): Promise<void> {
  const { email, password } = requireCreds(role);
  const ctx = await request.newContext({ extraHTTPHeaders: { Origin: env.baseUrl } });
  try {
    const res = await ctx.post(`${env.apiUrl}/v1/auth/signin?target_app=${env.targetApp}`, {
      data: { email, password, target_app: env.targetApp },
    });
    if (!res.ok()) throw new Error(`API sign-in for ${role} failed: ${res.status()}`);
    const body = await res.json();
    const api = await ctx.storageState();
    const template: StorageState = fs.existsSync(templateFile)
      ? JSON.parse(fs.readFileSync(templateFile, 'utf8'))
      : EMPTY_STATE;
    const origin = template.origins.find((o) => o.origin.startsWith(env.baseUrl)) ?? {
      origin: env.baseUrl,
      localStorage: [],
    };
    const ls = new Map(origin.localStorage.map((i) => [i.name, i.value]));
    ls.set('access_token', body.data.token);
    ls.set('session_id', body.data.session_id);
    if (!ls.has('user_role')) {
      ls.set(
        'user_role',
        role === 'candidate'
          ? 'student'
          : role === 'tpo'
            ? 'recruitment-tpo'
            : role === 'internal'
              ? 'insync-internal'
              : 'recruitment-hr',
      );
    }
    const state: StorageState = {
      cookies: [
        ...template.cookies.filter((c) => !String(c.name).startsWith('refresh_token')),
        ...api.cookies.filter((c) => String(c.name).startsWith('refresh_token')),
      ],
      origins: [{ origin: env.baseUrl, localStorage: [...ls].map(([name, value]) => ({ name, value })) }],
    };
    fs.writeFileSync(outFile, JSON.stringify(state, null, 2));
  } finally {
    await ctx.dispose();
  }
}


/** Returns a storageState path whose access token is valid for at least `minSeconds`. */
export async function freshStorageState(
  role: Role,
  workerIndex: number,
  minSeconds = Number(process.env.E2E_REAUTH_MIN_SECONDS || 300),
): Promise<string> {
  const base = storagePath(role);
  if (tokenSecondsLeft(base) > minSeconds) return base;
  const workerFile = `auth/${role}-worker${workerIndex}.json`;
  if (fs.existsSync(workerFile) && tokenSecondsLeft(workerFile) > minSeconds) return workerFile;
  await apiSignInToFile(role, base, workerFile);
  return workerFile;
}
