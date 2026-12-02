import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadConfig } from '../dist/config.js';

const valid = {
  DATABASE_URL: 'postgresql://dali:example@localhost:5432/dali',
  REDIS_URL: 'redis://:example@localhost:6379',
};

test('requires authenticated database and Redis URLs', () => {
  assert.throws(() => loadConfig({}), /DATABASE_URL is required/);
  assert.throws(() => loadConfig({ ...valid, REDIS_URL: 'redis://localhost' }), /REDIS_URL/);
  assert.throws(() => loadConfig({ ...valid, DATABASE_URL: 'https://user:pass@example.com' }), /DATABASE_URL/);
  assert.throws(() => loadConfig({ ...valid, REDIS_URL: 'redis://:example@localhost/not-a-db' }), /REDIS_URL/);
});

test('validates the listening port', () => {
  assert.equal(loadConfig(valid).port, 3000);
  for (const port of ['0', '65536', 'abc', '1.5']) {
    assert.throws(() => loadConfig({ ...valid, API_PORT: port }), /API_PORT/);
  }
});

test('trusts a proxy only when explicitly enabled', () => {
  assert.equal(loadConfig(valid).trustProxy, false);
  assert.equal(loadConfig({ ...valid, TRUST_PROXY: 'true' }).trustProxy, true);
  assert.throws(() => loadConfig({ ...valid, TRUST_PROXY: '1' }), /TRUST_PROXY/);
});

test('direct web mode allows an explicit local cookie setting without trusting forwarded headers', () => {
  const production = { ...valid, NODE_ENV: 'production' };
  assert.throws(() => loadConfig({ ...production, COOKIE_SECURE: 'false' }), /require Secure/);
  const direct = { ...production, DALI_SERVE_WEB: 'true' };
  assert.equal(loadConfig(direct).secureCookies, true);
  assert.equal(loadConfig({ ...direct, COOKIE_SECURE: 'false' }).secureCookies, false);
  assert.throws(() => loadConfig({ ...direct, TRUST_PROXY: 'true' }), /TRUST_PROXY=false/);
});
