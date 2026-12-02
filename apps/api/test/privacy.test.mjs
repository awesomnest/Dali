import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { PrivacyService, projectAiContext } from '../dist/privacy/service.js';

function fixture() {
  const state = {consents: new Map(), credentials: new Map(), events: [], failAudit: false};
  const pool = {
    async query(sql, values = []) {
      if (sql.startsWith('SELECT scope')) return {rows: [...state.consents].map(([scope, enabled]) => ({scope, enabled}))};
      if (sql.startsWith('SELECT ciphertext')) return {rows: state.credentials.has(values[0]) ? [{ciphertext: state.credentials.get(values[0])}] : []};
      throw Error('Unexpected query');
    },
    async connect() {
      let pending = [];
      return {async query(sql, values = []) {
        if (sql === 'BEGIN') return;
        if (sql === 'ROLLBACK') { pending = []; return; }
        if (sql === 'COMMIT') { for (const apply of pending) apply(); return; }
        if (sql.startsWith('INSERT INTO privacy_consents')) pending.push(() => state.consents.set(values[0], values[1]));
        else if (sql.startsWith('INSERT INTO integration_credentials')) pending.push(() => state.credentials.set(values[0], values[1]));
        else if (sql.startsWith('INSERT INTO audit_events')) {
          if (state.failAudit) throw Error('audit unavailable');
          pending.push(() => state.events.push(values));
        } else throw Error('Unexpected write');
      }, release() {}};
    }
  };
  return {state, pool};
}

test('consent defaults closed, persists revocation, and rolls back with audit failure', async () => {
  const {state, pool} = fixture();
  const svc = new PrivacyService(pool, randomBytes(32).toString('base64'));
  assert.ok((await svc.listConsents()).every(item => !item.enabled));
  await svc.setConsent('ai', true, 'synthetic-user');
  assert.equal((await svc.listConsents()).find(x => x.scope === 'ai').enabled, true);
  await svc.setConsent('ai', false, 'synthetic-user');
  assert.equal((await svc.listConsents()).find(x => x.scope === 'ai').enabled, false);
  state.failAudit = true;
  await assert.rejects(svc.setConsent('ai', true, 'synthetic-user'), /audit unavailable/);
  assert.equal((await svc.listConsents()).find(x => x.scope === 'ai').enabled, false);
  await assert.rejects(svc.setConsent('unknown', true, 'synthetic-user'), /Invalid/);
});

test('credential encrypted and authenticated, provider-bound, never written to audit', async () => {
  const {state, pool} = fixture();
  const key = randomBytes(32).toString('base64');
  const svc = new PrivacyService(pool, key);
  await svc.setCredential('sample', 'synthetic-secret', 'synthetic-user');
  const envelope = state.credentials.get('sample');
  assert.ok(!envelope.includes('synthetic-secret'));
  assert.ok(!JSON.stringify(state.events).includes('synthetic-secret'));
  assert.equal(await svc.getCredential('sample'), 'synthetic-secret');
  state.credentials.set('other', envelope);
  await assert.rejects(svc.getCredential('other'), /Unable to decrypt/);
  state.credentials.set('sample', envelope.replace(/^v1\./, 'v2.'));
  await assert.rejects(svc.getCredential('sample'), /Unable to decrypt/);
  assert.throws(() => new PrivacyService(pool, 'invalid'), /PRIVACY_ENCRYPTION_KEY/);
});

test('AI projection strips all unapproved fields and values', () => {
  assert.deepEqual(projectAiContext({attendanceCount: 3, guestCount: 1, rawCalendar: 'synthetic event', receipt: {total: 15}, password: 'synthetic', prepMinutes: 'secret', absenceCount: -1}), {attendanceCount: 3, guestCount: 1});
  assert.deepEqual(projectAiContext(Object.create({attendanceCount: 3})), {});
});
