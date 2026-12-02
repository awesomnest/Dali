import type { Locale } from './i18n';

export interface User { id: string; email: string; role: string; locale: Locale }

async function json<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`/api/auth/${path}`, { credentials: 'same-origin', ...init });
  if (!response.ok) throw new Error('Request failed');
  return response.status === 204 ? undefined as T : response.json() as Promise<T>;
}

async function unsafe<T>(path: string, method: 'POST' | 'PATCH', body?: unknown): Promise<T> {
  const { csrfToken } = await json<{ csrfToken: string }>('csrf');
  return json<T>(path, { method, headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrfToken }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
}

export const auth = {
  me: () => json<User>('me'),
  login: (email: string, password: string) => unsafe<unknown>('login', 'POST', { email, password }),
  refresh: () => unsafe<unknown>('refresh', 'POST'),
  logout: () => unsafe<unknown>('logout', 'POST'),
  setLocale: (locale: Locale) => unsafe<User>('me', 'PATCH', { locale }),
};
