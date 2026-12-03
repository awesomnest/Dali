import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import pg from 'pg';

const url=process.env.MONET_PURCHASE_TEST_URL;
test('purchase pages, replay, correction and tombstone are atomic', {skip:!url}, async()=>{
  const {processPurchasePage,confirmPurchase}=await import('../dist/monet/purchases.js');
  const {pool}=await import('../dist/auth.js');
  const db=new pg.Client({connectionString:url}); await db.connect();
  const actor={id:randomUUID(),email:'monet-test@example.invalid',role:'ADMIN',locale:'en'};
  const lineId=randomUUID(), ingredientId='d4110000-0000-4000-8000-000000000001';
  const item={lineId,lineVersion:1,updatedAt:'2026-12-03T00:00:00Z',deleted:false,receiptId:randomUUID(),productId:randomUUID(),variantId:null,classification:'food',quantity:'0.5',unit:'KG',merchantId:null,merchantLabel:null,purchaseDate:'2026-12-03'};
  const page=(i,c)=>({items:[i],snapshotWatermark:'watermark',nextCursor:c,hasMore:false});
  const tx=async fn=>{await db.query('BEGIN');try{const result=await fn();await db.query('COMMIT');return result;}catch(e){await db.query('ROLLBACK');throw e;}};
  try {
    await db.query("INSERT INTO users(id,email,password_hash,role) VALUES($1,$2,'test','ADMIN')",[actor.id,actor.email]);
    await db.query('UPDATE household_settings SET "values"=$1',[JSON.stringify({kitchen:{storage:[{name:'Pantry',type:'pantry'}]}})]);
    await tx(()=>processPurchasePage(db,page(item,'c1'),null));
    await assert.rejects(tx(()=>processPurchasePage(db,page({...item,quantity:'0.6'},'bad'),'c1')));
    assert.equal((await db.query('SELECT cursor FROM monet_sync_cursors')).rows[0].cursor,'c1');
    await tx(()=>processPurchasePage(db,page(item,'c2'),'c1'));
    await tx(()=>confirmPurchase(db,actor,lineId,{ingredientId,variantId:null,location:'Pantry'}));
    await tx(()=>confirmPurchase(db,actor,lineId,{ingredientId,variantId:null,location:'Pantry'}));
    const correction={...item,lineVersion:2,quantity:'0.75'};
    await tx(()=>processPurchasePage(db,page(correction,'c3'),'c2'));
    await tx(()=>confirmPurchase(db,actor,lineId,{ingredientId,variantId:null,location:'Pantry'}));
    await tx(()=>processPurchasePage(db,page({lineId,lineVersion:3,updatedAt:'2026-12-03T01:00:00Z',deleted:true},'c4'),'c3'));
    await tx(()=>confirmPurchase(db,actor,lineId,{ingredientId,variantId:null,location:'Pantry'}));
    const events=(await db.query("SELECT kind,delta::text,compensates_id FROM inventory_events WHERE source='monet' ORDER BY created_at,id")).rows;
    assert.equal(events.length,3); assert.deepEqual(events.map(e=>e.delta),['500.000000','250.000000','-750.000000']);
    assert.equal(events[1].kind,'correction');assert.ok(events[1].compensates_id);
    const balance=await db.query('SELECT SUM(delta)::text AS balance FROM inventory_events WHERE source=$1',['monet']);assert.equal(balance.rows[0].balance,'0.000000');
    const other=new pg.Client({connectionString:url}); await other.connect();
    try {
      const competing=async client=>{await client.query('BEGIN');try{await client.query("SELECT pg_advisory_xact_lock(hashtext('dali.household.write'),0)");await processPurchasePage(client,{items:[],snapshotWatermark:'watermark',nextCursor:'c5',hasMore:false},'c4');await client.query('COMMIT');return 'ok';}catch{await client.query('ROLLBACK');return 'conflict';}};
      const outcomes=await Promise.all([competing(db),competing(other)]); assert.deepEqual(outcomes.sort(),['conflict','ok']);
    } finally {await other.end();}
  } finally {await db.end();await pool.end();}
});
