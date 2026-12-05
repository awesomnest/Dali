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

const ownerUrl = process.env.PLAN_TEST_OWNER_URL;
const runtimeUrl = process.env.PLAN_TEST_RUNTIME_URL;
const redisUrl = process.env.PLAN_TEST_REDIS_URL;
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
      if (/^\d{14}_/.test(name) && name >= '20261204100000_plans') continue;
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

test('M3 upgrade, household permissions, revision conflicts, approval and audit', { skip: !ownerUrl || !runtimeUrl || !redisUrl, timeout: 90000 }, async () => {
  const owner=new pg.Client({connectionString:ownerUrl}), runtime=new pg.Client({connectionString:runtimeUrl}); let server;
  try {
    await owner.connect(); await migrateStage();
    const member=randomUUID();
    await owner.query("INSERT INTO household_members(id,name,age_group,portion_equivalent,meal_participation,dietary_constraints,dietary_preferences) VALUES($1,'Existing member','adult',1,'{}','{}','{}')",[member]);
    await owner.query('UPDATE household_settings SET "values"=$1',[JSON.stringify({purchasing:{shoppingDays:[2,6]}})]);
    const adult=await seedSession(owner,'ADULT'), secondAdult=await seedSession(owner,'ADULT'), child=await seedSession(owner,'CHILD');
    assert.match(migrate(),/20261204100000_plans/);
    assert.equal((await owner.query('SELECT name FROM household_members WHERE id=$1',[member])).rows[0].name,'Existing member');
    execFileSync(process.execPath,['deploy/postgres/grant-runtime.mjs'],{cwd:repository,env:{...process.env,DATABASE_URL:ownerUrl}});
    await runtime.connect();
    await assert.rejects(runtime.query('DELETE FROM meal_plan_revisions'),{code:'42501'});
    await assert.rejects(runtime.query('UPDATE meal_plan_approvals SET revision=revision'),{code:'42501'});
    await assert.rejects(runtime.query('DELETE FROM audit_events'),{code:'42501'});
    const live=await startServer(); server=live.server;
    const user=client(live.base,{dali_session:adult.access}), other=client(live.base,{dali_session:secondAdult.access}), restricted=client(live.base,{dali_session:child.access});
    await user('/auth/csrf');await other('/auth/csrf');await restricted('/auth/csrf');
    assert.equal((await restricted('/plans')).status,403);
    const typeId=randomUUID();
    assert.equal((await user('/plans/meal-types','PUT',{revision:0,types:[{id:typeId,name:'Dinner',mode:'scheduled'}]})).status,200);
    const base={startDate:'2026-12-01',endDate:'2026-12-07',mode:'scheduled',meals:[]};
    const created=await user('/plans','POST',{data:base}); assert.equal(created.status,201,JSON.stringify(created));
    assert.deepEqual(created.data.data.shoppingDays,[2,6]);const id=created.data.id;
    assert.equal((await restricted(`/plans/${id}/approve`,'POST',{revision:1})).status,403);
    const concurrent=await Promise.all([user(`/plans/${id}`,'PUT',{revision:1,data:created.data.data}),other(`/plans/${id}`,'PUT',{revision:1,data:created.data.data})]);
    assert.deepEqual(concurrent.map(result=>result.status).sort(),[200,409],JSON.stringify(concurrent));
    const edited=concurrent.find(result=>result.status===200);
    assert.equal((await user(`/plans/${id}`,'PUT',{revision:1,data:created.data.data})).status,409);
    assert.equal((await user(`/plans/${id}/approve`,'POST',{revision:1})).status,409);
    const approved=await other(`/plans/${id}/approve`,'POST',{revision:2});assert.equal(approved.status,201,JSON.stringify(approved));
    const changed=await user(`/plans/${id}`,'PUT',{revision:2,data:edited.data.data});assert.equal(changed.status,200,JSON.stringify(changed));assert.equal(changed.data.needsRevalidation,true);assert.equal(changed.data.approvedRevision,2);
    const history=await user(`/plans/${id}`);assert.equal(history.data.history.length,3);assert.equal(history.data.approvals.length,1);
    const recipeId=randomUUID();await owner.query("INSERT INTO recipes(id,state,current_version) VALUES($1,'draft',1)",[recipeId]);
    const rule={id:randomUUID(),kind:'dish',targetId:recipeId,mealTypeId:typeId,anchorDate:'2026-12-01',intervalWeeks:1,weekdays:[2],months:[],defaultPortions:'1',priority:'required',exceptions:[]};
    const blocked=await user('/plans','POST',{data:{...base,recurrences:[rule]}});assert.equal(blocked.status,201,JSON.stringify(blocked));
    const conflict=await user(`/plans/${blocked.data.id}/conflicts`);assert.equal(conflict.data.conflicts[0].severity,'hard');
    assert.equal((await user(`/plans/${blocked.data.id}/approve`,'POST',{revision:1})).status,409);
    rule.exceptions=[{date:'2026-12-01',skip:true}];
    const resolved=await user(`/plans/${blocked.data.id}`,'PUT',{revision:1,data:{...blocked.data.data,recurrences:[rule]}});assert.equal(resolved.status,200,JSON.stringify(resolved));
    assert.equal((await user(`/plans/${blocked.data.id}/approve`,'POST',{revision:2})).status,201);
    const purchase={id:randomUUID(),kind:'purchase',targetId:'d4110000-0000-4000-8000-000000000001',mealTypeId:null,anchorDate:'2026-12-01',intervalWeeks:1,weekdays:[2],months:[],defaultPortions:'1',priority:'required',exceptions:[]};
    const legacyPurchase=await user('/plans','POST',{data:{...base,recurrences:[purchase]}});assert.equal(legacyPurchase.status,201,JSON.stringify(legacyPurchase));assert.equal(legacyPurchase.data.data.recurrences[0].confirmation,'required');
    const optionalPurchase=await user('/plans','POST',{data:{...base,recurrences:[{...purchase,confirmation:'optional'}]}});assert.equal(optionalPurchase.status,201,JSON.stringify(optionalPurchase));
    const loaded=await user(`/plans/${optionalPurchase.data.id}`);assert.equal(loaded.data.data.recurrences[0].confirmation,'optional');
    const invalidPurchase=await user('/plans','POST',{data:{...base,recurrences:[{...purchase,confirmation:'automatic'}]}});assert.equal(invalidPurchase.status,400);
    const invalidDish=await user('/plans','POST',{data:{...base,recurrences:[{...rule,confirmation:'optional'}]}});assert.equal(invalidDish.status,400);
    assert.ok(Number((await owner.query("SELECT count(*) FROM audit_events WHERE action LIKE 'plan.%'")).rows[0].count)>=4);
  } finally { if(server) server.kill('SIGTERM'); await Promise.all([owner.end(),runtime.end()]); }
});
