import pg from 'pg';
const admin = new pg.Client({connectionString: process.env.CI_ADMIN_DATABASE_URL});
if (!process.env.CI_ADMIN_DATABASE_URL) throw new Error('CI_ADMIN_DATABASE_URL is required');
await admin.connect();
try {
  await admin.query("CREATE ROLE dali_migrator LOGIN PASSWORD 'synthetic_migrator'");
  await admin.query("CREATE ROLE dali_runtime LOGIN PASSWORD 'synthetic_runtime'");
  for (const db of ['dali_bootstrap_test', 'dali_security_test', 'dali_household_test', 'dali_settings_test', 'dali_catalogue_test', 'dali_inventory_test', 'dali_recipe_test', 'dali_plan_test', 'dali_preparation_test', 'dali_preparation_graph_test', 'dali_shopping_test', 'dali_discovery_test', 'dali_feedback_test', 'dali_history_test', 'dali_monet_test', 'dali_monet_bind_test', 'dali_monet_catalogue_test', 'dali_monet_upgrade_test', 'dali_monet_recovery_test', 'dali_monet_schedule_test', 'dali_monet_reconcile_test']) {
    await admin.query(`CREATE DATABASE ${db} OWNER dali_migrator`);
  }
} finally { await admin.end(); }
