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
import { argon2id, hash } from 'argon2';
import pg from 'pg';

const ownerUrl = process.env.HOUSEHOLD_TEST_OWNER_URL;
const runtimeUrl = process.env.HOUSEHOLD_TEST_RUNTIME_URL;
const redisUrl = process.env.HOUSEHOLD_TEST_REDIS_URL;
const repository = fileURLToPath(new URL('../../../', import.meta.url));
const api = fileURLToPath(new URL('../', import.meta.url));
const adminEmail = 'admin@example.invalid';
const password = 'synthetic-household-password';
const slot = '/household/attendance?date=2026-12-05&meal=dinner';

function migrate(...args) {
  return execFileSync('npm', ['run', 'migrate', '--workspace', '@dali/api', '--', ...args], {
    cwd: repository, env: { ...process.env, DATABASE_URL: ownerUrl }, encoding: 'utf8',
  });
}

async function migrateM0() {
  const stage = await mkdtemp(join(tmpdir(), 'dali-m0-migrations-'));
  try {
    await mkdir(join(stage, 'migrations'));
    await cp(join(api, 'prisma/schema.prisma'), join(stage, 'schema.prisma'));
    for (const name of ['migration_lock.toml', '20261202000000_initial', '20261202030000_server_claim']) {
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

function member(name, ageGroup, portionEquivalent) {
  return { name, ageGroup, portionEquivalent, mealParticipation: ['dinner'], dietaryConstraints: [], dietaryPreferences: [] };
}

test('M0 upgrade, account and member permissions, and exact meal attendance', {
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
    await migrateM0();
    const id = randomUUID();
    const passwordHash = await hash(password, { type: argon2id });
    const m0Access = 'a'.repeat(64);
    const m0Refresh = 'b'.repeat(64);
    const digest = value => createHash('sha256').update(value).digest('hex');
    await owner.query('SELECT public.dali_claim_admin($1,$2,$3,$4)', [id, adminEmail, passwordHash, 'sk']);
    await owner.query(`
      INSERT INTO auth_sessions(id,family_id,user_id,token_hash,access_hash,access_expires_at,expires_at,family_expires_at)
      VALUES($1,$2,$3,$4,$5,now()+interval '15 minutes',now()+interval '7 days',now()+interval '30 days')`,
    [randomUUID(), randomUUID(), id, digest(m0Refresh), digest(m0Access)]);

    assert.match(migrate(), /Applying migration `20261202040000_household`/);
    assert.match(migrate(), /No pending migrations/);
    execFileSync(process.execPath, ['deploy/postgres/grant-runtime.mjs'], {
      cwd: repository, env: { ...process.env, DATABASE_URL: ownerUrl }, stdio: 'pipe',
    });
    assert.deepEqual((await owner.query('SELECT id,email,password_hash,role,locale FROM users')).rows,
      [{ id, email: adminEmail, password_hash: passwordHash, role: 'ADMIN', locale: 'sk' }]);
    assert.deepEqual((await owner.query("SELECT actor_id,metadata FROM audit_events WHERE action='admin.bootstrap'")).rows,
      [{ actor_id: id, metadata: {} }]);

    await runtime.connect();
    for (const sql of [
      'CREATE TABLE denied (value integer)', 'DELETE FROM users', "UPDATE users SET role='CHILD'",
      'DELETE FROM household_members', 'DELETE FROM household_attendance', 'SELECT * FROM audit_events',
    ]) {
      await assert.rejects(runtime.query(sql), error => error.code === '42501');
    }
    assert.equal((await owner.query(`
      SELECT count(*)::int AS n FROM pg_proc p, LATERAL aclexplode(p.proacl) acl
      WHERE p.proname IN ('dali_create_account','dali_update_account') AND acl.grantee=0`)).rows[0].n, 0);

    const port = await availablePort();
    const base = `http://127.0.0.1:${port}`;
    server = spawn(process.execPath, ['dist/main.js'], {
      cwd: api,
      env: {
        ...process.env, DATABASE_URL: runtimeUrl, REDIS_URL: redisUrl, API_HOST: '127.0.0.1', API_PORT: String(port),
        NODE_ENV: 'test', COOKIE_SECURE: 'false', PRIVACY_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString('base64'),
      },
      stdio: 'ignore',
    });
    const unsigned = client(base);
    let ready = false;
    for (let attempt = 0; attempt < 100; attempt++) {
      try { ready = (await unsigned('/ready')).status === 200; } catch { /* Server is starting. */ }
      if (ready) break;
      await delay(100);
    }
    assert.ok(ready, 'API startup and readiness');
    const admin = client(base, { dali_session: m0Access, dali_refresh: m0Refresh });
    const accountBody = { email: 'adult@example.invalid', password, role: 'ADULT', locale: 'en' };
    const childBody = { ...accountBody, email: 'child@example.invalid', role: 'CHILD', locale: 'sk' };
    assert.deepEqual(await admin('/auth/me'), { status: 200, data: { id, email: adminEmail, role: 'ADMIN', locale: 'sk' } });
    assert.equal((await admin('/auth/csrf')).status, 200);
    assert.equal((await admin('/auth/refresh', 'POST')).status, 200);
    assert.deepEqual(await admin('/household'), { status: 200, data: { name: 'DALI' } });
    assert.equal((await unsigned('/household')).status, 401);
    await unsigned('/auth/csrf');
    assert.equal((await unsigned('/household', 'PATCH', { name: 'Test' })).status, 401);
    assert.equal((await admin('/household', 'PATCH', { name: 'Test' }, false)).status, 403);
    assert.deepEqual(await admin('/household', 'PATCH', { name: 'Synthetic Family' }),
      { status: 200, data: { name: 'Synthetic Family' } });
    assert.equal((await admin(`/household/accounts/${id}`, 'PATCH', { role: 'ADULT' })).status, 409);

    const { status: adultStatus, data: adultAccount } = await admin('/household/accounts', 'POST', accountBody);
    assert.equal(adultStatus, 201);
    assert.deepEqual(adultAccount, { id: adultAccount.id, email: accountBody.email, role: 'ADULT', locale: 'en' });
    assert.equal((await admin('/household/accounts', 'POST', { ...accountBody, email: 'ADULT@example.invalid' })).status, 409);
    const { status: childStatus, data: childAccount } = await admin('/household/accounts', 'POST', childBody);
    assert.equal(childStatus, 201);
    assert.deepEqual(childAccount, { id: childAccount.id, email: childBody.email, role: 'CHILD', locale: 'sk' });
    const accounts = (await admin('/household/accounts')).data;
    assert.equal(accounts.length, 3);
    assert.ok(accounts.every(row => Object.keys(row).sort().join(',') === 'email,id,locale,role'));

    async function signIn(email, value = password) {
      const signed = client(base);
      await signed('/auth/csrf');
      assert.equal((await signed('/auth/login', 'POST', { email, password: value })).status, 200);
      return signed;
    }

    const adult = await signIn(accountBody.email);
    const child = await signIn(childBody.email);
    for (const [path, method, body] of [
      ['/household', 'GET'], ['/household', 'PATCH', { name: 'Test' }],
      ['/household/accounts', 'GET'], ['/household/accounts', 'POST', accountBody],
      [`/household/accounts/${id}`, 'PATCH', { locale: 'en' }],
      ['/household/members', 'GET'], ['/household/members', 'POST', member('Blocked', 'child', '1')],
      [`/household/members/${randomUUID()}`, 'PATCH', { name: 'Blocked' }],
      [slot, 'GET'], [slot, 'PUT', { memberIds: [], guests: [] }],
    ]) {
      assert.equal((await child(path, method, body)).status, 403, `CHILD ${method} ${path}`);
    }
    for (const [path, method, body] of [
      ['/household', 'PATCH', { name: 'Test' }], ['/household/accounts', 'GET'],
      ['/household/accounts', 'POST', accountBody], [`/household/accounts/${id}`, 'PATCH', { locale: 'en' }],
    ]) {
      assert.equal((await adult(path, method, body)).status, 403, `ADULT ${method} ${path}`);
    }
    assert.equal((await adult('/household')).status, 200);
    const adultProfile = member('Adult One', 'adult', '1');
    assert.equal((await adult('/household/members', 'POST', { ...adultProfile, accountId: id })).status, 403);
    const linked = await admin('/household/members', 'POST', { ...adultProfile, accountId: id });
    assert.equal(linked.status, 201);
    assert.equal(linked.data.accountId, id);
    assert.equal((await admin('/household/members', 'POST', { ...adultProfile, accountId: id })).status, 409);
    assert.equal((await admin('/household/members', 'POST', { ...adultProfile, accountId: randomUUID() })).status, 400);

    const editableMember = `/household/members/${linked.data.id}`;
    assert.equal((await adult(editableMember, 'PATCH', { accountId: adultAccount.id })).status, 403);
    assert.equal((await adult(editableMember, 'PATCH', { accountId: null, dietaryConstraints: ['Constraint'] })).data.accountId, null);
    assert.equal((await admin('/household/members')).data[0].accountId, id);

    const otherMembers = [];
    for (const entry of [
      member('Adult Two', 'adult', '1'), member('Child One', 'child', '0.67'),
      member('Child Two', 'child', '0.67'), member('Child Three', 'child', '0.66'),
    ]) {
      const response = await adult('/household/members', 'POST', entry);
      assert.equal(response.status, 201);
      assert.equal(response.data.accountId, null);
      otherMembers.push(response.data);
    }
    const memberIds = [linked.data.id, ...otherMembers.map(row => row.id)].sort();
    assert.deepEqual(await adult(slot), {
      status: 200, data: { date: '2026-12-05', meal: 'dinner', memberIds, guests: [], peopleServed: 5, portionEquivalent: '4.00' },
    });
    assert.ok((await adult('/household/members')).data.every(row => row.accountId === null));
    assert.equal((await adult('/household/members', 'POST', member('Invalid', 'child', '0.001'))).status, 400);
    assert.equal((await adult('/household/attendance?date=2026-02-29&meal=dinner')).status, 400);
    assert.equal((await adult(slot, 'PUT', { memberIds: [memberIds[0], memberIds[0].toUpperCase()], guests: [] })).status, 400);

    const override = { memberIds: [linked.data.id], guests: [{ name: 'Visitor', portionEquivalent: '0.25' }] };
    const replacement = await adult(slot, 'PUT', override);
    assert.deepEqual(replacement, {
      status: 200, data: { date: '2026-12-05', meal: 'dinner', ...override, peopleServed: 2, portionEquivalent: '1.25' },
    });
    assert.deepEqual(await adult(slot, 'PUT', override), replacement);
    assert.equal((await adult(slot, 'PUT', { ...override, memberIds: [randomUUID()] })).status, 400);
    assert.deepEqual(await adult(slot), replacement);
    assert.equal((await adult(slot.replace('12-05', '12-06'))).data.portionEquivalent, '4.00');
    assert.equal((await adult(slot.replace('dinner', 'lunch'))).data.portionEquivalent, '0.00');
    assert.deepEqual(await adult(slot, 'PUT', { memberIds: [], guests: [] }), {
      status: 200, data: { date: '2026-12-05', meal: 'dinner', memberIds: [], guests: [], peopleServed: 0, portionEquivalent: '0.00' },
    });
    assert.equal((await adult(slot)).data.peopleServed, 0);
    assert.equal((await admin('/household/accounts')).data.length, 3);

    const changedEmail = 'renamed@example.invalid';
    // Hold an email-only change open so login can read the old email and hash.
    // Once that login waits on the user lock, commit and require it to recheck.
    await owner.query('BEGIN');
    let loginDuringRename;
    try {
      await owner.query('SELECT public.dali_update_account($1,$2,NULL,NULL,NULL)', [adultAccount.id, changedEmail]);
      loginDuringRename = adult('/auth/login', 'POST', { email: accountBody.email, password });
      let waiting = false;
      for (let attempt = 0; attempt < 250; attempt++) {
        const { rows } = await owner.query(`
          SELECT EXISTS (SELECT 1 FROM pg_locks WHERE NOT granted AND locktype='transactionid'
            AND transactionid=pg_current_xact_id()::text::xid) AS waiting
        `);
        waiting = rows[0].waiting;
        if (waiting) break;
        await delay(20);
      }
      assert.ok(waiting, 'old-email login reached the user lock before the rename committed');
      await owner.query('COMMIT');
    } catch (error) {
      await owner.query('ROLLBACK');
      await loginDuringRename;
      throw error;
    }
    assert.equal((await loginDuringRename).status, 401);
    assert.equal((await adult('/household')).status, 401);
    assert.equal((await adult('/auth/refresh', 'POST')).status, 401);

    const renamed = await signIn(changedEmail);
    const changedPassword = 'second-synthetic-password';
    assert.equal((await admin(`/household/accounts/${adultAccount.id}`, 'PATCH',
      { password: changedPassword, role: 'CHILD' })).status, 200);
    assert.equal((await renamed('/household')).status, 401);
    assert.equal((await renamed('/auth/refresh', 'POST')).status, 401);
    assert.equal((await renamed('/auth/login', 'POST', { email: changedEmail, password })).status, 401);
    assert.equal((await renamed('/auth/login', 'POST', { email: accountBody.email, password: changedPassword })).status, 401);
    assert.equal((await (await signIn(changedEmail, changedPassword))('/household')).status, 403);

    const documentation = (await unsigned('/docs-json')).data;
    assert.ok(documentation.paths['/household/attendance'].put.requestBody);
    assert.ok(documentation.paths['/household/accounts/{id}'].patch.security);
    const audits = (await owner.query("SELECT action,metadata FROM audit_events WHERE action LIKE 'household.%'")).rows;
    assert.ok(audits.some(row => row.action === 'household.attendance.replace'));
    assert.ok(audits.every(row => Object.keys(row.metadata).length === 0));

    await owner.query('REVOKE INSERT ON audit_events FROM dali_runtime');
    assert.equal((await admin('/household', 'PATCH', { name: 'Should roll back' })).status, 500);
    assert.deepEqual(await admin('/household'), { status: 200, data: { name: 'Synthetic Family' } });
    assert.equal((await admin(slot, 'PUT', override)).status, 500);
    assert.equal((await admin(slot)).data.peopleServed, 0);
  } finally {
    if (server) server.kill('SIGTERM');
    await Promise.all([owner.end(), runtime.end()]);
  }
});
