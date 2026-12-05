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

const ownerUrl = process.env.DISCOVERY_TEST_OWNER_URL;
const runtimeUrl = process.env.DISCOVERY_TEST_RUNTIME_URL;
const redisUrl = process.env.DISCOVERY_TEST_REDIS_URL;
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

test('stock checks enforce revisions and update the ledger atomically', { skip: !ownerUrl || !runtimeUrl || !redisUrl, timeout: 90000 }, async () => {
 const owner=new pg.Client({connectionString:ownerUrl}),runtime=new pg.Client({connectionString:runtimeUrl});let server;
 try {await owner.connect();await migrateStage();const adult=await seedSession(owner,'ADULT'),child=await seedSession(owner,'CHILD');const ingredientId='d4110000-0000-4000-8000-000000000001';
 await owner.query('UPDATE household_settings SET "values"=$1',[JSON.stringify({kitchen:{storage:[{name:'Pantry',type:'pantry',fullness:'empty'}]},purchasing:{staples:[{name:'Pasta',minimum:'200',unit:'g'}]}})]);migrate();execFileSync(process.execPath,['deploy/postgres/grant-runtime.mjs'],{cwd:repository,env:{...process.env,DATABASE_URL:ownerUrl}});await runtime.connect();const live=await startServer();server=live.server;const user=client(live.base,{dali_session:adult.access}),restricted=client(live.base,{dali_session:child.access});await user('/auth/csrf');await restricted('/auth/csrf');
 const stock={ingredientId,variantId:null,location:'Pantry',unit:'g'};const opening=await user('/inventory/events','POST',{idempotencyKey:'open-check',kind:'opening',...stock,quantity:'100',confidence:'estimated',uncertainty:'rough',reason:'count',source:'manual'});assert.equal(opening.status,201,JSON.stringify(opening));
 assert.equal((await restricted('/shopping/exceptions')).status,403);const unrelated={...stock,ingredientId:'d4110000-0000-4000-8000-000000000002',unit:'piece'};assert.equal((await user('/inventory/events','POST',{idempotencyKey:'irrelevant-open',kind:'opening',...unrelated,quantity:'1',confidence:'estimated',uncertainty:'rough',reason:'count',source:'manual'})).status,201);const listed=await user('/shopping/exceptions');assert.equal(listed.status,200,JSON.stringify(listed));assert.equal(listed.data.items.length,1);assert.equal(listed.data.items[0].ingredientId,ingredientId);const listId=randomUUID();await owner.query('INSERT INTO shopping_lists(id,revision,items,flexible_usage,warnings,actor_id) VALUES($1,1,$2,$3,$4,$5)',[listId,JSON.stringify([{ingredientId:unrelated.ingredientId,checked:false}]),'[]','[]',adult.id]);const relevant=await user('/shopping/exceptions');assert.ok(relevant.data.items.some(x=>x.ingredientId===unrelated.ingredientId));await owner.query('UPDATE shopping_lists SET revision=2,items=$2 WHERE id=$1',[listId,JSON.stringify([{ingredientId:unrelated.ingredientId,checked:true}])]);
 const payload={idempotencyKey:'exact-check',...stock,revision:0,status:'exact',quantity:'60'};assert.equal((await restricted('/shopping/exceptions/respond','POST',payload)).status,403);const response=await user('/shopping/exceptions/respond','POST',payload);assert.equal(response.status,201,JSON.stringify(response));assert.equal(response.data.revision,1);assert.equal((await user('/shopping/exceptions/respond','POST',payload)).status,201);assert.equal((await user('/shopping/exceptions/respond','POST',{...payload,idempotencyKey:'stale'})).status,409);
 assert.equal((await owner.query('SELECT sum(delta)::text AS q FROM inventory_events WHERE ingredient_id=$1',[ingredientId])).rows[0].q,'60.000000');assert.ok(Number((await owner.query("SELECT count(*) FROM audit_events WHERE action='inventory.stock-check.respond'")).rows[0].count)>0);
 const productId=randomUUID(),variantId=randomUUID();await owner.query('INSERT INTO catalogue_products(id,data) VALUES($1,$2)',[productId,JSON.stringify({name:'Synthetic'})]);await owner.query('INSERT INTO catalogue_variants(id,data,product_id,ingredient_id) VALUES($1,$2,$3,$4)',[variantId,JSON.stringify({mappingStatus:'confirmed'}),productId,ingredientId]);const variant={...stock,variantId};assert.equal((await user('/inventory/events','POST',{idempotencyKey:'variant-open',kind:'opening',...variant,quantity:'100',confidence:'estimated',uncertainty:'rough',reason:'count',source:'manual'})).status,201);const corrected=await user('/shopping/exceptions/respond','POST',{idempotencyKey:'variant-check',...variant,revision:0,status:'exact',quantity:'20'});assert.equal(corrected.status,201,JSON.stringify(corrected));assert.equal(corrected.data.variantId,variantId);assert.equal((await owner.query('SELECT sum(delta)::text q FROM inventory_events WHERE ingredient_id=$1 AND variant_id=$2',[ingredientId,variantId])).rows[0].q,'20.000000');
 const recipeId=randomUUID(),mealTypeId=randomUUID(),data={cuisine:'Central European',mealTypeIds:[mealTypeId],title:'Synthetic dinner',locale:'en',source:'',basePortions:'4',ingredients:[{ingredientId,quantity:'400',unit:'g',scaling:{mode:'linear'}}],instructions:{detailed:'Cook',concise:'Cook'},translations:{},timing:{total:30,active:5,rest:null,ferment:null,marinade:null,defrost:null},equipment:['pot'],yield:'',storage:'freezer'};await owner.query('INSERT INTO recipes(id,state,current_version) VALUES($1,$2,1)',[recipeId,'accepted']);await owner.query('INSERT INTO recipe_versions(recipe_id,version,data,actor_id) VALUES($1,1,$2,$3)',[recipeId,JSON.stringify(data),adult.id]);
 const discovery=await user('/recipes/discover?locale=sk&q=cestoviny');assert.equal(discovery.status,200,JSON.stringify(discovery));assert.equal(discovery.data.items[0].recipeId,recipeId);assert.equal(discovery.data.items[0].missing[0].quantity,'320');const filtered=await user(`/recipes/discover?cuisine=central%20european&mealTypeId=${mealTypeId}`);assert.equal(filtered.status,200);assert.equal(filtered.data.items[0].recipeId,recipeId);const unknown=await user('/recipes/discover?cuisine=other');assert.deepEqual(unknown.data.items,[]);
 const replies=await Promise.all([user('/shopping/exceptions/respond','POST',{idempotencyKey:'parallel-a',...variant,revision:1,status:'low'}),user('/shopping/exceptions/respond','POST',{idempotencyKey:'parallel-b',...variant,revision:1,status:'sufficient'})]);assert.deepEqual(replies.map(r=>r.status).sort(),[201,409]);const skipped=await user('/shopping/exceptions/respond','POST',{idempotencyKey:'skip-variant',...variant,revision:2,status:'skip'});assert.equal(skipped.status,201,JSON.stringify(skipped));const hidden=await user('/shopping/exceptions');assert.ok(!hidden.data.items.some(x=>x.variantId===variantId));const deferred=await user('/shopping/exceptions?includeDeferred=true');assert.ok(deferred.data.items.some(x=>x.variantId===variantId&&x.deferred));assert.equal((await user('/inventory/events','POST',{idempotencyKey:'variant-change',kind:'gift',...variant,quantity:'1',confidence:'estimated',uncertainty:'rough',reason:'gift',source:'manual'})).status,201);const surfaced=await user('/shopping/exceptions');assert.ok(surfaced.data.items.some(x=>x.variantId===variantId&&!x.deferred));const zero=await user('/shopping/exceptions/respond','POST',{idempotencyKey:'exact-zero',...variant,revision:3,status:'exact',quantity:'0'});assert.equal(zero.status,201,JSON.stringify(zero));
 await owner.query('UPDATE household_settings SET "values"=$1',[JSON.stringify({kitchen:{equipment:['pan'],storage:[]},purchasing:{staples:[]},rules:[]})]);const unsuitable=await user('/recipes/discover');assert.equal(unsuitable.status,200);assert.deepEqual(unsuitable.data.items,[]);
 await owner.query('UPDATE household_settings SET "values"=$1',[JSON.stringify({kitchen:{storage:[{name:'Main freezer',type:'freezer',fullness:'full'}]},purchasing:{staples:[]},rules:[]})]);const blocked=await user('/recipes/discover?storage=freezer');assert.equal(blocked.status,200,JSON.stringify(blocked));assert.deepEqual(blocked.data.items,[]);assert.ok(blocked.data.warnings.includes('freezer-approval-required'));
 await owner.query('UPDATE household_settings SET "values"=$1',[JSON.stringify({kitchen:{storage:[]},purchasing:{staples:[]},rules:[{target:'Pasta',effect:'avoid',priority:'mandatory'},{target:'Pasta',effect:'require',priority:'mandatory'}]})]);const conflicting=await user('/recipes/discover');assert.equal(conflicting.status,200,JSON.stringify(conflicting));assert.deepEqual(conflicting.data.items,[]);assert.ok(conflicting.data.warnings.includes('mandatory-rule-conflict'));
 } finally {server?.kill('SIGTERM');await runtime.end().catch(()=>{});await owner.end().catch(()=>{});}
});
