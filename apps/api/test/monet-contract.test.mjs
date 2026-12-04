import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {capabilityStatus,projectPriceHistory,projectOffers} from '../dist/monet/contract.js';

const fixture=JSON.parse(readFileSync(new URL('./fixtures/monet-a127ba4-price-offer.json',import.meta.url)));
test('pinned price response projects only food price data and unknown coverage',()=>{
  const projected=projectPriceHistory(fixture.priceHistory);
  assert.equal(projected.coverage,'observed');
  assert.equal(projected.items[0].normalizedUnitPrice,'2.5000');
  assert.equal(JSON.stringify(projected).includes('private-receipt'),false);
  assert.equal(projectPriceHistory({...fixture.priceHistory,items:[]}).coverage,'unknown');
});
test('offer boundary keeps package, dates and loyalty terms',()=>{
  const offer=projectOffers(fixture.offers).items[0];
  assert.equal(offer.sizeAmount,'500'); assert.equal(offer.loyaltyProgram,'Synthetic card');
  assert.equal(offer.validTo,'2026-12-07');
});
test('schema drift, disconnected and unsupported capabilities fail closed',()=>{
  assert.throws(()=>projectPriceHistory({...fixture.priceHistory,items:[{id:'line-1'}]}));
  assert.throws(()=>projectOffers({...fixture.offers,items:[{id:'offer-1'}]}));
  assert.equal(capabilityStatus('priceHistory',false,false).reason,'disconnected');
  assert.equal(capabilityStatus('offers',true,false).available,false);
  assert.equal(capabilityStatus('coverage',true,true).reason,'coverage endpoint unavailable');
});
