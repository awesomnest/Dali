import pg from 'pg';
const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
try {
  await client.connect();
  await client.query('GRANT SELECT ON TABLE "users" TO dali_runtime');
} finally {
  await client.end();
}
