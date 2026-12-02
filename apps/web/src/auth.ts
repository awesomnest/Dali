import type { Locale } from './i18n';

export type ClaimState = 'claimable' | 'unconfigured' | 'claimed';

export interface User { id: string; email: string; role: string; locale: Locale }
class RequestError extends Error {
  readonly status: number;
  constructor(status: number) { super('Request failed'); this.status = status; }
}
async function json<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`/api/auth/${path}`, { credentials: 'same-origin', ...init });
  if (!response.ok) throw new RequestError(response.status);
  return response.status === 204 ? undefined as T : response.json() as Promise<T>;
}
async function unsafe<T>(path: string, method: 'POST' | 'PATCH', body?: unknown): Promise<T> {
  const { csrfToken } = await json<{ csrfToken: string }>('csrf');
  return json<T>(path, { method, headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrfToken }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
}
let refreshing: Promise<void> | undefined;
async function refreshOnce(): Promise<void> {
  if (!refreshing) {
    // Rotating the same refresh token concurrently is indistinguishable from theft.
    // Require a cross-tab lock; without one, fail closed and ask for sign-in.
    if (!navigator.locks) throw new Error('Session renewal unavailable');
    refreshing = navigator.locks.request<void>('dali-session-refresh', async () => {
      try { await json<User>('me'); return; }
      catch (error) { if (!(error instanceof RequestError) || error.status !== 401) throw error; }
      await unsafe('refresh', 'POST');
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
  claimStatus: () => json<{state: ClaimState}>('claim'),
  claim: (code: string, email: string, password: string, locale: Locale) =>
    unsafe<unknown>('claim', 'POST', { code, email, password, locale }),
  me: () => authenticated(() => json<User>('me')),
  login: (email: string, password: string) => unsafe<unknown>('login', 'POST', { email, password }),
  logout: () => unsafe<unknown>('logout', 'POST'),
  setLocale: (locale: Locale) => authenticated(() => unsafe<User>('me', 'PATCH', { locale })),
};
