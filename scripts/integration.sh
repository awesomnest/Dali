#!/bin/sh
set -eu
: "${CI_ADMIN_DATABASE_URL:?Set CI_ADMIN_DATABASE_URL to an isolated disposable PostgreSQL instance}"
: "${CI_REDIS_URL:?Set CI_REDIS_URL to an isolated authenticated Redis instance}"
: "${CI_DB_HOST:=127.0.0.1}" "${CI_DB_PORT:=5432}"
node scripts/ci-databases.mjs
for db in dali_bootstrap_test dali_security_test; do
  export DATABASE_URL="postgresql://dali_migrator:synthetic_migrator@${CI_DB_HOST}:${CI_DB_PORT}/${db}"
  npm run migrate --workspace @dali/api
  node deploy/postgres/grant-runtime.mjs
done
TEST_MIGRATOR_DATABASE_URL="postgresql://dali_migrator:synthetic_migrator@${CI_DB_HOST}:${CI_DB_PORT}/dali_bootstrap_test" \
TEST_DATABASE_URL="postgresql://dali_runtime:synthetic_runtime@${CI_DB_HOST}:${CI_DB_PORT}/dali_bootstrap_test" \
node --test apps/api/test/integration.test.mjs
SECURITY_TEST_OWNER_URL="postgresql://dali_migrator:synthetic_migrator@${CI_DB_HOST}:${CI_DB_PORT}/dali_security_test" \
SECURITY_TEST_RUNTIME_URL="postgresql://dali_runtime:synthetic_runtime@${CI_DB_HOST}:${CI_DB_PORT}/dali_security_test" \
SECURITY_TEST_REDIS_URL="$CI_REDIS_URL" node --test apps/api/test/security.integration.test.mjs
HOUSEHOLD_TEST_OWNER_URL="postgresql://dali_migrator:synthetic_migrator@${CI_DB_HOST}:${CI_DB_PORT}/dali_household_test" \
HOUSEHOLD_TEST_RUNTIME_URL="postgresql://dali_runtime:synthetic_runtime@${CI_DB_HOST}:${CI_DB_PORT}/dali_household_test" \
HOUSEHOLD_TEST_REDIS_URL="$CI_REDIS_URL" node --test apps/api/test/household.integration.test.mjs
SETTINGS_TEST_OWNER_URL="postgresql://dali_migrator:synthetic_migrator@${CI_DB_HOST}:${CI_DB_PORT}/dali_settings_test" \
SETTINGS_TEST_RUNTIME_URL="postgresql://dali_runtime:synthetic_runtime@${CI_DB_HOST}:${CI_DB_PORT}/dali_settings_test" \
SETTINGS_TEST_REDIS_URL="$CI_REDIS_URL" node --test apps/api/test/settings.integration.test.mjs
CATALOGUE_TEST_OWNER_URL="postgresql://dali_migrator:synthetic_migrator@${CI_DB_HOST}:${CI_DB_PORT}/dali_catalogue_test" \
CATALOGUE_TEST_RUNTIME_URL="postgresql://dali_runtime:synthetic_runtime@${CI_DB_HOST}:${CI_DB_PORT}/dali_catalogue_test" \
CATALOGUE_TEST_REDIS_URL="$CI_REDIS_URL" node --test apps/api/test/catalogue.integration.test.mjs

INVENTORY_TEST_OWNER_URL="postgresql://dali_migrator:synthetic_migrator@${CI_DB_HOST}:${CI_DB_PORT}/dali_inventory_test" \
INVENTORY_TEST_RUNTIME_URL="postgresql://dali_runtime:synthetic_runtime@${CI_DB_HOST}:${CI_DB_PORT}/dali_inventory_test" \
INVENTORY_TEST_REDIS_URL="$CI_REDIS_URL" node --test apps/api/test/inventory.integration.test.mjs

RECIPE_TEST_OWNER_URL="postgresql://dali_migrator:synthetic_migrator@${CI_DB_HOST}:${CI_DB_PORT}/dali_recipe_test" \
RECIPE_TEST_RUNTIME_URL="postgresql://dali_runtime:synthetic_runtime@${CI_DB_HOST}:${CI_DB_PORT}/dali_recipe_test" \
RECIPE_TEST_REDIS_URL="$CI_REDIS_URL" node --test apps/api/test/recipes.integration.test.mjs

# Exercise purchase feed staging on its own disposable migrated database.
export DATABASE_URL="postgresql://dali_migrator:synthetic_migrator@${CI_DB_HOST}:${CI_DB_PORT}/dali_monet_test"
npm run migrate --workspace @dali/api
node deploy/postgres/grant-runtime.mjs
MONET_PURCHASE_TEST_URL="$DATABASE_URL" REDIS_URL="$CI_REDIS_URL" PRIVACY_ENCRYPTION_KEY=BwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwc= node --test apps/api/test/monet-purchases.integration.test.mjs
export DATABASE_URL="postgresql://dali_migrator:synthetic_migrator@${CI_DB_HOST}:${CI_DB_PORT}/dali_monet_bind_test"
npm run migrate --workspace @dali/api
node deploy/postgres/grant-runtime.mjs
MONET_BIND_TEST_URL="$DATABASE_URL" node --test apps/api/test/monet-origin.integration.test.mjs

export DATABASE_URL="postgresql://dali_migrator:synthetic_migrator@${CI_DB_HOST}:${CI_DB_PORT}/dali_monet_catalogue_test"
npm run migrate --workspace @dali/api
node deploy/postgres/grant-runtime.mjs
MONET_CATALOGUE_TEST_URL="$DATABASE_URL" REDIS_URL="$CI_REDIS_URL" PRIVACY_ENCRYPTION_KEY=BwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwc= node --test apps/api/test/monet-catalogue.integration.test.mjs

MONET_UPGRADE_OWNER_URL="postgresql://dali_migrator:synthetic_migrator@${CI_DB_HOST}:${CI_DB_PORT}/dali_monet_upgrade_test" \
MONET_UPGRADE_RUNTIME_URL="postgresql://dali_runtime:synthetic_runtime@${CI_DB_HOST}:${CI_DB_PORT}/dali_monet_upgrade_test" \
node --test apps/api/test/monet-upgrade.integration.test.mjs
export DATABASE_URL="postgresql://dali_migrator:synthetic_migrator@${CI_DB_HOST}:${CI_DB_PORT}/dali_monet_recovery_test"
npm run migrate --workspace @dali/api
node deploy/postgres/grant-runtime.mjs
MONET_RECOVERY_TEST_URL="$DATABASE_URL" REDIS_URL="$CI_REDIS_URL" PRIVACY_ENCRYPTION_KEY=BwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwc= node --test apps/api/test/monet-recovery.integration.test.mjs

export DATABASE_URL="postgresql://dali_migrator:synthetic_migrator@${CI_DB_HOST}:${CI_DB_PORT}/dali_monet_schedule_test"
npm run migrate --workspace @dali/api
node deploy/postgres/grant-runtime.mjs
MONET_SCHEDULE_TEST_URL="$DATABASE_URL" REDIS_URL="$CI_REDIS_URL" PRIVACY_ENCRYPTION_KEY=BwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwc= node --test apps/api/test/monet-schedule.integration.test.mjs
DATABASE_URL="postgresql://dali_runtime:synthetic_runtime@${CI_DB_HOST}:${CI_DB_PORT}/dali_monet_schedule_test" REDIS_URL="$CI_REDIS_URL" PRIVACY_ENCRYPTION_KEY=BwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwc= node --test apps/api/test/monet-041-contract.test.mjs

export DATABASE_URL="postgresql://dali_migrator:synthetic_migrator@${CI_DB_HOST}:${CI_DB_PORT}/dali_monet_reconcile_test"
npm run migrate --workspace @dali/api
node deploy/postgres/grant-runtime.mjs
MONET_RECONCILE_TEST_URL="$DATABASE_URL" REDIS_URL="$CI_REDIS_URL" PRIVACY_ENCRYPTION_KEY=BwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwc= node --test apps/api/test/monet-reconcile.integration.test.mjs

PLAN_TEST_OWNER_URL="postgresql://dali_migrator:synthetic_migrator@${CI_DB_HOST}:${CI_DB_PORT}/dali_plan_test" \
PLAN_TEST_RUNTIME_URL="postgresql://dali_runtime:synthetic_runtime@${CI_DB_HOST}:${CI_DB_PORT}/dali_plan_test" \
PLAN_TEST_REDIS_URL="$CI_REDIS_URL" node --test apps/api/test/plans.integration.test.mjs

PREPARATION_TEST_OWNER_URL="postgresql://dali_migrator:synthetic_migrator@${CI_DB_HOST}:${CI_DB_PORT}/dali_preparation_test" \
PREPARATION_TEST_RUNTIME_URL="postgresql://dali_runtime:synthetic_runtime@${CI_DB_HOST}:${CI_DB_PORT}/dali_preparation_test" \
PREPARATION_TEST_REDIS_URL="$CI_REDIS_URL" node --test apps/api/test/execution.integration.test.mjs

PREPARATION_GRAPH_TEST_OWNER_URL="postgresql://dali_migrator:synthetic_migrator@${CI_DB_HOST}:${CI_DB_PORT}/dali_preparation_graph_test" \
PREPARATION_GRAPH_TEST_RUNTIME_URL="postgresql://dali_runtime:synthetic_runtime@${CI_DB_HOST}:${CI_DB_PORT}/dali_preparation_graph_test" \
PREPARATION_GRAPH_TEST_REDIS_URL="$CI_REDIS_URL" node --test apps/api/test/preparation-graph.integration.test.mjs

SHOPPING_TEST_OWNER_URL="postgresql://dali_migrator:synthetic_migrator@${CI_DB_HOST}:${CI_DB_PORT}/dali_shopping_test" \
SHOPPING_TEST_RUNTIME_URL="postgresql://dali_runtime:synthetic_runtime@${CI_DB_HOST}:${CI_DB_PORT}/dali_shopping_test" \
SHOPPING_TEST_REDIS_URL="$CI_REDIS_URL" node --test apps/api/test/shopping.integration.test.mjs

DISCOVERY_TEST_OWNER_URL="postgresql://dali_migrator:synthetic_migrator@${CI_DB_HOST}:${CI_DB_PORT}/dali_discovery_test" \
DISCOVERY_TEST_RUNTIME_URL="postgresql://dali_runtime:synthetic_runtime@${CI_DB_HOST}:${CI_DB_PORT}/dali_discovery_test" \
DISCOVERY_TEST_REDIS_URL="$CI_REDIS_URL" node --test apps/api/test/discovery.integration.test.mjs

FEEDBACK_TEST_OWNER_URL="postgresql://dali_migrator:synthetic_migrator@${CI_DB_HOST}:${CI_DB_PORT}/dali_feedback_test" \
FEEDBACK_TEST_RUNTIME_URL="postgresql://dali_runtime:synthetic_runtime@${CI_DB_HOST}:${CI_DB_PORT}/dali_feedback_test" \
FEEDBACK_TEST_REDIS_URL="$CI_REDIS_URL" node --test apps/api/test/feedback.integration.test.mjs

HISTORY_TEST_OWNER_URL="postgresql://dali_migrator:synthetic_migrator@${CI_DB_HOST}:${CI_DB_PORT}/dali_history_test" \
HISTORY_TEST_RUNTIME_URL="postgresql://dali_runtime:synthetic_runtime@${CI_DB_HOST}:${CI_DB_PORT}/dali_history_test" \
HISTORY_TEST_REDIS_URL="$CI_REDIS_URL" node --test apps/api/test/feedback-history.integration.test.mjs
