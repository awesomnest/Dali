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

const ownerUrl = process.env.RECIPE_TEST_OWNER_URL;
const runtimeUrl = process.env.RECIPE_TEST_RUNTIME_URL;
const redisUrl = process.env.RECIPE_TEST_REDIS_URL;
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
    for (const name of ['migration_lock.toml', '20261202000000_initial', '20261202030000_server_claim', '20261202040000_household', '20261202050000_settings', ...(throughInventory ? ['20261202060000_catalogue', '20261202070000_inventory'] : [])]) {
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

test('M1 through M2 upgrade, immutable recipes, provenance, reviewed imports and per-user views', { skip: !ownerUrl || !runtimeUrl || !redisUrl, timeout: 90000 }, async () => {
  const owner=new pg.Client({connectionString:ownerUrl}), runtime=new pg.Client({connectionString:runtimeUrl}); let server;
  try {
    await owner.connect(); await migrateStage(false);
    const member=randomUUID(); await owner.query("INSERT INTO household_members(id,name,age_group,portion_equivalent,meal_participation,dietary_constraints,dietary_preferences) VALUES($1,'Existing','adult',1,'{}','{}','{}')",[member]);
    await owner.query('UPDATE household_settings SET "values"=$1',[JSON.stringify({kitchen:{storage:[{name:'Fridge',type:'fridge'}]}})]);
    await migrateStage(true);
    assert.equal((await owner.query('SELECT name FROM household_members WHERE id=$1',[member])).rows[0].name,'Existing');
    const adult=await seedSession(owner,'ADULT'), child=await seedSession(owner,'CHILD');
    const second=randomUUID(), access=createHash('sha256').update(second).digest('hex'), digest=value=>createHash('sha256').update(value).digest('hex');
    await owner.query("INSERT INTO users (id,email,password_hash,role) VALUES($1,'second@example.invalid','unused','ADULT')",[second]);
    await owner.query("INSERT INTO auth_sessions(id,family_id,user_id,token_hash,access_hash,access_expires_at,expires_at,family_expires_at) VALUES($1,$2,$3,$4,$5,now()+interval '15 minutes',now()+interval '7 days',now()+interval '30 days')",[randomUUID(),randomUUID(),second,digest(randomUUID()),digest(access)]);
    assert.match(migrate(),/20261202080000_recipes/);
    assert.equal((await owner.query('SELECT name FROM household_members WHERE id=$1',[member])).rows[0].name,'Existing');
    assert.equal((await owner.query('SELECT "values" FROM household_settings')).rows[0].values.kitchen.storage[0].name,'Fridge');
    execFileSync(process.execPath,['deploy/postgres/grant-runtime.mjs'],{cwd:repository,env:{...process.env,DATABASE_URL:ownerUrl}});
    await runtime.connect(); await assert.rejects(runtime.query('DELETE FROM recipe_versions'),{code:'42501'}); await assert.rejects(runtime.query('UPDATE recipe_versions SET data=data'),{code:'42501'});
    const live=await startServer(); server=live.server;
    const user=client(live.base,{dali_session:adult.access}), other=client(live.base,{dali_session:access}), restricted=client(live.base,{dali_session:child.access});
    for (const actor of [user,other,restricted]) await actor('/auth/csrf');
    assert.equal((await restricted('/recipes')).status,403);
    assert.deepEqual((await user('/recipes/view-preference')).data,{view:'detailed'});
    const viewChange=await user('/recipes/view-preference','PATCH',{view:'concise'}); assert.equal(viewChange.status,200,JSON.stringify(viewChange));
    assert.deepEqual((await other('/recipes/view-preference')).data,{view:'detailed'});
    const mealTypeId=randomUUID(); assert.equal((await user('/plans/meal-types','PUT',{revision:0,types:[{id:mealTypeId,name:'Dinner',mode:'scheduled'}]})).status,200);
    const original={cuisine:' Slovak ',mealTypeIds:[mealTypeId],title:'Synthetic pasta',locale:'en',source:'Fictional',basePortions:'4',ingredients:[{ingredientId:'d4110000-0000-4000-8000-000000000001',quantity:'400',unit:'g',scaling:{mode:'linear'}}],instructions:{detailed:'Cook 10 minutes at 100 C.',concise:'Cook 10 minutes at 100 C.'},translations:{sk:{title:'Syntetické cestoviny',instructions:{detailed:'Varte 10 minút pri 100 C.',concise:'Varte 10 minút pri 100 C.'}}},timing:{active:10,total:10,rest:null,ferment:null,marinade:null,defrost:null},equipment:[],yield:'4 servings',storage:'Chill'};
    const created=await user('/recipes','POST',original); assert.equal(created.status,201,JSON.stringify(created)); const id=created.data.id; assert.equal(created.data.data.cuisine,'Slovak');assert.deepEqual(created.data.data.mealTypeIds,[mealTypeId]);
    assert.equal((await user('/recipes','POST',{...original,mealTypeIds:[randomUUID()]})).status,400);
    const flags=await user(`/recipes/${id}/flags`,'PATCH',{favourite:true,needsImprovement:true}); assert.equal(flags.status,200,JSON.stringify(flags)); assert.equal(flags.data.favourite,true); assert.equal(flags.data.needsImprovement,true); assert.equal(flags.data.tested,false);
    assert.equal((await restricted(`/recipes/${id}/flags`,'PATCH',{favourite:false})).status,403);
    assert.equal((await user(`/recipes/${id}/state`,'POST',{state:'accepted'})).data.state,'accepted');
    const made=await user('/inventory/batches','POST',{idempotencyKey:'recipe-batch',name:'Pasta',actualYield:'4',unit:'piece',preparedAt:'2026-01-02T10:00:00Z',source:'manual',location:'Fridge',storageMethod:'fridge',consumeBy:null,confidence:'exact',uncertainty:'',recipeId:id,recipeVersion:1});
    assert.equal(made.status,201,JSON.stringify(made)); assert.equal(made.data.recipeVersion,1);
    const scaled=await user(`/recipes/${id}/scale?portions=6`); assert.equal(scaled.status,200); assert.equal(scaled.data.ingredients[0].quantity,'600.000');
    const changed={...original,title:'Changed pasta'};
    const edited=await user(`/recipes/${id}`,'PATCH',{version:1,data:changed}); assert.equal(edited.status,200,JSON.stringify(edited)); assert.equal(edited.data.state,'draft'); assert.equal(edited.data.version,2);
    assert.equal((await user(`/recipes/${id}`,'PATCH',{version:1,data:changed})).status,409);
    const historical=(await user(`/recipes/${id}/versions/1`)).data.data;
    assert.equal(historical.title,'Synthetic pasta'); assert.equal(historical.translations.sk.title,'Syntetické cestoviny');
    assert.equal((await user('/inventory/batches')).data[0].recipeVersion,1);
    assert.equal((await user(`/catalogue/ingredients/${original.ingredients[0].ingredientId}/merge`,'POST',{targetId:'d4110000-0000-4000-8000-000000000002'})).status,400);
    const exp=await user(`/recipes/${id}/export?format=json`); assert.equal(JSON.parse(exp.data.content).title,'Changed pasta');assert.equal(JSON.parse(exp.data.content).cuisine,'Slovak');assert.deepEqual(JSON.parse(exp.data.content).mealTypeIds,[mealTypeId]);
    assert.equal((await user('/recipes/export?format=json')).status,200); assert.equal((await user('/recipes/export/ingredients?format=json')).status,200);
    const review=await user('/recipes/imports','POST',{raw:'{"ingredients": [{"quantity":"wrong"}]}',source:'document',provenance:'Synthetic document'});
    assert.equal(review.status,201,JSON.stringify(review)); assert.ok(review.data.errors.length);
    assert.equal((await user('/recipes/imports','POST',{raw:{fileName:'x.png',content:'x'.repeat(120000)},source:'photo',provenance:'Synthetic photo'})).status,201);
    const accepted=await user(`/recipes/imports/${review.data.id}/accept`,'POST',{data:original}); assert.equal(accepted.status,201,JSON.stringify(accepted)); assert.equal(accepted.data.state,'draft');
    assert.equal((await user(`/recipes/imports/${review.data.id}/accept`,'POST',{data:original})).status,409);
  } finally { if(server) server.kill('SIGTERM'); await Promise.all([owner.end(),runtime.end()]); }
});
