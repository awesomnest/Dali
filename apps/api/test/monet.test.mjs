import { test } from 'node:test';
import assert from 'node:assert/strict';
import { monetOrigin, PINNED_MONET_REVISION } from '../dist/monet-policy.js';

test('MONET URL policy accepts HTTPS and explicitly approved local origins only', () => {
  assert.equal(monetOrigin('https://monet.example.invalid/'), 'https://monet.example.invalid');
  assert.equal(monetOrigin('http://127.0.0.1:3000/', true), 'http://127.0.0.1:3000');
  for (const candidate of ['http://127.0.0.1:3000/', 'http://10.0.0.2/', 'https://user:pass@monet.example.invalid/', 'https://monet.example.invalid/private', 'https://monet.example.invalid/?token=x', 'file:///etc/passwd']) {
    assert.throws(() => monetOrigin(candidate));
  }
  assert.match(PINNED_MONET_REVISION, /^[a-f0-9]{40}$/);
});
