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

const ownerUrl = process.env.FEEDBACK_TEST_OWNER_URL;
const runtimeUrl = process.env.FEEDBACK_TEST_RUNTIME_URL;
const redisUrl = process.env.FEEDBACK_TEST_REDIS_URL;
const repository = fileURLToPath(new URL('../../../', import.meta.url));
const api = fileURLToPath(new URL('../', import.meta.url));

function migrate(...args) {
  return execFileSync('npm', ['run', 'migrate', '--workspace', '@dali/api', '--', ...args], {
    cwd: repository, env: { ...process.env, DATABASE_URL: ownerUrl }, encoding: 'utf8',
  });
}

async function migrateStage() {
  const stage = await mkdtemp(join(tmpdir(), 'dali-e11-migrations-'));
  try {
    await mkdir(join(stage, 'migrations'));
    await cp(join(api, 'prisma/schema.prisma'), join(stage, 'schema.prisma'));
    for (const name of await readdir(join(api, 'prisma/migrations'))) {
      if (/^\d{14}_/.test(name) && name >= '20261204140000_feedback') continue;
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

test('feedback upgrade, independent adults, absent observations and reheating', { skip: !ownerUrl || !runtimeUrl || !redisUrl, timeout: 90000 }, async () => {
 const owner=new pg.Client({connectionString:ownerUrl}),runtime=new pg.Client({connectionString:runtimeUrl});let server;
 try {
  await owner.connect();await migrateStage();const a=await seedSession(owner,'ADULT'),b=await seedSession(owner,'ADULT'),child=await seedSession(owner,'CHILD');const recipeId=randomUUID(),executionId=randomUUID(),memberId=randomUUID();
  await owner.query('INSERT INTO recipes(id,state,current_version) VALUES($1,$2,1)',[recipeId,'accepted']);await owner.query('INSERT INTO recipe_versions(recipe_id,version,data,actor_id) VALUES($1,1,$2,$3)',[recipeId,JSON.stringify({name:'Synthetic'}),a.id]);
  await owner.query("INSERT INTO household_members(id,name,age_group,portion_equivalent,meal_participation,dietary_constraints,dietary_preferences) VALUES($1,'Synthetic child','child',0.5,'{}','{}','{}')",[memberId]);
  await owner.query('INSERT INTO recipe_executions(id,actor_id,recipe_id,recipe_version,occurred_at,data) VALUES($1,$2,$3,1,$4,$5)',[executionId,a.id,recipeId,'2026-01-01T10:00:00Z',JSON.stringify({participation:[{memberId,status:'absent'}]})]);
  assert.match(migrate(),/20261204140000_feedback/);execFileSync(process.execPath,['deploy/postgres/grant-runtime.mjs'],{cwd:repository,env:{...process.env,DATABASE_URL:ownerUrl}});await runtime.connect();await assert.rejects(runtime.query('DELETE FROM feedback_reheatings'),{code:'42501'});await assert.rejects(runtime.query('UPDATE feedback_responses SET actor_id=actor_id'),{code:'42501'});
  const live=await startServer();server=live.server;const first=client(live.base,{dali_session:a.access}),second=client(live.base,{dali_session:b.access}),restricted=client(live.base,{dali_session:child.access});await first('/auth/csrf');await second('/auth/csrf');await restricted('/auth/csrf');
  assert.equal((await restricted('/feedback/pending')).status,403);assert.equal((await restricted(`/feedback/executions/${executionId}`,'PUT',{})).status,403);
  let queue=await first('/feedback/pending');assert.equal(queue.data.length,1);assert.equal(queue.data[0].householdPending,true);assert.equal(queue.data[0].myPending,true);
  const base={revision:0,quick:{enjoyment:4,cookAgain:'modified'},details:{taste:5,cleanup:2,memberObservations:[{memberId,state:'not_applicable',acceptance:null,amount:null}]}};
  assert.equal((await first(`/feedback/executions/${executionId}`,'PUT',base,false)).status,403);
  assert.equal((await first(`/feedback/executions/${executionId}`,'PUT',{...base,details:{memberObservations:[{memberId,state:'observed',acceptance:'rejected',amount:'0'}]}})).status,400);
  const saved=await first(`/feedback/executions/${executionId}`,'PUT',base);assert.equal(saved.status,200,JSON.stringify(saved));assert.equal(saved.data.feedback[0].details.cleanup,2);assert.equal(saved.data.feedback[0].details.memberObservations[0].state,'not_applicable');
  assert.equal((await first(`/feedback/executions/${executionId}`,'PUT',base)).status,409);
  queue=await second('/feedback/pending');assert.equal(queue.data[0].householdPending,false);assert.equal(queue.data[0].myPending,true);
  const secondSaved=await second(`/feedback/executions/${executionId}`,'PUT',{revision:0,quick:{enjoyment:2,cookAgain:'no'},details:{taste:2,cleanup:5}});assert.equal(secondSaved.status,200);assert.equal(secondSaved.data.feedback.length,2);
  assert.equal((await first('/feedback/pending')).data.length,0);
  const reheat=await second(`/feedback/executions/${executionId}/reheating`,'POST',{idempotencyKey:'reheat-one',storageMethod:'freezer',quality:4,comments:'Synthetic',observedAt:'2026-01-03T10:00:00Z'});assert.equal(reheat.status,201,JSON.stringify(reheat));const record=await first(`/feedback/executions/${executionId}`);assert.equal(record.data.recipeId,recipeId);assert.equal(record.data.recipeVersion,1);assert.equal(record.data.reheatings[0].quality,4);
  const replay=await second(`/feedback/executions/${executionId}/reheating`,'POST',{idempotencyKey:'reheat-one',storageMethod:'freezer',quality:4,comments:'Synthetic',observedAt:'2026-01-03T10:00:00Z'});assert.equal(replay.data.id,reheat.data.id);assert.equal((await second(`/feedback/executions/${executionId}/reheating`,'POST',{idempotencyKey:'reheat-one',storageMethod:'freezer',quality:5,comments:'Synthetic',observedAt:'2026-01-03T10:00:00Z'})).status,409);
  assert.equal((await second(`/feedback/executions/${executionId}/reheating`,'POST',{idempotencyKey:'early',storageMethod:'fridge',observedAt:'2025-01-01T10:00:00Z'})).status,400);assert.equal((await second(`/feedback/executions/${executionId}/reheating`,'POST',{idempotencyKey:'future',storageMethod:'fridge',observedAt:'2099-01-01T10:00:00Z'})).status,400);assert.equal((await second(`/feedback/executions/${executionId}/reheating`,'POST',{idempotencyKey:'invalid',storageMethod:'fridge',observedAt:'2026-02-30T10:00:00Z'})).status,400);
  assert.ok(Number((await owner.query("SELECT count(*) FROM audit_events WHERE action IN ('feedback.save','feedback.reheating')")).rows[0].count)>=3);
  await owner.query('INSERT INTO recipe_execution_corrections(id,execution_id,actor_id,reason) VALUES($1,$2,$3,$4)',[randomUUID(),executionId,a.id,'Synthetic']);const corrected=await first(`/feedback/executions/${executionId}`);assert.equal(corrected.status,200);assert.equal(corrected.data.corrected,true);assert.equal(corrected.data.feedback.length,2);assert.equal((await first(`/feedback/executions/${executionId}`,'PUT',{...base,revision:1})).status,404);assert.equal((await first('/feedback/pending')).data.length,0);
 } finally {server?.kill('SIGTERM');await runtime.end().catch(()=>{});await owner.end().catch(()=>{});}
});
