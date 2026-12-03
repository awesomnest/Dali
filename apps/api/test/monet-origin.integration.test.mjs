import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

const databaseUrl=process.env.MONET_BIND_TEST_URL;
test('MONET source remains bound across disconnect and competing setup', {skip:!databaseUrl}, async()=>{
  process.env.DATABASE_URL=databaseUrl;
  process.env.REDIS_URL='redis://:synthetic_redis@127.0.0.1:26379';
  process.env.PRIVACY_ENCRYPTION_KEY=Buffer.alloc(32,7).toString('base64');
  const {pool}=await import('../dist/auth.js');
  const {saveMonetConnection,getMonetConnection}=await import('../dist/monet-client.js');
  const actor=randomUUID();
  try {
    await pool.query("INSERT INTO users(id,email,password_hash,role) VALUES($1,$2,'test','ADMIN')",[actor,`${actor}@example.invalid`]);
    const first={origin:'https://monet-one.example',secret:'synthetic-secret-one',approveLocal:false};
    const other={origin:'https://monet-two.example',secret:'synthetic-secret-two',approveLocal:false};
    await pool.query('CREATE TABLE IF NOT EXISTS monet_sync_cursors(feed text PRIMARY KEY, cursor text NOT NULL)');
    await pool.query("INSERT INTO monet_sync_cursors(feed,cursor) VALUES('purchases','old-cursor')");
    await assert.rejects(saveMonetConnection(first,actor),/source identity unknown/);
    await pool.query("DELETE FROM monet_sync_cursors WHERE feed='purchases'");
    const concurrent=await Promise.allSettled([saveMonetConnection(first,actor),saveMonetConnection(other,actor)]);
    assert.equal(concurrent.filter(x=>x.status==='fulfilled').length,1);
    assert.equal(concurrent.filter(x=>x.status==='rejected').length,1);
    const selected=await getMonetConnection();assert.ok(selected);
    const rotated={...selected,secret:'synthetic-secret-rotated'};
    await saveMonetConnection(rotated,actor);assert.deepEqual(await getMonetConnection(),rotated);
    await saveMonetConnection(null,actor);assert.equal(await getMonetConnection(),null);
    const wrong=selected.origin===first.origin ? other:first;
    await assert.rejects(saveMonetConnection(wrong,actor),/source origin cannot be changed/);
    await saveMonetConnection(rotated,actor);assert.deepEqual(await getMonetConnection(),rotated);
    const rows=await pool.query("SELECT ciphertext FROM integration_credentials WHERE provider IN ('monet','monet-source')");
    assert.equal(rows.rowCount,2);assert.ok(rows.rows.every(row=>!row.ciphertext.includes('synthetic-secret')));
  } finally {await pool.end();}
});
