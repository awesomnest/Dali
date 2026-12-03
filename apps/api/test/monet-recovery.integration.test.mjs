import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import pg from 'pg';

const url=process.env.MONET_RECOVERY_TEST_URL;
test('rebootstrap preserves local stock, fences old pages and exposes unverified records', {skip:!url}, async()=>{
  const {restartFeeds,assertFeedGeneration}=await import('../dist/monet/recovery.js');
  const {processPurchasePage,confirmPurchase,purchaseReviews}=await import('../dist/monet/purchases.js');
  const {processCataloguePage,confirmCatalogue,catalogueReview}=await import('../dist/monet/catalogue.js');
  const {pool}=await import('../dist/auth.js');
  const db=new pg.Client({connectionString:url});await db.connect();
  const actor={id:randomUUID(),email:'recovery@example.invalid',role:'ADMIN',locale:'en'}, lineId=randomUUID(),productId=randomUUID();
  const ingredientId='d4110000-0000-4000-8000-000000000001';
  const line={lineId,lineVersion:2,updatedAt:'2026-12-03T00:00:00Z',deleted:false,receiptId:randomUUID(),productId,variantId:null,classification:'food',quantity:'0.5',unit:'KG',merchantId:null,merchantLabel:null,purchaseDate:'2026-12-03'};
  const product={productId,updatedAt:'2026-12-03T00:00:00Z',deleted:false,name:'Pasta',brand:null,category:{nameEn:'Pasta',nameSk:'Cestoviny'},unit:'KG',variants:[],mappings:[]};
  const page=(item,cursor)=>({items:[item],snapshotWatermark:'snapshot',nextCursor:cursor,hasMore:false});
  const tx=async fn=>{await db.query('BEGIN');try{const result=await fn();await db.query('COMMIT');return result;}catch(e){await db.query('ROLLBACK');throw e;}};
  try {
    await db.query("INSERT INTO users(id,email,password_hash,role) VALUES($1,$2,'test','ADMIN')",[actor.id,actor.email]);
    await db.query('UPDATE household_settings SET "values"=$1',[JSON.stringify({kitchen:{storage:[{name:'Pantry',type:'pantry'}]}})]);
    await tx(()=>processCataloguePage(db,page(product,'catalogue-old'),null));
    await tx(()=>confirmCatalogue(db,productId,{ingredientId,variantId:null,confirmed:true}));
    await tx(()=>processPurchasePage(db,page(line,'purchase-old'),null));
    await tx(()=>confirmPurchase(db,actor,lineId,{ingredientId,variantId:null,location:'Pantry'}));
    await tx(()=>restartFeeds(db));
    assert.equal((await db.query('SELECT count(*)::int AS n FROM monet_sync_cursors')).rows[0].n,0);
    assert.equal((await db.query("SELECT sum(delta)::text AS n FROM inventory_events WHERE source='monet'")).rows[0].n,'500.000000');
    await assert.rejects(tx(()=>assertFeedGeneration(db,0)),/restarted/);
    const stale=(await purchaseReviews())[0]; assert.equal(stale.reason,'recovery-unverified');assert.equal(stale.suggestedIngredientId,null);
    assert.equal((await catalogueReview())[0].recoveryPending,true);
    await assert.rejects(tx(()=>confirmPurchase(db,actor,lineId,{ingredientId,variantId:null,location:'Pantry'})),/not been revalidated/);
    await tx(()=>processPurchasePage(db,page({...line,lineVersion:1},'older'),null));
    assert.equal((await purchaseReviews())[0].recoveryPending,true);
    await tx(()=>processCataloguePage(db,page(product,'catalogue-new'),null));
    await tx(()=>processPurchasePage(db,page(line,'purchase-new'),'older'));
    assert.equal((await catalogueReview())[0].ingredientId,ingredientId);
    assert.equal((await purchaseReviews()).length,0);
    assert.equal((await tx(()=>confirmPurchase(db,actor,lineId,{ingredientId,variantId:null,location:'Pantry'}))).status,'already-applied');
    assert.equal((await db.query("SELECT count(*)::int AS n FROM inventory_events WHERE source='monet'")).rows[0].n,1);
  } finally {await db.end();await pool.end();}
});
