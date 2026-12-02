import { test } from 'node:test';
import assert from 'node:assert/strict';
import { messages, formatDate, formatNumber } from '../src/i18n.ts';
import { auth } from '../src/auth.ts';

test('both locales have complete messages and locale-aware formatting', () => {
  assert.deepEqual(Object.keys(messages.en).sort(), Object.keys(messages.sk).sort());
  for (const locale of ['en', 'sk'] as const) {
    for (const value of Object.values(messages[locale])) assert.ok(value.length > 0);
  }
  assert.notEqual(formatDate(new Date('2026-03-15T12:00:00Z'), 'en'), formatDate(new Date('2026-03-15T12:00:00Z'), 'sk'));
  assert.equal(formatNumber(1.5, 'en'), '1.5');
  assert.equal(formatNumber(1.5, 'sk'), '1,5');
});

test('login and locale changes use same-origin credentials and a fresh CSRF token', async () => {
  const original = globalThis.fetch;
  const calls: { url: string; init?: RequestInit }[] = [];
  globalThis.fetch = async (input, init) => {
    calls.push({ url: String(input), init });
    const body = String(input).endsWith('/csrf') ? { csrfToken: 'test-token' } : { id: '1', email: 'test@example.invalid', role: 'admin', locale: 'sk' };
    return new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };
  try {
    await auth.login('test@example.invalid', 'synthetic');
    await auth.setLocale('sk');
    assert.deepEqual(calls.map(c => c.url), ['/api/auth/csrf', '/api/auth/login', '/api/auth/csrf', '/api/auth/me']);
    for (const call of [calls[1], calls[3]]) {
      assert.equal(call.init?.credentials, 'same-origin');
      assert.equal((call.init?.headers as Record<string, string>)['X-CSRF-Token'], 'test-token');
    }
    assert.deepEqual(JSON.parse(calls[3].init?.body as string), { locale: 'sk' });
  } finally { globalThis.fetch = original; }
});

test('failed authentication is rejected without exposing the response body', async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async () => new Response('sensitive server detail', { status: 500 });
  try { await assert.rejects(auth.me(), { message: 'Request failed' }); }
  finally { globalThis.fetch = original; }
});


test('renews after access expiry under the cross-tab lock', async () => {
  const original = globalThis.fetch;
  const existingNavigator = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  let expired = true;
  let refreshes = 0;
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { locks: { request: async (_name: string, callback: () => Promise<void>) => callback() } } });
  globalThis.fetch = async (input) => {
    const path = String(input);
    if (path.endsWith('/me') && expired) return new Response('', { status: 401 });
    if (path.endsWith('/csrf')) return Response.json({ csrfToken: 'test-token' });
    if (path.endsWith('/refresh')) { refreshes++; expired = false; return Response.json({ ok: true }); }
    return Response.json({ id: '1', email: 'test@example.invalid', role: 'ADMIN', locale: 'en' });
  };
  try { assert.equal((await auth.me()).email, 'test@example.invalid'); assert.equal(refreshes, 1); }
  finally { globalThis.fetch = original; if (existingNavigator) Object.defineProperty(globalThis, 'navigator', existingNavigator); else Reflect.deleteProperty(globalThis, 'navigator'); }
});
