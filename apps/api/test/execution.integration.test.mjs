import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { cp, mkdir, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const ownerUrl = process.env.PREPARATION_TEST_OWNER_URL;
const runtimeUrl = process.env.PREPARATION_TEST_RUNTIME_URL;
const redisUrl = process.env.PREPARATION_TEST_REDIS_URL;
const repository = fileURLToPath(new URL('../../../', import.meta.url));
const api = fileURLToPath(new URL('../', import.meta.url));

function migrate(...args) {
  return execFileSync('npm', ['run', 'migrate', '--workspace', '@dali/api', '--', ...args], {
    cwd: repository, env: { ...process.env, DATABASE_URL: ownerUrl }, encoding: 'utf8',
  });
}

async function migrateStage(throughInventory) {
  const stage = await mkdtemp(join(tmpdir(), 'dali-e11-migrations-'));
  try {
    await mkdir(join(stage, 'migrations'));
    await cp(join(api, 'prisma/schema.prisma'), join(stage, 'schema.prisma'));
    for (const name of await readdir(join(api, 'prisma/migrations'))) {
      if (name === '20261204110000_preparations') continue;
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
    [id, role.toLowerCase() + '-' + id + '@example.invalid', 'unused-test-session-hash', role]);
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

test('execution upgrade, idempotency, participation and safe corrections', { skip: !ownerUrl || !runtimeUrl || !redisUrl, timeout: 90000 }, async () => {
 const owner=new pg.Client({connectionString:ownerUrl}),runtime=new pg.Client({connectionString:runtimeUrl});let server;
 try {
  await owner.connect();await migrateStage();const adult=await seedSession(owner,'ADULT'),child=await seedSession(owner,'CHILD');const recipeId=randomUUID();
  await owner.query('INSERT INTO recipes(id,state,current_version) VALUES($1,$2,1)',[recipeId,'accepted']);await owner.query('INSERT INTO recipe_versions(recipe_id,version,data,actor_id) VALUES($1,1,$2,$3)',[recipeId,JSON.stringify({name:'Synthetic recipe',portions:'4'}),adult.id]);
  await owner.query('UPDATE household_settings SET "values"=$1',[JSON.stringify({kitchen:{storage:[{name:'Fridge',type:'fridge'}]}})]);
  const members=Array.from({length:5},()=>randomUUID());for(const id of members)await owner.query("INSERT INTO household_members(id,name,age_group,portion_equivalent,meal_participation,dietary_constraints,dietary_preferences) VALUES($1,'Synthetic','adult',1,'{}','{}','{}')",[id]);
  assert.match(migrate(),/20261204110000_preparations/);execFileSync(process.execPath,['deploy/postgres/grant-runtime.mjs'],{cwd:repository,env:{...process.env,DATABASE_URL:ownerUrl}});await runtime.connect();await assert.rejects(runtime.query('DELETE FROM recipe_executions'),{code:'42501'});
  const live=await startServer();server=live.server;const user=client(live.base,{dali_session:adult.access}),restricted=client(live.base,{dali_session:child.access});await user('/auth/csrf');await restricted('/auth/csrf');
  assert.equal((await restricted('/executions')).status,403);
  const item={ingredientId:'d4110000-0000-4000-8000-000000000001',variantId:null,location:'Fridge',unit:'g'};
  assert.equal((await user('/inventory/events','POST',{idempotencyKey:'open-execution',kind:'opening',...item,quantity:'1000',confidence:'exact',uncertainty:'',reason:'count',source:'manual'})).status,201);
  const participation=members.map((memberId,i)=>({memberId,status:i<3?'served':'unconfirmed'}));
  const body={idempotencyKey:'cook-1',recipeId,recipeVersion:1,referencePortions:'4',plannedPortions:'6',actualPortions:'5',storedPortions:'2',eligibleMemberIds:members,servedMemberIds:members.slice(0,3),participation,occurredAt:'2026-01-01T10:00:00Z',ingredients:[{...item,quantity:'300'}],components:[],leftovers:{name:'leftover',location:'Fridge',storageMethod:'fridge',consumeBy:null}};
  const cooked=await user('/executions','POST',body);assert.equal(cooked.status,201,JSON.stringify(cooked));assert.equal(cooked.data.data.actualPortions,'5');assert.equal(cooked.data.data.eligibleMemberIds.length-cooked.data.data.servedMemberIds.length,2);
  const retry=await user('/executions','POST',body);assert.equal(retry.status,201);assert.equal(retry.data.id,cooked.data.id);assert.equal((await user('/executions','POST',{...body,actualPortions:'4'})).status,409);
  assert.equal((await owner.query('SELECT count(*)::int AS count FROM recipe_executions')).rows[0].count,1);assert.equal((await owner.query('SELECT data->>\'portions\' AS value FROM recipe_versions WHERE recipe_id=$1',[recipeId])).rows[0].value,'4');
  const batch=cooked.data.data.leftoverBatchId;assert.ok(batch);
  assert.equal((await user(`/inventory/batches/${batch}/operations`,'POST',{idempotencyKey:'eat-part',kind:'consume',fromLocation:'Fridge',quantity:'1',reason:'consume',occurredAt:'2026-01-01T11:00:00Z'})).status,201);
  const rejected=await user(`/executions/${cooked.data.id}/corrections`,'POST',{idempotencyKey:'correction-rejected',reason:'recount'});assert.equal(rejected.status,409,JSON.stringify(rejected));
  const bal=await owner.query('SELECT SUM(delta)::text AS quantity FROM inventory_events WHERE ingredient_id=$1 AND location=$2',[item.ingredientId,item.location]);assert.equal(bal.rows[0].quantity,'700.000000');
  const other=await user('/executions','POST',{...body,idempotencyKey:'cook-2',ingredients:[{...item,quantity:'100'}],storedPortions:'0',leftovers:null});assert.equal(other.status,201,JSON.stringify(other));const corrected=await user(`/executions/${other.data.id}/corrections`,'POST',{idempotencyKey:'correct-2',reason:'recount'});assert.equal(corrected.status,201,JSON.stringify(corrected));assert.equal((await user(`/executions/${other.data.id}/corrections`,'POST',{idempotencyKey:'correct-2',reason:'recount'})).data.id,corrected.data.id);
  assert.equal((await owner.query('SELECT SUM(delta)::text AS quantity FROM inventory_events WHERE ingredient_id=$1 AND location=$2',[item.ingredientId,item.location])).rows[0].quantity,'700.000000');
  const node=(day)=>({id:randomUUID(),recipeId,recipeVersion:1,targetPortions:'4',actualPortions:null,plannedAt:`2026-01-0${day}T10:00:00Z`,status:'planned',storage:null,defrostAt:null,reservationIds:[]});const roast=node(1),wrap=node(2),dish=node(3),edges=[{id:randomUUID(),sourceId:roast.id,targetId:wrap.id,quantity:'1'},{id:randomUUID(),sourceId:roast.id,targetId:dish.id,quantity:'1'}];
  const graph=await user('/preparations','POST',{sourcePlanId:null,sourcePlanRevision:null,nodes:[roast,wrap,dish],edges});assert.equal(graph.status,201,JSON.stringify(graph));
  const roastExec=await user('/executions','POST',{...body,idempotencyKey:'roast',storedPortions:'2',ingredients:[{...item,quantity:'50'}],graphId:graph.data.id,graphRevision:1,nodeId:roast.id});assert.equal(roastExec.status,201,JSON.stringify(roastExec));const sourceBatch=roastExec.data.data.leftoverBatchId;
  const dependent={...body,ingredients:[],storedPortions:'0',leftovers:null,components:[{batchId:sourceBatch,location:'Fridge',quantity:'1'}],graphId:graph.data.id};
  const wrapExec=await user('/executions','POST',{...dependent,idempotencyKey:'wrap',graphRevision:2,nodeId:wrap.id});assert.equal(wrapExec.status,201,JSON.stringify(wrapExec));const dishExec=await user('/executions','POST',{...dependent,idempotencyKey:'dish',graphRevision:3,nodeId:dish.id});assert.equal(dishExec.status,201,JSON.stringify(dishExec));
  assert.equal((await owner.query('SELECT SUM(delta)::text AS quantity FROM inventory_events WHERE ingredient_id=$1 AND location=$2',[item.ingredientId,item.location])).rows[0].quantity,'650.000000');assert.equal((await user(`/executions/${roastExec.data.id}/corrections`,'POST',{idempotencyKey:'roast-blocked',reason:'recount'})).status,409);
  assert.equal((await user(`/executions/${wrapExec.data.id}/corrections`,'POST',{idempotencyKey:'undo-wrap',reason:'recount'})).status,201);assert.equal((await user(`/executions/${dishExec.data.id}/corrections`,'POST',{idempotencyKey:'undo-dish',reason:'recount'})).status,201);const undone=await user(`/executions/${roastExec.data.id}/corrections`,'POST',{idempotencyKey:'undo-roast',reason:'recount'});assert.equal(undone.status,201,JSON.stringify(undone));
  assert.equal((await owner.query('SELECT SUM(delta)::text AS quantity FROM inventory_events WHERE ingredient_id=$1 AND location=$2',[item.ingredientId,item.location])).rows[0].quantity,'700.000000');const after=await user(`/preparations/${graph.data.id}`);assert.equal(after.data.nodes.find(n=>n.id===roast.id).status,'planned');assert.deepEqual(after.data.nodes.find(n=>n.id===roast.id).reservationIds,[]);
 } finally {if(server)server.kill('SIGTERM');await Promise.all([owner.end(),runtime.end()]);}
});
