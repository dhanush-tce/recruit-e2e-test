export type Role = 'candidate' | 'hr' | 'tpo' | 'internal';

export const env = {
  baseUrl: process.env.BASE_URL || 'https://inpulse-staging-recruitment.web.app',
  apiUrl: process.env.API_URL || 'https://staging.api.inpulse.education',
  targetApp: 'inpulse-recruit',
  allowUndeletable: process.env.E2E_ALLOW_UNDELETABLE === '1',
};

export function creds(role: Role): { email?: string; password?: string } {
  if (role === 'candidate') {
    return { email: process.env.CANDIDATE_EMAIL, password: process.env.CANDIDATE_PASSWORD };
  }
  if (role === 'tpo') {
    return { email: process.env.TPO_EMAIL, password: process.env.TPO_PASSWORD };
  }
  if (role === 'internal') {
    return { email: process.env.INTERNAL_EMAIL, password: process.env.INTERNAL_PASSWORD };
  }
  return { email: process.env.HR_EMAIL, password: process.env.HR_PASSWORD };
}

export function hasCreds(role: Role): boolean {
  const c = creds(role);
  return !!(c.email && c.password);
}

export function requireCreds(role: Role): { email: string; password: string } {
  const c = creds(role);
  if (!c.email || !c.password) {
    const prefix =
      role === 'candidate'
        ? 'CANDIDATE'
        : role === 'tpo'
          ? 'TPO'
          : role === 'internal'
            ? 'INTERNAL'
            : 'HR';
    throw new Error(`Missing ${prefix}_EMAIL / _PASSWORD env vars`);
  }
  return { email: c.email, password: c.password };
}

export const storagePath = (role: Role) => `auth/${role}.json`;
