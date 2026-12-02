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

const ownerUrl = process.env.CATALOGUE_TEST_OWNER_URL;
const runtimeUrl = process.env.CATALOGUE_TEST_RUNTIME_URL;
const redisUrl = process.env.CATALOGUE_TEST_REDIS_URL;
const repository = fileURLToPath(new URL('../../../', import.meta.url));
const api = fileURLToPath(new URL('../', import.meta.url));
const settingsPath = '/household/settings';
const onboardingPath = '/household/onboarding';

function migrate(...args) {
  return execFileSync('npm', ['run', 'migrate', '--workspace', '@dali/api', '--', ...args], {
    cwd: repository, env: { ...process.env, DATABASE_URL: ownerUrl }, encoding: 'utf8',
  });
}

async function migrateM1() {
  const stage = await mkdtemp(join(tmpdir(), 'dali-e11-migrations-'));
  try {
    await mkdir(join(stage, 'migrations'));
    await cp(join(api, 'prisma/schema.prisma'), join(stage, 'schema.prisma'));
    for (const name of ['migration_lock.toml', '20261202000000_initial', '20261202030000_server_claim', '20261202040000_household', '20261202050000_settings']) {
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

test('M1 catalogue upgrade, mappings and merges', { skip: !ownerUrl || !runtimeUrl || !redisUrl, timeout: 90000 }, async () => {
  const owner = new pg.Client({ connectionString:ownerUrl }); let server;
  try {
    await owner.connect(); await migrateM1();
    const adult = await seedSession(owner, 'ADULT'); const child = await seedSession(owner, 'CHILD');
    const member = randomUUID();
    await owner.query(`INSERT INTO household_members (id,name,age_group,portion_equivalent,meal_participation,dietary_constraints,dietary_preferences) VALUES ($1,'Existing','adult',1,'{}','{}','{}')`,[member]);
    await owner.query(`UPDATE household_settings SET "values"='{"routines":"Preserved","purchasing":{"preferredProducts":[{"product":"Pasta","brand":"Synthetic"}]}}'`);
    assert.match(migrate(), /20261202060000_catalogue/);
    assert.equal((await owner.query('SELECT name FROM household_members WHERE id=$1',[member])).rows[0].name,'Existing');
    const preserved=(await owner.query('SELECT "values" FROM household_settings')).rows[0].values;
    assert.equal(preserved.routines,'Preserved');
    assert.equal(preserved.purchasing.preferredProducts[0].brand,'Synthetic');
    execFileSync(process.execPath,['deploy/postgres/grant-runtime.mjs'],{cwd:repository,env:{...process.env,DATABASE_URL:ownerUrl}});
    const live=await startServer(); server=live.server;
    const user=client(live.base,{dali_session:adult.access}); const restricted=client(live.base,{dali_session:child.access});
    await user('/auth/csrf'); await restricted('/auth/csrf');
    assert.equal((await restricted('/catalogue/ingredients')).status,403);
    const en=await user('/catalogue/ingredients?q=pasta'), sk=await user('/catalogue/ingredients?q=cestoviny');
    assert.equal(en.data[0].id,sk.data[0].id); const pasta=en.data[0].id;
    assert.equal((await user('/catalogue/ingredients/'+pasta,'PATCH',{nameEn:'Edited pasta'})).status,200);
    const seed=await import('node:fs/promises').then(fs=>fs.readFile(join(api,'prisma/migrations/20261202060000_catalogue/migration.sql'),'utf8'));
    await owner.query(seed.slice(seed.indexOf('INSERT INTO catalogue_ingredients'),seed.lastIndexOf('COMMIT;')));
    assert.equal((await user('/catalogue/ingredients/'+pasta)).data.nameEn,'Edited pasta');
    const source=(await user('/catalogue/ingredients','POST',{nameEn:'Noodles',nameSk:'Rezance',category:'grains',canonicalUnit:'g'})).data.id;
    const replacement=(await user('/catalogue/ingredients','POST',{nameEn:'Other',nameSk:'Iné',category:'grains',canonicalUnit:'g',substitutions:[source]})).data.id;
    const product=(await user('/catalogue/products','POST',{name:'Pasta',brand:'Synthetic',quality:'durum'})).data.id;
    const variant=await user('/catalogue/variants','POST',{productId:product,packageQuantity:'500',packageUnit:'g',ingredientId:source,mappingStatus:'pending'});
    assert.equal(variant.status,201);
    assert.equal((await user('/catalogue/variants/'+variant.data.id,'PATCH',{mappingStatus:'confirmed'})).status,400);
    assert.equal((await user('/catalogue/variants/'+variant.data.id,'PATCH',{mappingStatus:'confirmed',confirmed:true})).status,200);
    const secondProduct=(await user('/catalogue/products','POST',{name:'Another pasta',brand:'Alternative'})).data.id;
    const secondVariant=await user('/catalogue/variants','POST',{productId:secondProduct,packageQuantity:'250',packageUnit:'g',ingredientId:pasta,mappingStatus:'confirmed',confirmed:true});
    assert.equal(secondVariant.status,201);
    const importCandidate=await user('/catalogue/candidates','POST',{description:'Synthetic import',source:'import'});
    assert.equal(importCandidate.data.status,'unmatched');
    const candidate=await user('/catalogue/candidates','POST',{description:'Synthetic purchase',source:'purchase'});
    assert.equal(candidate.status,201);
    assert.equal((await user('/catalogue/candidates/'+candidate.data.id,'PATCH',{ingredientId:source,status:'pending'})).status,200);
    const merged=await user('/catalogue/ingredients/'+source+'/merge','POST',{targetId:pasta});
    assert.equal(merged.status,201,JSON.stringify(merged));
    assert.equal((await user('/catalogue/ingredients/'+source)).data.id,pasta);
    assert.equal((await user('/catalogue/ingredients/'+replacement)).data.substitutions[0],pasta);
    assert.ok((await user('/catalogue/variants')).data.every(row=>row.ingredientId===pasta));
    assert.equal((await user('/catalogue/candidates')).data.find(row=>row.id===candidate.data.id).ingredientId,pasta);
    assert.equal((await user('/catalogue/ingredients?q=Rezance')).data[0].id,pasta);
  } finally { if(server) server.kill('SIGTERM'); await owner.end(); }
});
