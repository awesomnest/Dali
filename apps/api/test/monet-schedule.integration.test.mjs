import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
const url=process.env.MONET_SCHEDULE_TEST_URL;
test('scheduled MONET sync is opt-in, serialized, audited and cancelled before commit', {skip:!url}, async()=>{
 process.env.DATABASE_URL=url;
 process.env.REDIS_URL='redis://:synthetic_redis@127.0.0.1:26379';
 process.env.PRIVACY_ENCRYPTION_KEY=Buffer.alloc(32,7).toString('base64');
 const {pool}=await import('../dist/auth.js');
 const {saveMonetConnection}=await import('../dist/monet-client.js');
 const {scheduledTick,writeSchedule,readSchedule}=await import('../dist/monet/schedule.js');
 const actor=randomUUID();
 const transaction=async fn=>{const db=await pool.connect();try{await db.query('BEGIN');const value=await fn(db);await db.query('COMMIT');return value;}catch(e){await db.query('ROLLBACK');throw e;}finally{db.release();}};
 const empty={items:[],snapshotWatermark:'watermark',nextCursor:'cursor',hasMore:false};
 try {
  await pool.query("INSERT INTO users(id,email,password_hash,role) VALUES($1,$2,'test','ADMIN')",[actor,`${actor}@example.invalid`]);
  assert.deepEqual(await readSchedule(),{enabled:false,intervalMinutes:60});
  let calls=0;assert.equal(await scheduledTick(async()=>{calls++;return empty;}),false);assert.equal(calls,0);
  await assert.rejects(transaction(db=>writeSchedule(db,actor,{enabled:true,intervalMinutes:60})));
  await pool.query("INSERT INTO privacy_consents(scope,enabled,updated_by) VALUES('monet',true,$1)",[actor]);
  await saveMonetConnection({origin:'https://synthetic.example',secret:'synthetic-secret',approveLocal:false},actor);
  await transaction(db=>writeSchedule(db,actor,{enabled:true,intervalMinutes:15}));
  let release,started;const waiting=new Promise(resolve=>{release=resolve;});const entered=new Promise(resolve=>{started=resolve;});
  const blocked=scheduledTick(async()=>{started();await waiting;return empty;});await entered;
  assert.equal(await scheduledTick(async()=>empty),false);
  await transaction(db=>writeSchedule(db,actor,{enabled:false,intervalMinutes:15}));release();assert.equal(await blocked,false);
  assert.equal((await pool.query('SELECT count(*)::int AS n FROM monet_sync_cursors')).rows[0].n,0);
  await transaction(db=>writeSchedule(db,actor,{enabled:true,intervalMinutes:15}));
  assert.equal(await scheduledTick(async()=>empty),true);
  assert.equal((await pool.query('SELECT count(*)::int AS n FROM monet_sync_cursors')).rows[0].n,2);
  assert.equal((await pool.query("SELECT count(*)::int AS n FROM audit_events WHERE action IN ('monet.catalogue.scheduled','monet.purchases.scheduled')")).rows[0].n,2);
  await saveMonetConnection(null,actor);assert.equal((await readSchedule()).enabled,false);
 } finally {await pool.end();}
});
