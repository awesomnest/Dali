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

const ownerUrl = process.env.HISTORY_TEST_OWNER_URL;
const runtimeUrl = process.env.HISTORY_TEST_RUNTIME_URL;
const redisUrl = process.env.HISTORY_TEST_REDIS_URL;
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
      if (/^\d{14}_/.test(name) && name >= '20261204130000_shopping') continue;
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

test('history uses confirmed executions and independent dimensions; discovery uses explicit ratings', { skip: !ownerUrl || !runtimeUrl || !redisUrl, timeout: 90000 }, async () => {
 const owner=new pg.Client({connectionString:ownerUrl}),runtime=new pg.Client({connectionString:runtimeUrl});let server;
 try {
  await owner.connect();migrate();execFileSync(process.execPath,['deploy/postgres/grant-runtime.mjs'],{cwd:repository,env:{...process.env,DATABASE_URL:ownerUrl}});
  const a=await seedSession(owner,'ADULT'),b=await seedSession(owner,'ADULT'),child=await seedSession(owner,'CHILD');const recipe=randomUUID(),unrated=randomUUID();
  const data={title:'Synthetic soup',locale:'en',source:'',basePortions:'4',ingredients:[],instructions:{detailed:'Cook',concise:'Cook'},translations:{},timing:{total:30,active:5,rest:null,ferment:null,marinade:null,defrost:null},equipment:[],yield:'',storage:'',reheat:''};
  for(const id of [recipe,unrated]){await owner.query("INSERT INTO recipes(id,state,current_version,favourite) VALUES($1,'accepted',1,$2)",[id,id===recipe]);await owner.query('INSERT INTO recipe_versions(recipe_id,version,data,actor_id) VALUES($1,1,$2,$3)',[id,JSON.stringify(data),a.id]);}
  const e1=randomUUID(),e2=randomUUID(),removed=randomUUID(),east=randomUUID();const execData={referencePortions:'4',plannedPortions:'6',actualPortions:'5',storedPortions:'2',planId:null,mealId:null,participation:[]};
  for(const [id,date] of [[e1,'2026-01-05T00:30:00Z'],[e2,'2026-01-12T12:00:00Z'],[east,'2026-01-11T23:30:00Z'],[removed,'2026-01-19T12:00:00Z']]) await owner.query('INSERT INTO recipe_executions(id,actor_id,recipe_id,recipe_version,occurred_at,data) VALUES($1,$2,$3,1,$4,$5)',[id,a.id,recipe,date,JSON.stringify(id===e1?{...execData,localDate:'2026-01-04',utcOffsetMinutes:-60}:id===east?{...execData,localDate:'2026-01-12',utcOffsetMinutes:60}:execData)]);
  await owner.query('INSERT INTO recipe_execution_corrections(id,execution_id,actor_id,reason) VALUES($1,$2,$3,$4)',[randomUUID(),removed,a.id,'recount']);
  for(const [exec,actor,quick,details] of [[e1,a.id,{enjoyment:5,cookAgain:'yes'},{taste:5,cleanup:1}],[e1,b.id,{enjoyment:3,cookAgain:'no'},{taste:3,cleanup:2}],[removed,a.id,{enjoyment:1,cookAgain:'no'},{taste:1,cleanup:1}]]) await owner.query('INSERT INTO feedback_responses(execution_id,actor_id,revision,quick,details) VALUES($1,$2,1,$3,$4)',[exec,actor,JSON.stringify(quick),JSON.stringify(details)]);
  await runtime.connect();const live=await startServer();server=live.server;const user=client(live.base,{dali_session:a.access}),restricted=client(live.base,{dali_session:child.access});
  assert.equal((await restricted('/feedback/history')).status,403);const response=await user('/feedback/history');assert.equal(response.status,200,JSON.stringify(response));assert.equal(response.data.items.length,4);const corrected=response.data.items.find(x=>x.executionId===removed);assert.equal(corrected.corrected,true);assert.equal(corrected.ratings[0].enjoyment,1);const summary=response.data.recipes[0];assert.equal(summary.executionCount,3);assert.equal(summary.unknownWeekCount,1);assert.deepEqual(summary.weeklyFrequency,[{weekStart:'2025-12-29',count:1},{weekStart:'2026-01-12',count:1}]);assert.equal(summary.enjoyment.average,4);assert.equal(summary.taste.average,4);assert.equal(summary.cleanup.average,1.5);assert.equal(summary.negativeCount,1);assert.equal(summary.favourite,true);
  const west=await user('/feedback/history?from=2026-01-04&to=2026-01-04');assert.deepEqual(west.data.items.map(x=>x.executionId),[e1]);
  const eastRange=await user('/feedback/history?from=2026-01-12&to=2026-01-12');assert.deepEqual(eastRange.data.items.map(x=>x.executionId),[east]);
  const unknown=await user('/feedback/history?from=2026-01-01&to=2026-01-31');assert.equal(unknown.data.items.some(x=>x.executionId===e2),false);
  const local=await user('/recipes/discover?minRating=4');assert.equal(local.status,200,JSON.stringify(local));assert.deepEqual(local.data.items.map(x=>x.recipeId),[recipe]);assert.equal(local.data.items[0].rating,4);
  assert.equal((await user('/recipes/discover?minRating=5')).data.items.length,0);assert.equal((await user('/recipes/discover?minRating=0')).status,400);
 } finally {server?.kill('SIGTERM');await runtime.end().catch(()=>{});await owner.end().catch(()=>{});}
});
