import { randomUUID } from 'node:crypto';
import { argon2id, hash } from 'argon2';
import type pg from 'pg';

export function adminEmail(input: unknown): string | undefined {
  if (typeof input !== 'string' || input.length > 254) return;
  const email = input.trim().toLowerCase();
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return email;
}

export function adminPassword(input: unknown): input is string {
  return typeof input === 'string' && input.length >= 12 && input.length <= 1024;
}

export async function claimInitialAdmin(db: pg.Pool | pg.Client, email: string, password: string, locale: 'en' | 'sk'): Promise<boolean> {
  const passwordHash = await hash(password, { type: argon2id });
  const { rows } = await db.query<{ claimed: boolean }>(
    'SELECT public.dali_claim_admin($1, $2, $3, $4) AS claimed',
    [randomUUID(), email, passwordHash, locale],
  );
  return rows[0].claimed;
}
