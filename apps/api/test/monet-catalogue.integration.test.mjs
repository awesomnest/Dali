import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import pg from 'pg';
const url=process.env.MONET_CATALOGUE_TEST_URL;
test('catalogue pages preserve explicit mapping and commit cursor atomically', {skip:!url}, async()=>{
  const {processCataloguePage,confirmCatalogue}=await import('../dist/monet/catalogue.js');
  const {pool}=await import('../dist/auth.js');
  const {processPurchasePage,purchaseReviews}=await import('../dist/monet/purchases.js');
  const db=new pg.Client({connectionString:url});await db.connect();
  const productId=randomUUID(), variantId=randomUUID(), mappingId=randomUUID();
  const item={productId,updatedAt:'2026-12-03T00:00:00.000Z',deleted:false,name:'Pasta',brand:'Synthetic',category:{nameEn:'Pasta',nameSk:'Cestoviny'},unit:'KG',variants:[{variantId,name:'Bag',packageSize:'0.500',packageUnit:'KG'}],mappings:[{mappingId,variantId}]};
  const page=(i,c)=>({items:[i],snapshotWatermark:'23',nextCursor:c,hasMore:false});
  const tx=async fn=>{await db.query('BEGIN');try{const result=await fn();await db.query('COMMIT');return result;}catch(e){await db.query('ROLLBACK');throw e;}};
  try {
    await tx(()=>processCataloguePage(db,page(item,'c1'),null));
    const ingredientId='d4110000-0000-4000-8000-000000000001';
    await assert.rejects(tx(()=>confirmCatalogue(db,productId,{ingredientId,variantId:null,confirmed:false})));
    await tx(()=>confirmCatalogue(db,productId,{ingredientId,variantId:null,confirmed:true}));
    const lineId=randomUUID(); const purchase={lineId,lineVersion:1,updatedAt:'2026-12-03T00:00:00.000Z',deleted:false,receiptId:randomUUID(),productId,variantId,classification:'food',quantity:'0.500',unit:'KG',merchantId:null,merchantLabel:null,purchaseDate:'2026-12-03'};
    await tx(()=>processPurchasePage(db,{items:[purchase],snapshotWatermark:'1',nextCursor:'p1',hasMore:false},null));
    assert.equal((await purchaseReviews())[0].suggestedIngredientId,ingredientId);
    await tx(()=>processCataloguePage(db,page(item,'c2'),'c1'));
    await assert.rejects(tx(()=>processCataloguePage(db,page({...item,accountId:randomUUID()},'bad'),'c2')));
    await assert.rejects(tx(()=>processCataloguePage(db,page({...item,name:'Changed without new timestamp'},'bad'),'c2')));
    assert.equal((await db.query("SELECT cursor FROM monet_sync_cursors WHERE feed='catalogue'")).rows[0].cursor,'c2');
    const newer={...item,name:'Edited',updatedAt:'2026-12-03T00:01:00.000Z',variants:[],mappings:[]};
    await tx(()=>processCataloguePage(db,page(newer,'c3'),'c2'));
    let row=(await db.query('SELECT data,ingredient_id FROM monet_catalogue_products WHERE product_id=$1',[productId])).rows[0];
    assert.equal(row.data.name,'Edited');assert.deepEqual(row.data.variants,[]);assert.equal(row.ingredient_id,ingredientId);
    const tombstone={productId,updatedAt:'2026-12-03T00:02:00.000Z',deleted:true};
    await tx(()=>processCataloguePage(db,page(tombstone,'c4'),'c3'));
    row=(await db.query('SELECT data,ingredient_id FROM monet_catalogue_products WHERE product_id=$1',[productId])).rows[0];assert.deepEqual(row.data,tombstone);assert.equal(row.ingredient_id,ingredientId);
    assert.equal((await purchaseReviews())[0].suggestedIngredientId,null);
    await assert.rejects(tx(()=>confirmCatalogue(db,productId,{ingredientId,variantId:null,confirmed:true})));
    await tx(()=>processCataloguePage(db,page(item,'c5'),'c4'));
    assert.equal((await db.query('SELECT data FROM monet_catalogue_products WHERE product_id=$1',[productId])).rows[0].data.deleted,true);
    const other=new pg.Client({connectionString:url});await other.connect();try {
      const competing=async client=>{await client.query('BEGIN');try{await client.query("SELECT pg_advisory_xact_lock(hashtext('dali.household.write'),0)");await processCataloguePage(client,{items:[],snapshotWatermark:'24',nextCursor:'c6',hasMore:false},'c5');await client.query('COMMIT');return 'ok';}catch{await client.query('ROLLBACK');return 'conflict';}};
      assert.deepEqual((await Promise.all([competing(db),competing(other)])).sort(),['conflict','ok']);
    } finally {await other.end();}
  } finally {await db.end();await pool.end();}
});
