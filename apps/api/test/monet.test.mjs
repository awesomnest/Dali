import { test } from 'node:test';
import assert from 'node:assert/strict';
import { monetOrigin, PINNED_MONET_REVISION, selectMonetAddress } from '../dist/monet-policy.js';

test('MONET URL policy accepts HTTPS and explicitly approved local origins only', () => {
  assert.equal(monetOrigin('https://monet.example.invalid/'), 'https://monet.example.invalid');
  assert.equal(monetOrigin('http://127.0.0.1:3000/', true), 'http://127.0.0.1:3000');
  for (const candidate of ['http://127.0.0.1:3000/', 'http://10.0.0.2/', 'https://user:pass@monet.example.invalid/', 'https://monet.example.invalid/private', 'https://monet.example.invalid/?token=x', 'file:///etc/passwd']) {
    assert.throws(() => monetOrigin(candidate));
  }
  assert.match(PINNED_MONET_REVISION, /^[a-f0-9]{40}$/);
});

test('MONET pins safe IPv4 when a public host also publishes IPv6', () => {
  const addresses=[{address:'2606:4700:3035::ac43:9725',family:6},{address:'104.21.72.137',family:4}];
  assert.equal(selectMonetAddress(addresses,'https:',false).address,'104.21.72.137');
  assert.throws(()=>selectMonetAddress([{address:'169.254.169.254',family:4},...addresses],'https:',false));
  assert.throws(()=>selectMonetAddress([{address:'104.21.72.137',family:4}],'http:',true));
  assert.equal(selectMonetAddress([{address:'192.168.1.5',family:4}],'http:',true).address,'192.168.1.5');
});
