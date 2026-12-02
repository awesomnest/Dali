import { test } from 'node:test';
import assert from 'node:assert/strict';
import { batchAmount, batchSafety, validateBatchDates, validateConfidence } from '../dist/inventory/batch.js';

const now = new Date('2026-12-02T12:00:00Z');

test('prepared batch use windows preserve absolute instants and flag missing or expired guidance', () => {
  assert.equal(batchSafety('2026-12-01T10:00:00Z', '2026-12-03T10:00:00Z', now), 'within-window');
  assert.equal(batchSafety('2026-12-01T11:00:00+01:00', '2026-12-02T12:00:00Z', now), 'expired');
  assert.equal(batchSafety('2026-12-01T10:00:00Z', null, now), 'unverifiable');
  assert.equal(batchSafety('2026-02-30T10:00:00Z', null, now), 'unverifiable');
  assert.throws(() => validateBatchDates('2026-12-01T10:00:00', null, now));
  assert.throws(() => validateBatchDates('2026-12-03T10:00:00Z', null, now));
  assert.throws(() => validateBatchDates('2026-12-01T10:00:00Z', '2026-11-30T10:00:00Z', now));
});

test('confidence remains explicit and estimates require an uncertainty description', () => {
  for (const confidence of ['exact', 'unknown']) assert.doesNotThrow(() => validateConfidence(confidence, ''));
  assert.doesNotThrow(() => validateConfidence('estimated', 'about one cup'));
  assert.throws(() => validateConfidence('estimated', '  '));
  assert.throws(() => validateConfidence('certain', ''));
  assert.throws(() => validateConfidence('exact', null));
});

test('decimal quantities preserve exact millionths across splits and partial use', () => {
  const produced = batchAmount('4.125');
  const fridge = batchAmount('1.125');
  const freezer = batchAmount('3');
  assert.equal(fridge + freezer, produced);
  assert.equal(freezer - batchAmount('0.625'), batchAmount('2.375'));
  assert.throws(() => batchAmount('1.0000001'));
  assert.throws(() => batchAmount('-1'));
  assert.throws(() => batchAmount('NaN'));
  assert.throws(() => batchAmount('100000000000000'));
  assert.equal(batchAmount('99999999999999.999999'), 99999999999999999999n);
});
