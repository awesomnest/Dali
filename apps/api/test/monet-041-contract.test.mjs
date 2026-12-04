import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

// Captured from MONET 0.4.1 (92e4695) food-service.e2e-spec.ts on disposable
// PostgreSQL/Redis; opaque cursors and watermarks are replaced with placeholders.
const fixture=JSON.parse(await readFile(new URL('./fixtures/monet-041-generated.json',import.meta.url),'utf8'));
test('MONET 0.4.1 synthetic service responses conform to DALI readers', async()=>{
  const {parseCataloguePage}=await import('../dist/monet/catalogue.js');
  const {parsePurchasePage}=await import('../dist/monet/purchases.js');
  const {readPrices,readOffers}=await import('../dist/monet/live-prices.js');
  const {pool}=await import('../dist/auth.js');
  try {
    assert.equal(parseCataloguePage(fixture.catalogue).items.length,fixture.catalogue.items.length);
    assert.equal(parsePurchasePage(fixture.purchases).items.length,fixture.purchases.items.length);
    const request=async feed=>structuredClone(fixture[feed]);
    const prices=await readPrices(request,fixture.productId);
    assert.equal(prices.status,'observed');
    assert.equal(prices.coverage.count,1);
    const offers=await readOffers(request);
    assert.equal(offers.length,1);
    assert.equal(offers[0].loyaltyTerms,'Fixture points');
  } finally {await pool.end();}
});

test('MONET 0.4.1 generated OpenAPI declares scoped food routes and strict responses', async()=>{
  const spec=JSON.parse(await readFile(new URL('./fixtures/monet-041-openapi-food.json',import.meta.url),'utf8'));
  assert.equal(spec.info.version,'0.4.1');
  assert.deepEqual(spec.securitySchemes.foodServiceBearer,{scheme:'bearer',bearerFormat:'MONET food service token',type:'http'});
  for(const name of ['capabilities','catalogue','purchases','prices','offers']) {
    const route=spec.paths[`/api/v1/service/food/${name}`].get;
    assert.deepEqual(route.security,[{foodServiceBearer:[]}]);
    assert.equal(route.responses['200'].content['application/json'].schema.additionalProperties,false);
  }
});
