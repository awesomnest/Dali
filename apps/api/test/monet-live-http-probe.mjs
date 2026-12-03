// Run only with a disposable DALI database and a synthetic local MONET server.
// The runner sends the temporary token via stdin; it is never printed.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
let raw=''; for await(const chunk of process.stdin) raw+=chunk; const input=JSON.parse(raw);
const {pool}=await import('../dist/auth.js');
const {PrivacyService}=await import('../dist/privacy/service.js');
const {saveMonetConnection,getFoodPage}=await import('../dist/monet-client.js');
const {parseCataloguePage,processCataloguePage}=await import('../dist/monet/catalogue.js');
const {parsePurchasePage,processPurchasePage,confirmPurchase}=await import('../dist/monet/purchases.js');
const {readPrices,readOffers}=await import('../dist/monet/live-prices.js');
try {
 if(input.mode==='setup') {
  const actor=randomUUID(); await pool.query("INSERT INTO users(id,email,password_hash,role) VALUES($1,$2,'test','ADMIN')",[actor,`${actor}@example.invalid`]);
  const privacy=new PrivacyService(pool,process.env.PRIVACY_ENCRYPTION_KEY);
  await privacy.setConsent('monet',true,actor);
  await saveMonetConnection({origin:input.origin,secret:input.token,approveLocal:true},actor);
  const catalogueRaw=await getFoodPage('catalogue',null), purchasesRaw=await getFoodPage('purchases',null);
  const catalogue=parseCataloguePage(catalogueRaw);
  const purchases=parsePurchasePage(purchasesRaw);
  const prices=await readPrices(getFoodPage,input.productId);
  const offers=await readOffers(getFoodPage);
  assert.ok(catalogue.items.length>=2); assert.ok(purchases.items.length>=2);
  const piece=purchases.items.find(item=>item.unit==='PIECE'); assert.ok(piece);
  const db=await pool.connect();
  try {
   await db.query('BEGIN');
   await processCataloguePage(db,catalogueRaw,null); await processPurchasePage(db,purchasesRaw,null);
   await db.query('UPDATE household_settings SET "values"=$1',[JSON.stringify({kitchen:{storage:[{name:'Pantry',type:'pantry'}]}})]);
   const result=await confirmPurchase(db,{id:actor,email:'test@example.invalid',role:'ADMIN',locale:'en'},piece.lineId,{ingredientId:'d4110000-0000-4000-8000-000000000002',variantId:null,location:'Pantry'});
   assert.equal(result.status,'applied');
   assert.equal((await db.query("SELECT count(*)::int AS n FROM inventory_events WHERE source='monet'")).rows[0].n,1);
   await db.query('COMMIT');
  } catch(error) {await db.query('ROLLBACK');throw error;} finally {db.release();}
  assert.equal(prices.status,'observed'); assert.equal(prices.coverage.count,1); assert.equal(offers.length,1);
  const stored=await pool.query("SELECT ciphertext FROM integration_credentials WHERE provider='monet'");
  assert.equal(stored.rows[0].ciphertext.includes(input.token),false);
 } else { await assert.rejects(getFoodPage('purchases',null),/MONET access revoked/); }
 console.log('synthetic HTTP probe passed');
} finally { await pool.end(); }
