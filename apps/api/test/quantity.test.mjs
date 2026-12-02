import { test } from 'node:test';
import assert from 'node:assert/strict';
import { convertQuantity, applyYield, scaleQuantity } from '../dist/catalogue/quantity.js';

const round = { precision: 3, rounding: 'half-up' };

test('CAT-003 converts mass and volume exactly and rounds explicitly', () => {
  assert.deepEqual(convertQuantity('1.25', 'kg', 'g', round), { value: '1250.000', unit: 'g', approximate: false, uncertainty: [] });
  assert.equal(convertQuantity('250', 'ml', 'l', round).value, '0.250');
  assert.equal(convertQuantity('1', 'g', 'kg', { precision: 2, rounding: 'up' }).value, '0.01');
  assert.equal(convertQuantity('1', 'g', 'kg', { precision: 2, rounding: 'down' }).value, '0.00');
  assert.throws(() => convertQuantity('1', 'g', 'ml', round), /Density/);
  assert.throws(() => convertQuantity('1', 'piece', 'g', round), /Piece weight/);
  assert.throws(() => convertQuantity('1', 'oz', 'g', round), /Unknown unit/);
});

test('CAT-003 uses ingredient-specific egg and garlic estimates and household corrections', () => {
  const egg = { pieceWeightGrams: { value: '60', uncertainty: 'approximately 55–65 g per egg' } };
  assert.deepEqual(convertQuantity('2.5', 'piece', 'g', { ...round, context: egg }), {
    value: '150.000', unit: 'g', approximate: true, uncertainty: ['approximately 55–65 g per egg'],
  });
  const garlic = { pieceWeightGrams: { value: '3', uncertainty: 'estimated clove weight' } };
  assert.equal(convertQuantity('4', 'piece', 'g', { ...round, context: garlic }).value, '12.000');
  garlic.pieceWeightGrams.value = '4.5';
  assert.equal(convertQuantity('4', 'piece', 'g', { ...round, context: garlic }).value, '18.000');
  const oil = { densityGramsPerMl: { value: '0.92', uncertainty: 'density varies by oil' } };
  assert.equal(convertQuantity('100', 'ml', 'g', { ...round, context: oil }).value, '92.000');
  assert.equal(convertQuantity('92', 'g', 'ml', { ...round, context: oil }).value, '100.000');
});

test('CAT-003 whole chicken yield preserves uncertainty and validates factors', () => {
  const edible = applyYield('1800', { value: '0.65', uncertainty: 'bone and trim vary' }, round);
  assert.deepEqual(edible, { value: '1170.000', approximate: true, uncertainty: ['bone and trim vary'] });
  const cooked = applyYield(edible.value, { value: '0.75', uncertainty: 'cooking loss varies' }, round);
  assert.equal(cooked.value, '877.500');
  assert.throws(() => applyYield('100', { value: '1.01', uncertainty: 'invalid' }, round), /exceed one/);
});

test('CAT-003 supports fractional portions and explicit nonlinear quantities', () => {
  assert.equal(scaleQuantity('100', '4', '2.5', { mode: 'linear' }, round).value, '62.500');
  assert.equal(scaleQuantity('1', '3', '1', { mode: 'linear' }, round).value, '0.333');
  const scaling = { mode: 'nonlinear', note: 'Use a whole egg', overrideQuantity: '1' };
  assert.deepEqual(scaleQuantity('1', '4', '2', scaling, round), { value: '1.000', scaling });
  assert.throws(() => scaleQuantity('1', '0', '2', { mode: 'linear' }, round), /positive/);
});
