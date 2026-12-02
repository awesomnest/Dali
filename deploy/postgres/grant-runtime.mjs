import pg from 'pg';
const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
try {
  await client.connect();
  await client.query('BEGIN');
  await client.query('GRANT SELECT ON TABLE users TO dali_runtime');
  await client.query('GRANT EXECUTE ON FUNCTION public.dali_claim_admin(uuid, text, text, text) TO dali_runtime');
  await client.query('GRANT UPDATE (locale) ON TABLE users TO dali_runtime');
  await client.query('GRANT SELECT, INSERT ON TABLE auth_sessions TO dali_runtime');
  await client.query('GRANT UPDATE (consumed_at, revoked_at) ON TABLE auth_sessions TO dali_runtime');
  await client.query('GRANT INSERT ON TABLE audit_events TO dali_runtime');
  await client.query('GRANT SELECT, INSERT, UPDATE ON TABLE privacy_consents, integration_credentials TO dali_runtime');
  await client.query('COMMIT');
} catch (error) {
  await client.query('ROLLBACK');
  throw error;
} finally {
  await client.end();
}
