import assert from 'node:assert/strict';
import test from 'node:test';
import {
  checkPurchaseBudget, checkStorageRecommendation, defaultKitchen, defaultPurchasing,
  needsStapleReplenishment, parseKitchen, parsePurchasing,
} from '../dist/settings/domain.js';

const customStore = {
  name: 'Synthetic small shop',
  kind: 'opportunistic',
  location: 'Synthetic region',
  onlineUrl: 'https://shop.example.invalid',
  loyalty: 'Optional local membership',
};
const freezer = {
  name: 'Kitchen freezer',
  type: 'freezer',
  capacity: 'Three drawers',
  fullness: 'limited',
  temperature: 'Usually stable',
  seasonalNotes: 'Extra produce in summer',
  limitations: 'Leave room for air circulation',
  preferredCategories: ['Vegetables'],
};

test('HH-004: purchasing preferences work without price history', () => {
  const settings = parsePurchasing({
    ...defaultPurchasing,
    stores: [customStore],
    shoppingDays: [2, 6],
    budget: '100.5',
    bulkExceptions: ['Preserves'],
    staples: [{ name: 'Oats', unit: 'kg', minimum: '1.005' }],
    preferredProducts: [{ product: 'Juice', brand: 'Synthetic Brand', quality: 'Unsweetened', exclusions: ['Added sugar'] }],
  });

  assert.deepEqual(settings.stores, [customStore]);
  assert.deepEqual(settings.shoppingDays, [2, 6]);
  assert.deepEqual(parsePurchasing({
    ...settings,
    shoppingDays: [3, 5],
    stores: [{ ...customStore, kind: 'primary' }],
  }).shoppingDays, [3, 5]);
  assert.deepEqual(settings.preferredProducts[0].exclusions, ['Added sugar']);
  assert.equal(settings.budget, '100.50');
  assert.equal(checkPurchaseBudget(settings, { total: '100.50', currency: 'EUR' }), 'within-budget');
  assert.equal(checkPurchaseBudget(settings, { total: '100.51', currency: 'EUR' }), 'over-budget');
  assert.equal(checkPurchaseBudget(settings, { total: '101', currency: 'EUR', bulkCategory: 'preserves' }), 'bulk-exception');
  assert.equal(checkPurchaseBudget(settings, { total: '101', currency: 'USD', bulkCategory: 'preserves' }), 'currency-mismatch');
  assert.equal(needsStapleReplenishment(settings.staples[0], '1.004'), true);
  assert.equal(needsStapleReplenishment(settings.staples[0], '1.005'), false);
});

test('HH-004: rejects unsupported fields and invalid purchasing values', () => {
  for (const invalid of [
    { priceHistory: [] },
    { shoppingDays: [0] },
    { shoppingDays: [2, 2] },
    { budget: '1.001' },
    { budget: 10 },
    { currency: 'eu' },
    { stores: [{ ...customStore, onlineUrl: 'javascript:alert(1)' }] },
    { stores: [{ ...customStore, onlineUrl: 'https://user:password@shop.example.invalid' }] },
    { staples: [{ name: 'Oats', minimum: '-1', unit: 'kg' }] },
  ]) {
    assert.throws(() => parsePurchasing({ ...defaultPurchasing, ...invalid }), TypeError);
  }
  assert.throws(() => parsePurchasing({}), TypeError);
  assert.deepEqual(parsePurchasing(defaultPurchasing), defaultPurchasing);
});

test('HH-005: qualitative storage and cooking settings apply without physical dimensions', () => {
  const kitchen = parseKitchen({
    ...defaultKitchen,
    equipment: ['Oven'],
    skill: 'Comfortable baking',
    activeMinutes: 20,
    totalMinutes: 40,
    storage: [freezer],
  });
  assert.deepEqual(kitchen.storage[0], freezer);
  assert.deepEqual(kitchen.equipment, ['Oven']);
  assert.equal(kitchen.activeMinutes, 20);
  assert.equal(kitchen.totalMinutes, 40);
  assert.throws(() => parseKitchen({ ...kitchen, activeMinutes: 41 }), TypeError);
  assert.throws(() => parseKitchen({ ...kitchen, storage: [freezer, { ...freezer, name: 'kitchen freezer' }] }), TypeError);
  assert.deepEqual(parseKitchen(defaultKitchen), defaultKitchen);
});

test('HH-005: a full freezer blocks unapproved bulk and freezing recommendations', () => {
  const kitchen = parseKitchen({
    ...defaultKitchen,
    storage: [{ ...freezer, fullness: 'full' }, { ...freezer, name: 'Pantry', type: 'pantry' }],
  });
  for (const kind of ['bulk', 'freezing']) {
    const candidate = { kind, storageName: freezer.name };
    assert.equal(checkStorageRecommendation(kitchen, candidate), 'approval-required');
    assert.equal(checkStorageRecommendation(kitchen, candidate, 'CHILD'), 'approval-required');
    assert.equal(checkStorageRecommendation(kitchen, candidate, 'ADULT'), 'allowed');
    assert.equal(checkStorageRecommendation(kitchen, candidate, 'ADMIN'), 'allowed');
  }
  assert.equal(checkStorageRecommendation(kitchen, { kind: 'freezing', storageName: 'Pantry' }, 'ADULT'), 'storage-unavailable');
  assert.equal(checkStorageRecommendation(kitchen, { kind: 'bulk', storageName: 'Missing storage' }), 'storage-unavailable');
  const updated = parseKitchen({ ...kitchen, storage: [{ ...freezer, fullness: 'available' }] });
  assert.equal(checkStorageRecommendation(updated, { kind: 'freezing', storageName: freezer.name }), 'allowed');
});
