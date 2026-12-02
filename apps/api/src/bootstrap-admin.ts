import { randomUUID } from 'node:crypto';
import { stdin } from 'node:process';
import { hash, argon2id } from 'argon2';
import pg from 'pg';

// This command is deliberately separate from the server and never accepts a password in argv or env.
async function main(): Promise<void> {
  const email = process.env.BOOTSTRAP_ADMIN_EMAIL?.trim().toLowerCase();
  const url = process.env.DATABASE_URL;
  if (!url || !email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('DATABASE_URL and a valid BOOTSTRAP_ADMIN_EMAIL are required');
  }
  let input = '';
  stdin.setEncoding('utf8');
  for await (const chunk of stdin) {
    input += chunk;
    if (input.length > 1024) throw new Error('Password is too long');
  }
  const password = input.replace(/\r?\n$/, '');
  if (password.length < 12 || password.length > 1024) throw new Error('Password must be 12–1024 characters');
  const passwordHash = await hash(password, { type: argon2id });
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  try {
    await client.query('BEGIN');
    // Serializes concurrent invocations, including while the table is empty.
    await client.query('SELECT pg_advisory_xact_lock($1)', [1145130057]);
    const existing = await client.query<{email: string}>('SELECT email FROM users LIMIT 1');
    if (existing.rowCount) {
      if (existing.rows[0].email !== email) throw new Error('Initial administrator already exists');
      await client.query('COMMIT');
      console.log('Initial administrator already exists; credentials were not changed');
      return;
    }
    await client.query('INSERT INTO users (id, email, password_hash, role) VALUES ($1, $2, $3, $4)', [randomUUID(), email, passwordHash, 'ADMIN']);
    await client.query('COMMIT');
    console.log('Initial administrator created');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    await client.end();
  }
}
main().catch((error: unknown) => {
  // Avoid database error details, which may contain secrets or personal data.
  console.error(error instanceof Error && /^(DATABASE_URL|Password|Initial administrator)/.test(error.message) ? error.message : 'Bootstrap failed');
  process.exitCode = 1;
});
