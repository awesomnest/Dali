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

const ownerUrl = process.env.SETTINGS_TEST_OWNER_URL;
const runtimeUrl = process.env.SETTINGS_TEST_RUNTIME_URL;
const redisUrl = process.env.SETTINGS_TEST_REDIS_URL;
const repository = fileURLToPath(new URL('../../../', import.meta.url));
const api = fileURLToPath(new URL('../', import.meta.url));
const settingsPath = '/household/settings';
const onboardingPath = '/household/onboarding';

function migrate(...args) {
  return execFileSync('npm', ['run', 'migrate', '--workspace', '@dali/api', '--', ...args], {
    cwd: repository, env: { ...process.env, DATABASE_URL: ownerUrl }, encoding: 'utf8',
  });
}

async function migrateE11() {
  const stage = await mkdtemp(join(tmpdir(), 'dali-e11-migrations-'));
  try {
    await mkdir(join(stage, 'migrations'));
    await cp(join(api, 'prisma/schema.prisma'), join(stage, 'schema.prisma'));
    for (const name of ['migration_lock.toml', '20261202000000_initial', '20261202030000_server_claim', '20261202040000_household']) {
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

test('E1.1 upgrade, role-scoped settings and transactional onboarding', {
  skip: !ownerUrl || !runtimeUrl || !redisUrl,
  timeout: 90000,
}, async () => {
  const owner = new pg.Client({ connectionString: ownerUrl });
  const runtime = new pg.Client({ connectionString: runtimeUrl });
  let server;
  try {
    await owner.connect();
    assert.equal((await owner.query("SELECT to_regclass('public.users') AS name")).rows[0].name, null,
      'requires an empty, dedicated database');
    await migrateE11();
    const admin = await seedSession(owner, 'ADMIN');
    const adult = await seedSession(owner, 'ADULT');
    const child = await seedSession(owner, 'CHILD');
    await owner.query(`
      INSERT INTO household_members (id,name,age_group,portion_equivalent,meal_participation,dietary_constraints,dietary_preferences,account_id)
      VALUES ($1,'Existing member','adult',1.25,'{dinner}','{}','{}',$2)`, [randomUUID(), adult.id]);
    const readProfiles = () => owner.query('SELECT * FROM household_members ORDER BY id').then(result => result.rows);
    const previous = await readProfiles();
    assert.match(migrate(), /Applying migration `20261202050000_settings`/);
    assert.match(migrate(), /No pending migrations/);
    assert.deepEqual(await readProfiles(), previous);
    execFileSync(process.execPath, ['deploy/postgres/grant-runtime.mjs'], {
      cwd: repository, env: { ...process.env, DATABASE_URL: ownerUrl }, stdio: 'pipe',
    });
    await runtime.connect();
    await assert.rejects(runtime.query('DELETE FROM household_settings'), { code: '42501' });
    await assert.rejects(runtime.query('DELETE FROM user_settings'), { code: '42501' });
    await assert.rejects(runtime.query('UPDATE household_onboarding SET path = path'), { code: '42501' });

    const live = await startServer();
    server = live.server;
    const unsigned = client(live.base);
    const administrator = client(live.base, { dali_session: admin.access });
    const member = client(live.base, { dali_session: adult.access });
    const restricted = client(live.base, { dali_session: child.access });
    for (const actor of [administrator, member, restricted]) assert.equal((await actor('/auth/csrf')).status, 200);
    assert.equal((await unsigned(settingsPath)).status, 401);
    assert.equal((await restricted(settingsPath)).status, 403);
    assert.equal((await restricted(onboardingPath)).status, 403);
    const selected = { revision: 0, values: { cuisines: ['Slovak'] } };
    assert.equal((await restricted(settingsPath + '/personal', 'PATCH', selected)).status, 403);
    assert.equal((await restricted(onboardingPath + '/quick', 'PUT', {
      step: 'basics', status: 'skipped', revision: 0,
    })).status, 403);
    assert.equal((await member(settingsPath + '/household', 'PATCH', selected, false)).status, 403);

    const initial = { revision: 0, steps: {}, complete: false };
    assert.deepEqual((await member(onboardingPath)).data, { quick: initial, comprehensive: initial });
    const saveDefaults = {
      step: 'basics', status: 'saved', revision: 0, settingsRevision: 0, values: {
        cuisines: ['Slovak', 'French'], objectives: ['Cook more beans'], rules: [{ target: 'Sesame', effect: 'avoid', priority: 'mandatory' }],
      },
    };
    assert.equal((await member(onboardingPath + '/quick', 'PUT', saveDefaults)).status, 200);
    assert.equal((await member(onboardingPath + '/quick', 'PUT', saveDefaults)).status, 409);
    for (const [index, step] of ['purchasing', 'kitchen'].entries()) {
      assert.equal((await member(onboardingPath + '/quick', 'PUT', { step, status: 'skipped', revision: index + 1 })).status, 200);
    }
    const progress = (await administrator(onboardingPath)).data;
    assert.deepEqual(progress.quick, { revision: 3, steps: { basics: 'saved', purchasing: 'skipped', kitchen: 'skipped' }, complete: true });
    assert.deepEqual(progress.comprehensive, initial);
    assert.deepEqual((await administrator(settingsPath)).data.household.cuisines, ['Slovak', 'French']);

    const personal = {
      revision: 0, values: { cuisines: ['slovak', 'Italian'], objectives: ['Pack lunch'], rules: [
        { target: ' SESAME ', effect: 'require', priority: 'mandatory' },
        { target: 'Spinach', effect: 'avoid', priority: 'preferred' },
        { target: 'Spinach', effect: 'require', priority: 'mandatory' },
      ] },
    };
    const personalResult = await member(settingsPath + '/personal', 'PATCH', personal);
    assert.equal(personalResult.status, 200);
    assert.deepEqual(personalResult.data.effective.conflicts, ['sesame']);
    assert.deepEqual(personalResult.data.effective.cuisines, ['slovak', 'Italian', 'French']);
    assert.deepEqual(personalResult.data.effective.objectives, ['Pack lunch', 'Cook more beans']);
    assert.equal(personalResult.data.effective.rules.find(rule => rule.target === 'SESAME').scope, 'personal');
    const othersSettings = (await administrator(settingsPath)).data;
    assert.deepEqual(othersSettings.personal.rules, []);
    assert.deepEqual(othersSettings.personal.cuisines, []);
    assert.deepEqual(othersSettings.effective.cuisines, ['Slovak', 'French']);
    assert.deepEqual(othersSettings.effective.conflicts, []);
    assert.equal((await member(settingsPath + '/personal', 'PATCH', {
      revision: 1, values: { routines: 'not a personal field' },
    })).status, 400);

    const saveRoutines = {
      step: 'routines', status: 'saved', revision: 0, settingsRevision: 0,
      values: { routines: 'Dinner after work', recurringDishes: ['Lentil soup'], recurringPurchases: ['Bread rolls'] },
    };
    assert.equal((await member(onboardingPath + '/comprehensive', 'PUT', saveRoutines)).status, 409);
    assert.deepEqual((await member(onboardingPath)).data.comprehensive, initial);
    assert.equal((await member(onboardingPath + '/comprehensive', 'PUT', {
      ...saveRoutines, settingsRevision: 1, values: { purchasing: othersSettings.household.purchasing },
    })).status, 400);
    assert.equal((await member(onboardingPath + '/comprehensive', 'PUT', { ...saveRoutines, settingsRevision: 1 })).status, 200);
    const returnedBrowser = client(live.base, { dali_session: adult.access });
    assert.deepEqual((await returnedBrowser(onboardingPath)).data.comprehensive,
      { revision: 1, steps: { routines: 'saved' }, complete: false });
    const resumed = (await returnedBrowser(settingsPath)).data.household;
    assert.equal(resumed.routines, 'Dinner after work');
    assert.deepEqual(resumed.recurringPurchases, ['Bread rolls']);

    const current = (await member(settingsPath)).data;
    const preferences = {
      ...current.household.purchasing, shoppingDays: [3, 6], budget: '42.5',
      stores: [{ name: 'Corner Co-op', kind: 'opportunistic', location: 'Test region', onlineUrl: '', loyalty: '' }],
    };
    assert.equal((await member(settingsPath + '/household', 'PATCH', {
      revision: current.revisions.household, values: { ...selected.values, routines: 'Dinner before class', purchasing: preferences },
    })).status, 200);
    const persisted = (await administrator(settingsPath)).data.household;
    assert.equal(persisted.routines, 'Dinner before class');
    assert.deepEqual(persisted.purchasing, { ...preferences, budget: '42.50' });

    const purchasing = { ...current.household.purchasing, budget: { amount: 10 } };
    assert.equal((await member(settingsPath + '/household', 'PATCH', {
      revision: current.revisions.household + 1, values: { purchasing },
    })).status, 400);

    const events = (await owner.query("SELECT action, metadata FROM audit_events WHERE action IN ('household.settings.updated', 'household.onboarding.updated')")).rows;
    assert.equal(events.length, 6);
    assert.ok(events.every(event => Object.keys(event.metadata).length === 0));
    await owner.query('REVOKE INSERT ON audit_events FROM dali_runtime');
    assert.equal((await member(onboardingPath + '/comprehensive', 'PUT', {
      step: 'garden', status: 'saved', revision: 1, settingsRevision: current.revisions.household + 1,
      values: { garden: 'Rollback example' },
    })).status, 500);
    assert.equal((await member(onboardingPath)).data.comprehensive.revision, 1);
    assert.equal((await member(settingsPath)).data.household.garden, '');
  } finally {
    if (server) server.kill('SIGTERM');
    await Promise.all([owner.end(), runtime.end()]);
  }
});
