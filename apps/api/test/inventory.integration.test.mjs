import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { cp, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const ownerUrl = process.env.INVENTORY_TEST_OWNER_URL;
const runtimeUrl = process.env.INVENTORY_TEST_RUNTIME_URL;
const redisUrl = process.env.INVENTORY_TEST_REDIS_URL;
const repository = fileURLToPath(new URL('../../../', import.meta.url));
const api = fileURLToPath(new URL('../', import.meta.url));

function migrate(...args) {
  return execFileSync('npm', ['run', 'migrate', '--workspace', '@dali/api', '--', ...args], {
    cwd: repository, env: { ...process.env, DATABASE_URL: ownerUrl }, encoding: 'utf8',
  });
}

async function migrateE21() {
  const stage = await mkdtemp(join(tmpdir(), 'dali-e11-migrations-'));
  try {
    await mkdir(join(stage, 'migrations'));
    await cp(join(api, 'prisma/schema.prisma'), join(stage, 'schema.prisma'));
    for (const name of ['migration_lock.toml', '20261202000000_initial', '20261202030000_server_claim', '20261202040000_household', '20261202050000_settings', '20261202060000_catalogue']) {
      await cp(join(api, 'prisma/migrations', name), join(stage, 'migrations', name), { recursive: true });
    }
    const config = join(stage, 'prisma.config.ts');
    await writeFile(config, "export default { schema: 'schema.prisma', migrations: { path: 'migrations' }, datasource: { url: process.env.DATABASE_URL } };\n");
    migrate('--config', config);
  } finally {
    await rm(stage, { recursive: true, force: true });
  }
}

async function availablePort() {
  const listener = createServer();
  await new Promise(resolve => listener.listen(0, '127.0.0.1', resolve));
  const port = listener.address().port;
  await new Promise(resolve => listener.close(resolve));
  return port;
}

function client(base, cookies = {}) {
  const jar = { ...cookies };
  return async (path, method = 'GET', body, csrf = true) => {
    const headers = { cookie: Object.entries(jar).map(([key, value]) => `${key}=${value}`).join('; ') };
    if (csrf && method !== 'GET' && jar.dali_csrf) headers['x-csrf-token'] = jar.dali_csrf;
    if (body !== undefined) headers['content-type'] = 'application/json';
    const response = await fetch(base + path, { method, headers, body: JSON.stringify(body) });
    for (const cookie of response.headers.getSetCookie()) {
      const [pair] = cookie.split(';');
      const [key, value] = pair.split('=');
      jar[key] = value;
    }
    return { status: response.status, data: await response.json() };
  };
}

async function seedSession(owner, role) {
  const id = randomUUID();
  const access = createHash('sha256').update(id).digest('hex');
  const digest = value => createHash('sha256').update(value).digest('hex');
  await owner.query('INSERT INTO users (id,email,password_hash,role) VALUES ($1,$2,$3,$4)',
    [id, role.toLowerCase() + '@example.invalid', 'unused-test-session-hash', role]);
  await owner.query(`
    INSERT INTO auth_sessions (id,family_id,user_id,token_hash,access_hash,access_expires_at,expires_at,family_expires_at)
    VALUES ($1,$2,$3,$4,$5,now()+interval '15 minutes',now()+interval '7 days',now()+interval '30 days')`,
  [randomUUID(), randomUUID(), id, digest(randomUUID()), digest(access)]);
  return { id, access };
}

async function startServer() {
  const port = await availablePort();
  const base = `http://127.0.0.1:${port}`;
  const server = spawn(process.execPath, ['dist/main.js'], {
    cwd: api,
    env: {
      ...process.env, DATABASE_URL: runtimeUrl, REDIS_URL: redisUrl, API_HOST: '127.0.0.1', API_PORT: String(port),
      NODE_ENV: 'test', COOKIE_SECURE: 'false', PRIVACY_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString('base64'),
    },
    stdio: 'ignore',
  });

  for (let attempt = 0; attempt < 100; attempt++) {
    try { if ((await fetch(base + '/ready')).ok) return { base, server }; } catch { /* Starting. */ }
    if (server.exitCode !== null) break;
    await delay(100);
  }
  server.kill('SIGTERM');
  throw new Error('API did not start');
}

test('E2.1 upgrade, append-only stock, retries, reservations and prepared batches', { skip: !ownerUrl || !runtimeUrl || !redisUrl, timeout: 90000 }, async () => {
  const owner = new pg.Client({ connectionString:ownerUrl }); const runtime = new pg.Client({connectionString:runtimeUrl}); let server;
  try {
    await owner.connect(); await migrateE21();
    const adult=await seedSession(owner,'ADULT'), child=await seedSession(owner,'CHILD');
    const member=randomUUID();
    await owner.query(`INSERT INTO household_members (id,name,age_group,portion_equivalent,meal_participation,dietary_constraints,dietary_preferences) VALUES ($1,'Existing','adult',1,'{}','{}','{}')`,[member]);
    await owner.query(`UPDATE household_settings SET "values"=$1`,[JSON.stringify({kitchen:{storage:[{name:'Fridge',type:'fridge'},{name:'Freezer',type:'freezer'}]}})]);
    assert.match(migrate(),/20261202070000_inventory/);
    assert.equal((await owner.query('SELECT name FROM household_members WHERE id=$1',[member])).rows[0].name,'Existing');
    assert.equal((await owner.query("SELECT data->>'nameEn' AS name FROM catalogue_ingredients WHERE id='d4110000-0000-4000-8000-000000000001'")).rows[0].name,'Pasta');
    execFileSync(process.execPath,['deploy/postgres/grant-runtime.mjs'],{cwd:repository,env:{...process.env,DATABASE_URL:ownerUrl}});
    await runtime.connect();
    await assert.rejects(runtime.query('DELETE FROM inventory_events'),{code:'42501'});
    await assert.rejects(runtime.query('UPDATE prepared_batch_events SET reason=reason'),{code:'42501'});
    const live=await startServer(); server=live.server;
    const user=client(live.base,{dali_session:adult.access}), restricted=client(live.base,{dali_session:child.access});
    await user('/auth/csrf'); await restricted('/auth/csrf');
    assert.equal((await restricted('/inventory/balances')).status,403);
    const item={ingredientId:'d4110000-0000-4000-8000-000000000001',variantId:null,location:'Fridge',unit:'g'};
    const opening={idempotencyKey:'open-1',kind:'opening',...item,quantity:'1000',confidence:'estimated',uncertainty:'rough weight',reason:'count',source:'manual'};
    const first=await user('/inventory/events','POST',opening); assert.equal(first.status,201,JSON.stringify(first));
    assert.deepEqual(await user('/inventory/events','POST',opening),first);
    assert.equal((await user('/inventory/events','POST',{...opening,quantity:'900'})).status,409);
    assert.equal((await owner.query("SELECT count(*)::int AS n FROM audit_events WHERE action='inventory.event'")).rows[0].n,1);
    assert.equal((await user('/inventory/events','POST',{...opening,idempotencyKey:'bad-unit',unit:'l',quantity:'1'})).status,400);
    assert.equal((await user('/inventory/events','POST',{...opening,idempotencyKey:'overflow',unit:'kg',quantity:'99999999999999'})).status,400);
    assert.equal((await user('/inventory/events','POST',{...opening,idempotencyKey:'missing-uncertainty',uncertainty:''})).status,400);
    assert.equal((await user('/catalogue/ingredients/'+item.ingredientId+'/merge','POST',{targetId:'d4110000-0000-4000-8000-000000000002'})).status,400);
    const storage = name => ({name,type:name==='Fridge'?'fridge':'freezer',capacity:'',fullness:'available',temperature:'',seasonalNotes:'',limitations:'',preferredCategories:[]});
    const settings = {equipment:[],skill:'',activeMinutes:null,totalMinutes:null,storage:[storage('Freezer')]};
    assert.equal((await user('/household/settings/household','PATCH',{revision:0,values:{kitchen:settings}})).status,409);
    const converted=await user('/inventory/events','POST',{...opening,idempotencyKey:'convert-1',quantity:'0.1',unit:'kg',confidence:'exact',uncertainty:''});
    assert.equal(converted.status,201,JSON.stringify(converted));
    const deduction={kind:'consumption',...item,quantity:'700',confidence:'estimated',uncertainty:'rough weight',reason:'used',source:'manual'};
    const concurrent=await Promise.all([user('/inventory/events','POST',{...deduction,idempotencyKey:'use-1'}),user('/inventory/events','POST',{...deduction,idempotencyKey:'use-2'})]);
    assert.deepEqual(concurrent.map(v=>v.status).sort(),[201,409]);
    const correction=await user('/inventory/events','POST',{idempotencyKey:'correction-1',kind:'correction',...item,quantity:'100',confidence:'exact',uncertainty:'',reason:'recount',source:'manual',compensatesId:first.data.id});
    assert.equal(correction.status,201,JSON.stringify(correction));
    const reservation=await user('/inventory/reservations','POST',{idempotencyKey:'reserve-1',...item,quantity:'100',reason:'plan'}); assert.equal(reservation.status,201);
    const move=await user('/inventory/transfers','POST',{idempotencyKey:'move-1',ingredientId:item.ingredientId,variantId:null,fromLocation:'Fridge',toLocation:'Freezer',unit:'g',quantity:'200',reason:'move'});
    assert.equal(move.status,201,JSON.stringify(move));
    let rows=(await user('/inventory/balances')).data;
    assert.equal(rows.find(r=>r.location==='Fridge').quantity,'300.000000');
    assert.equal(rows.find(r=>r.location==='Fridge').available,'200.000000');
    assert.equal(rows.find(r=>r.location==='Freezer').quantity,'200.000000');
    assert.deepEqual(rows.find(r=>r.location==='Freezer').uncertainty,['rough weight']);
    const release={idempotencyKey:'release-1',reason:'cancel'};
    assert.equal((await user('/inventory/reservations/'+reservation.data.id+'/release','POST',release)).status,201);
    assert.equal((await user('/inventory/reservations/'+reservation.data.id+'/release','POST',release)).status,201);
    assert.equal((await user('/inventory/reservations')).data.length,0);
    const preparedAt='2026-01-02T10:00:00.000Z';
    const invalidBatch=await user('/inventory/batches','POST',{idempotencyKey:'invalid-date',name:'Synthetic',actualYield:'10',unit:'g',preparedAt:'2026-02-30T10:00:00Z',source:'manual',location:'Fridge',storageMethod:'fridge',consumeBy:null,confidence:'exact',uncertainty:''});
    assert.equal(invalidBatch.status,400);
    const batch=await user('/inventory/batches','POST',{idempotencyKey:'batch-1',name:'Synthetic roast',actualYield:'10',unit:'g',preparedAt,source:'manual',location:'Fridge',storageMethod:'fridge',consumeBy:null,confidence:'exact',uncertainty:''});
    assert.equal(batch.status,201,JSON.stringify(batch)); assert.equal(batch.data.safety,'unverifiable');
    const id=batch.data.id;
    const split=await user(`/inventory/batches/${id}/operations`,'POST',{idempotencyKey:'split-1',kind:'transfer',fromLocation:'Fridge',toLocation:'Freezer',quantity:'4',reason:'store'});
    assert.equal(split.status,201,JSON.stringify(split)); assert.equal(split.data.preparedAt,preparedAt);
    const used=await user(`/inventory/batches/${id}/operations`,'POST',{idempotencyKey:'use-batch-1',kind:'consume',fromLocation:'Freezer',quantity:'1.5',reason:'dish'});
    assert.equal(used.status,201,JSON.stringify(used)); assert.equal(used.data.locations.find(x=>x.location==='Freezer').quantity,'2.500000');
    assert.equal(used.data.preparedAt,preparedAt);
    assert.equal((await user(`/inventory/batches/${id}/operations`)).data.length,4);
    assert.equal((await user(`/inventory/batches/${id}/operations`,'POST',{idempotencyKey:'overuse',kind:'consume',fromLocation:'Freezer',quantity:'3',reason:'too much'})).status,409);
    assert.equal((await user(`/inventory/batches/${id}/operations`,'POST',{idempotencyKey:'invalid-time',kind:'consume',fromLocation:'Freezer',quantity:'1',reason:'bad date',occurredAt:'2026-02-30T10:00:00Z'})).status,400);
    assert.equal((await user(`/inventory/batches/${id}/operations`,'POST',{idempotencyKey:'discard-part',kind:'discard',fromLocation:'Freezer',quantity:'2.5',reason:'discard'})).data.status,'available');
    assert.equal((await user(`/inventory/batches/${id}/operations`,'POST',{idempotencyKey:'consume-rest',kind:'consume',fromLocation:'Fridge',quantity:'6',reason:'finish'})).data.status,'consumed');
    const wasteBatch=await user('/inventory/batches','POST',{idempotencyKey:'batch-waste',name:'Synthetic sauce',actualYield:'1',unit:'g',preparedAt,source:'manual',location:'Fridge',storageMethod:'fridge',consumeBy:null,confidence:'exact',uncertainty:''});
    assert.equal((await user(`/inventory/batches/${wasteBatch.data.id}/operations`,'POST',{idempotencyKey:'waste-all',kind:'discard',fromLocation:'Fridge',quantity:'1',reason:'discard'})).data.status,'discarded');
    rows=(await user('/inventory/balances')).data;
    assert.equal(rows.find(r=>r.location==='Freezer').quantity,'200.000000');
    await owner.query('REVOKE INSERT ON audit_events FROM dali_runtime');
    assert.equal((await user('/inventory/events','POST',{...opening,idempotencyKey:'rollback',quantity:'1'})).status,500);
    assert.equal((await owner.query("SELECT COUNT(*)::int AS n FROM inventory_commands WHERE key='rollback'")).rows[0].n,0);
  } finally { if(server) server.kill('SIGTERM'); await Promise.all([owner.end(),runtime.end()]); }
});
