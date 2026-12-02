import { randomUUID } from 'node:crypto';
import { stdin } from 'node:process';
import { hash, argon2id } from 'argon2';
import pg from 'pg';
import { adminEmail, adminPassword, claimInitialAdmin } from './initial-admin.js';

async function resetAdmin(client: pg.Client, email: string, password: string): Promise<void> {
  const passwordHash = await hash(password, { type: argon2id });
  await client.query('BEGIN');
  try {
    const result = await client.query<{ id: string }>(
      "UPDATE users SET password_hash=$1 WHERE email=$2 AND role='ADMIN' RETURNING id", [passwordHash, email],
    );
    if (!result.rowCount) throw new Error('No administrator exists with that email');
    const id = result.rows[0].id;
    await client.query('UPDATE auth_sessions SET revoked_at=now() WHERE user_id=$1 AND revoked_at IS NULL', [id]);
    await client.query("INSERT INTO audit_events (id, action, metadata) VALUES ($1,'admin.password.reset',$2)",
      [randomUUID(), { userId: id }]);
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  }
  console.log('Administrator password reset; previous sessions were revoked');
}

// The host-side command only accepts a password on stdin.
async function main(): Promise<void> {
  const email = adminEmail(process.env.BOOTSTRAP_ADMIN_EMAIL);
  const url = process.env.DATABASE_URL;
  const args = process.argv.slice(2);
  const reset = args.length === 1 && args[0] === '--reset';
  if (args.length && !reset) throw new Error('Use --reset to reset an existing administrator password');
  if (!url || !email) throw new Error('DATABASE_URL and a valid BOOTSTRAP_ADMIN_EMAIL are required');

  let input = '';
  stdin.setEncoding('utf8');
  for await (const chunk of stdin) {
    input += chunk;
    if (input.length > 1026) throw new Error('Password is too long');
  }
  const password = input.replace(/\r?\n$/, '');
  if (!adminPassword(password)) throw new Error('Password must be 12–1024 characters');

  const client = new pg.Client({ connectionString: url });
  await client.connect();
  try {
    if (reset) {
      await resetAdmin(client, email, password);
    } else if (await claimInitialAdmin(client, email, password, 'en')) {
      console.log('Initial administrator created');
    } else {
      const existing = await client.query("SELECT 1 FROM users WHERE email=$1 AND role='ADMIN'", [email]);
      if (!existing.rowCount) throw new Error('Initial administrator already exists');
      console.log('Initial administrator already exists; credentials were not changed');
    }
  } finally {
    await client.end();
  }
}
main().catch((error: unknown) => {
  // Avoid database error details, which may contain secrets or personal data.
  console.error(error instanceof Error && /^(DATABASE_URL|Password|Initial administrator|No administrator|Use --reset)/.test(error.message) ? error.message : 'Bootstrap failed');
  process.exitCode = 1;
});
