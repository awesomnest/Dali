import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { verify } from 'argon2';

// Run against a dedicated, freshly migrated empty database only.
const migratorUrl = process.env.TEST_MIGRATOR_DATABASE_URL;
const runtimeUrl = process.env.TEST_DATABASE_URL;
const enabled = Boolean(migratorUrl && runtimeUrl);
function bootstrap(email, password, ...args) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ['dist/bootstrap-admin.js', ...args], {
      cwd: new URL('..', import.meta.url),
      env: { ...process.env, DATABASE_URL: migratorUrl, BOOTSTRAP_ADMIN_EMAIL: email },
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    let output = '';
    child.stdout.on('data', chunk => { output += chunk; });
    child.stderr.on('data', chunk => { output += chunk; });
    child.on('error', reject);
    child.on('close', code => resolve({ code, output }));
    child.stdin.end(password + '\n');
  });
}

test('bootstrap is one-shot and runtime cannot change schema', { skip: !enabled }, async () => {
  const admin = new pg.Client({ connectionString: migratorUrl });
  const runtime = new pg.Client({ connectionString: runtimeUrl });
  await admin.connect();
  await runtime.connect();
  try {
    assert.equal((await admin.query('SELECT count(*)::int AS count FROM users')).rows[0].count, 0, 'test requires a fresh dedicated database');
    const [first, retry] = await Promise.all([
      bootstrap('admin@example.invalid', 'first synthetic password'),
      bootstrap('admin@example.invalid', 'first synthetic password'),
    ]);
    assert.equal(first.code, 0, first.output);
    assert.equal(retry.code, 0, retry.output);
    const before = (await admin.query('SELECT password_hash FROM users')).rows[0].password_hash;
    assert.equal(await verify(before, 'first synthetic password'), true);
    assert.equal((await bootstrap('admin@example.invalid', 'different synthetic password')).code, 0);
    assert.equal((await admin.query('SELECT password_hash FROM users')).rows[0].password_hash, before);
    assert.notEqual((await bootstrap('other@example.invalid', 'different synthetic password')).code, 0);
    assert.equal((await admin.query('SELECT count(*)::int AS count FROM users')).rows[0].count, 1);
    await assert.rejects(runtime.query('CREATE TABLE runtime_must_not_create (id integer)'), error => error.code === '42501');
    const [{id}] = (await admin.query('SELECT id FROM users')).rows;
    await admin.query("INSERT INTO auth_sessions (id,family_id,user_id,token_hash,expires_at) VALUES ($1,$2,$3,$4,now()+interval '1 hour')",
      [randomUUID(),randomUUID(),id,'synthetic-hash']);
    const reset = await bootstrap('admin@example.invalid', 'new synthetic password', '--reset');
    assert.equal(reset.code,0,reset.output);
    const after = (await admin.query('SELECT id,password_hash FROM users')).rows;
    assert.equal(after.length,1);
    assert.equal(after[0].id,id);
    assert.equal(await verify(after[0].password_hash,'new synthetic password'),true);
    assert.equal(await verify(after[0].password_hash,'first synthetic password'),false);
    assert.ok((await admin.query('SELECT revoked_at FROM auth_sessions')).rows[0].revoked_at);
    const audit = (await admin.query("SELECT actor_id,metadata FROM audit_events WHERE action='admin.password.reset'")).rows;
    assert.deepEqual(audit,[{actor_id:null,metadata:{userId:id}}]);
    assert.notEqual((await bootstrap('other@example.invalid','new synthetic password','--reset')).code,0);

  } finally { await Promise.all([admin.end(), runtime.end()]); }
});
