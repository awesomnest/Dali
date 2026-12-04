import {test} from 'node:test';
import assert from 'node:assert/strict';
import {normalizeFoodLine,reconcile,versionDelta} from '../dist/monet/reconciliation.js';

const line={externalId:'receipt:1:line:2',version:'1',productId:'pasta',quantity:'0.5',unit:'kg',purchasedOn:'2026-12-01',storeId:'store-a',deleted:false};
test('allowlist rejects financial fields and ambiguous units',()=>{
  assert.deepEqual(normalizeFoodLine(line),line);
  assert.throws(()=>normalizeFoodLine({...line,accountId:'private'}));
  assert.throws(()=>normalizeFoodLine({...line,unit:'package'}));
});
test('stable linkage and cautious exact matching avoid unrelated same-day purchases',()=>{
  const purchase={id:'local-1',productId:'pasta',quantity:'500',unit:'g',purchasedOn:'2026-12-01',storeId:'store-a'};
  assert.deepEqual(reconcile(line,[purchase]),{kind:'linked',purchaseId:'local-1'});
  assert.equal(reconcile(line,[purchase,{...purchase,id:'local-2'}]).kind,'review');
  assert.equal(reconcile(line,[{...purchase,storeId:'store-b'}]).kind,'new');
  assert.deepEqual(reconcile(line,[{...purchase,externalId:line.externalId,quantity:'100',storeId:'store-b'}]),{kind:'linked',purchaseId:'local-1'});
});
test('corrections and deletions produce compensating deltas in millionths',()=>{
  assert.equal(versionDelta(null,line),500000000n);
  assert.equal(versionDelta(line,{...line,version:'2',quantity:'0.75'}),250000000n);
  assert.equal(versionDelta(line,{...line,version:'3',deleted:true}),-500000000n);
  assert.throws(()=>versionDelta(line,{...line,unit:'ml'}));
});
