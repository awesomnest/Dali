import { test } from 'node:test';
import assert from 'node:assert/strict';
import { projectMonetPrice, unavailablePriceAssessment } from '../dist/monet-price.js';

test('price boundary preserves units, currency, dates and loyalty terms', () => {
  const price = {productId:'d4110000-0000-4000-8000-000000000001',amount:'2.49',currency:'EUR',quantity:'500',unit:'g',packageSize:'500 g',promotionStart:'2026-12-01',promotionEnd:'2026-12-07',loyaltyTerms:'Card required'};
  assert.deepEqual(projectMonetPrice(price),price);
  assert.throws(() => projectMonetPrice({...price,accountId:'private'}));
  assert.throws(() => projectMonetPrice({...price,unit:'unknown'}));
  assert.throws(() => projectMonetPrice({...price,promotionEnd:'2026-11-30'}));
  assert.equal(unavailablePriceAssessment.status,'unknown');
  assert.equal(unavailablePriceAssessment.history,null);
});
