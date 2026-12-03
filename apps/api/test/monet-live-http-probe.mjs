// Run only with a disposable DALI database and a synthetic local MONET server.
// The runner sends the temporary token via stdin; it is never printed.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
let raw=''; for await(const chunk of process.stdin) raw+=chunk; const input=JSON.parse(raw);
const {pool}=await import('../dist/auth.js');
const {PrivacyService}=await import('../dist/privacy/service.js');
const {saveMonetConnection,getFoodPage}=await import('../dist/monet-client.js');
const {parseCataloguePage}=await import('../dist/monet/catalogue.js');
const {parsePurchasePage}=await import('../dist/monet/purchases.js');
const {readPrices,readOffers}=await import('../dist/monet/live-prices.js');
try {
 if(input.mode==='setup') {
  const actor=randomUUID(); await pool.query("INSERT INTO users(id,email,password_hash,role) VALUES($1,$2,'test','ADMIN')",[actor,`${actor}@example.invalid`]);
  const privacy=new PrivacyService(pool,process.env.PRIVACY_ENCRYPTION_KEY);
  await privacy.setConsent('monet',true,actor);
  await saveMonetConnection({origin:input.origin,secret:input.token,approveLocal:true},actor);
  const catalogue=parseCataloguePage(await getFoodPage('catalogue',null));
  const purchases=parsePurchasePage(await getFoodPage('purchases',null));
  const prices=await readPrices(getFoodPage,input.productId);
  const offers=await readOffers(getFoodPage);
  assert.ok(catalogue.items.length>=2); assert.ok(purchases.items.length>=2);
  assert.equal(prices.status,'observed'); assert.equal(prices.coverage.count,1); assert.equal(offers.length,1);
  const stored=await pool.query("SELECT ciphertext FROM integration_credentials WHERE provider='monet'");
  assert.equal(stored.rows[0].ciphertext.includes(input.token),false);
 } else { await assert.rejects(getFoodPage('purchases',null),/MONET access revoked/); }
 console.log('synthetic HTTP probe passed');
} finally { await pool.end(); }
