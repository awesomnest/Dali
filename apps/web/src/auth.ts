import type { Locale } from './i18n';

export type ClaimState = 'claimable' | 'unconfigured' | 'claimed';

export interface User { id: string; email: string; role: string; locale: Locale }
export class RequestError extends Error {
  readonly status: number;
  constructor(status: number) { super('Request failed'); this.status = status; }
}
async function json<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`/api/${path}`, { credentials: 'same-origin', ...init });
  if (!response.ok) throw new RequestError(response.status);
  return response.status === 204 ? undefined as T : response.json() as Promise<T>;
}
async function unsafe<T>(path: string, method: 'POST' | 'PATCH' | 'PUT', body?: unknown): Promise<T> {
  const { csrfToken } = await json<{ csrfToken: string }>('auth/csrf');
  return json<T>(path, { method, headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrfToken }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
}
let refreshing: Promise<void> | undefined;
async function refreshOnce(): Promise<void> {
  if (!refreshing) {
    // Rotating the same refresh token concurrently is indistinguishable from theft.
    // Require a cross-tab lock; without one, fail closed and ask for sign-in.
    if (!navigator.locks) throw new Error('Session renewal unavailable');
    refreshing = navigator.locks.request<void>('dali-session-refresh', async () => {
      try { await json<User>('auth/me'); return; }
      catch (error) { if (!(error instanceof RequestError) || error.status !== 401) throw error; }
      await unsafe('auth/refresh', 'POST');
    }).finally(() => { refreshing = undefined; });
  }
  return refreshing;
}
async function authenticated<T>(action: () => Promise<T>): Promise<T> {
  try { return await action(); }
  catch (error) {
    if (!(error instanceof RequestError) || error.status !== 401) throw error;
    await refreshOnce();
    return action();
  }
}
export const auth = {
  claimStatus: () => json<{state: ClaimState}>('auth/claim'),
  claim: (code: string, email: string, password: string, locale: Locale) =>
    unsafe<unknown>('auth/claim', 'POST', { code, email, password, locale }),
  me: () => authenticated(() => json<User>('auth/me')),
  login: (email: string, password: string) => unsafe<unknown>('auth/login', 'POST', { email, password }),
  logout: () => unsafe<unknown>('auth/logout', 'POST'),
  setLocale: (locale: Locale) => authenticated(() => unsafe<User>('auth/me', 'PATCH', { locale })),
};

export function authenticatedRead<T>(path: string): Promise<T> {
  return authenticated(() => json<T>(path));
}
export function authenticatedWrite<T>(path: string, method: 'POST' | 'PATCH' | 'PUT', body: unknown): Promise<T> {
  return authenticated(() => unsafe<T>(path, method, body));
}
