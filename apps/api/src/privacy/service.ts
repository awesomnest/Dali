import { createCipheriv, createDecipheriv, randomBytes, randomUUID } from 'node:crypto';
import type pg from 'pg';

const SCOPES = ['ai', 'monet', 'calendar', 'weather', 'retailers'] as const;
const PROVIDER = /^[a-z][a-z0-9_-]{0,63}$/;

function checkScope(scope: string): void {
  if (!SCOPES.includes(scope as typeof SCOPES[number])) throw new Error('Invalid privacy scope');
}
function checkProvider(provider: string): void {
  if (!PROVIDER.test(provider)) throw new Error('Invalid provider');
}
function parseKey(key: string): Buffer {
  if (typeof key !== 'string' || !/^[A-Za-z0-9+/]{43}=$/.test(key)) throw new Error('PRIVACY_ENCRYPTION_KEY must be a base64-encoded 32-byte key');
  const bytes = Buffer.from(key, 'base64');
  if (bytes.length !== 32 || bytes.toString('base64') !== key) throw new Error('PRIVACY_ENCRYPTION_KEY must be a base64-encoded 32-byte key');
  return bytes;
}

/** No outbound transport is exposed here. Future integrations must recheck consent
 * at emission time and implement destination, redirect and DNS controls. */
export class PrivacyService {
  private readonly key: Buffer;
  constructor(private readonly pool: pg.Pool, key: string) { this.key = parseKey(key); }

  async listConsents(): Promise<{scope: string; enabled: boolean}[]> {
    const result = await this.pool.query<{scope: string; enabled: boolean}>('SELECT scope, enabled FROM privacy_consents');
    const enabled = new Map(result.rows.map(row => [row.scope, row.enabled]));
    return SCOPES.map(scope => ({scope, enabled: enabled.get(scope) === true}));
  }

  async setConsent(scope: string, enabled: boolean, actorId: string): Promise<void> {
    checkScope(scope);
    if (typeof enabled !== 'boolean') throw new Error('Invalid consent value');
    await this.write(actorId, 'privacy.consent.changed', {scope, enabled}, async client => {
      await client.query('INSERT INTO privacy_consents(scope, enabled, updated_by) VALUES ($1, $2, $3) ON CONFLICT(scope) DO UPDATE SET enabled = EXCLUDED.enabled, updated_by = EXCLUDED.updated_by, updated_at = now()', [scope, enabled, actorId]);
    });
  }

  async setCredential(provider: string, secret: string, actorId: string): Promise<void> {
    checkProvider(provider);
    if (typeof secret !== 'string' || Buffer.byteLength(secret, 'utf8') < 1 || Buffer.byteLength(secret, 'utf8') > 4096) throw new Error('Invalid credential');
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', this.key, iv);
    cipher.setAAD(Buffer.from(`dali:credential:v1:${provider}`, 'utf8'));
    const ciphertext = Buffer.concat([cipher.update(secret, 'utf8'), cipher.final()]);
    const envelope = ['v1', iv.toString('base64'), cipher.getAuthTag().toString('base64'), ciphertext.toString('base64')].join('.');
    await this.write(actorId, 'privacy.credential.changed', {provider}, async client => {
      await client.query('INSERT INTO integration_credentials(provider, ciphertext, updated_by) VALUES ($1, $2, $3) ON CONFLICT(provider) DO UPDATE SET ciphertext = EXCLUDED.ciphertext, updated_by = EXCLUDED.updated_by, updated_at = now()', [provider, envelope, actorId]);
    });
  }

  // For trusted server integration code only; never expose through an API response.
  async getCredential(provider: string): Promise<string | null> {
    checkProvider(provider);
    const result = await this.pool.query<{ciphertext: string}>('SELECT ciphertext FROM integration_credentials WHERE provider = $1', [provider]);
    if (!result.rows.length) return null;
    try {
      const [version, iv, tag, body, extra] = result.rows[0].ciphertext.split('.');
      if (version !== 'v1' || !iv || !tag || !body || extra !== undefined) throw new Error();
      const decipher = createDecipheriv('aes-256-gcm', this.key, Buffer.from(iv, 'base64'));
      decipher.setAAD(Buffer.from(`dali:credential:v1:${provider}`, 'utf8'));
      decipher.setAuthTag(Buffer.from(tag, 'base64'));
      return Buffer.concat([decipher.update(Buffer.from(body, 'base64')), decipher.final()]).toString('utf8');
    } catch { throw new Error('Unable to decrypt integration credential'); }
  }

  private async write(actorId: string, action: string, metadata: object, change: (client: pg.PoolClient) => Promise<void>): Promise<void> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await change(client);
      await client.query('INSERT INTO audit_events(id, actor_id, action, metadata) VALUES ($1, $2, $3, $4)', [randomUUID(), actorId, action, JSON.stringify(metadata)]);
      await client.query('COMMIT');
    } catch (error) {
      try { await client.query('ROLLBACK'); } catch { /* preserve original failure */ }
      throw error;
    } finally { client.release(); }
  }
}

/** Strict data projection for future AI integrations. Never forwards free text,
 * arbitrary nested objects, account data, raw calendars, receipts or credentials. */
export function projectAiContext(input: unknown): {attendanceCount?: number; absenceCount?: number; guestCount?: number; prepMinutes?: number} {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return {};
  const source = input as Record<string, unknown>;
  const output: Record<string, number> = {};
  for (const key of ['attendanceCount', 'absenceCount', 'guestCount', 'prepMinutes']) {
    const value = Object.hasOwn(source, key) ? source[key] : undefined;
    if (typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value <= 10000) output[key] = value;
  }
  return output;
}
